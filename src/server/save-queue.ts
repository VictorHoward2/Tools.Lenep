import { createHash, randomUUID } from 'node:crypto'
import { InputError, ordered } from '../core/docs.ts'
import type { Occurrence } from '../core/docs.ts'
import type { Counter, Field, FieldInput, FieldOutput } from '../core/fields.ts'
import { ruleVersion } from '../core/fields.ts'
import { driveAccess, AuthError } from './auth.ts'
import { row, tx } from './db.ts'
import type { Database, Query } from './db.ts'
import { GoogleError } from './google.ts'
import type { Google } from './google.ts'
import { copyFingerprint, fingerprint } from './integrity.ts'
import type { PageChange } from './page-setup.ts'
import { assertSource, prepareWrite, revision, verifyWrite } from './workflow.ts'
import type { WriteProof } from './workflow.ts'

export type Pin = {
  source: { revisionId?: string; title: string; readOnly?: boolean }
  fingerprint: string
  ruleVersion: number
  today: string
  fields: Field[]
  occurrences: Occurrence[]
  values: Array<[string, string]>
  candidates: Array<[string, Counter]>
  inputs: Array<[string, FieldInput]>
  outputs: FieldOutput[]
  pages?: PageChange[]
}
export type RunRow = {
  id: string; user_id: string; file_id: string; series_id: string; google_sub: string
  template_version: string | null; draft_id: string; payload: Pin
}
export type Intent = { runId: string; mode: 'copy' | 'existing'; title: string; folder?: string }
type Phase = 'queued' | 'copy_sent' | 'copy_ready' | 'write_sent' | 'done' | 'verify_manual' | 'conflict' | 'void'
type StatusProof = WriteProof & { revision: string }
export type Job = {
  id: string; user_id: string; operation_key: string; run_id: string; intent: Intent; phase: Phase
  target_id: string | null; proof: StatusProof | null; outcome: string | null; candidate_files: string[]; resume_phase: Phase | null
  attempts: number; batch_id?: string | null; lease_version: string; lease_until: Date | null; updated_at: Date
}
const jobs = 'SELECT * FROM save_operations'
const running = new Set<Phase>(['queued', 'copy_sent', 'copy_ready', 'write_sent'])
const docsMime = 'application/vnd.google-apps.document'
const folderMime = 'application/vnd.google-apps.folder'
const leaseSeconds = 180
const maxChecks = 7

function marker(job: Job) {
  return createHash('sha256').update(job.user_id + ':' + job.operation_key).digest('hex')
}

export function loadRun(db: Query, user: string, id: string) {
  return row<RunRow>(db, 'SELECT * FROM update_runs WHERE user_id=$1 AND id=$2', [user, id])
}

export function getJob(db: Query, user: string, id: string) {
  return row<Job>(db, jobs + ' WHERE user_id=$1 AND id=$2', [user, id])
}

export async function enqueue(db: Database, user: string, key: string, intent: Intent) {
  return tx(db, client => enqueueInTransaction(client, user, key, intent)).catch(async error => {
    if (error instanceof CounterConflict) {
      await db.query('UPDATE update_drafts SET candidates=$3 WHERE id=$1 AND user_id=$2', [error.draft, user, '[]'])
    }
    throw error
  })
}

export async function enqueueInTransaction(client: Query, user: string, key: string, intent: Intent, batchId?: string) {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [user + ':' + key])
  const previous = await row<Job>(client, jobs + ' WHERE user_id=$1 AND operation_key=$2', [user, key])
  if (previous) {
    if (ordered(previous.intent) !== ordered(intent)) throw new InputError('Mã thao tác đã gắn với ý định lưu khác.', "This operation key is already bound to a different save intent.")
    return previous
  }
  const run = await loadRun(client, user, intent.runId)
  if (!run) throw new InputError('Bản xem trước không tồn tại.', "This preview does not exist.")
  const document = await row<{ active_version: string | null; removed: boolean }>(client,
    'SELECT active_version,removed FROM documents WHERE user_id=$1 AND file_id=$2 FOR UPDATE', [user, run.file_id])
  if (document?.removed || document?.active_version !== run.template_version) {
    throw new InputError('Cấu hình đã đổi. Hãy tạo lại bản xem trước.', "The template changed. Create a new preview.")
  }
  if (intent.mode === 'existing' && ((!run.template_version && !run.payload.pages?.length) || run.payload.source.readOnly)) {
    throw new InputError('Ghi trực tiếp cần quyền sửa và một bản xem trước thay đổi.',
      'An in-place write requires edit permission and a preview of the changes.')
  }
  if (intent.mode === 'existing' && run.payload.values.some(([, text]) => text === '')) {
    throw new InputError('Xuất trống sẽ mất neo trên mẫu. Hãy giữ nội dung hoặc lưu bản sao mới.', "A blank value would remove the template range. Keep the value or save a copy.")
  }
  const id = randomUUID()
  const job = await row<Job>(client, `INSERT INTO save_operations(id,user_id,operation_key,run_id,intent,phase,batch_id)
    VALUES ($1,$2,$3,$4,$5,'queued',$6) RETURNING *`, [id, user, key, run.id, JSON.stringify(intent), batchId ?? null])
  const entries = [...run.payload.candidates].sort(([a], [b]) => a < b ? -1 : 1)
  for (const [field, candidate] of entries) {
    await client.query(`INSERT INTO number_heads(user_id,series_id,field_id,allocated)
      VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [user, run.series_id, field, candidate.previous])
    const head = await client.query(`UPDATE number_heads SET allocated=$5
      WHERE user_id=$1 AND series_id=$2 AND field_id=$3 AND allocated=$4`,
      [user, run.series_id, field, candidate.previous, candidate.value])
    if (!head.rowCount) throw new CounterConflict(run.draft_id)
    await client.query(`INSERT INTO number_reservations(user_id,series_id,field_id,number,operation_id,state)
      VALUES ($1,$2,$3,$4,$5,'reserved')`, [user, run.series_id, field, candidate.value, id])
  }
  return job!
}

class CounterConflict extends InputError {
  draft: string
  constructor(draft: string) {
    super('Số dự kiến đã được giữ bởi phiên khác. Hãy tạo bản xem trước mới.',
      'Another update reserved that number. Create a new preview.')
    this.draft = draft
  }
}

export function claim(db: Database, target?: { userId: string; id: string }) {
  const filter = target ? 'user_id=$2 AND id=$3 AND ' : ''
  const params = target ? [leaseSeconds, target.userId, target.id] : [leaseSeconds]
  return row<Job>(db, `WITH ready AS (
    SELECT id FROM save_operations s WHERE ${filter}phase IN ('queued','copy_sent','copy_ready','write_sent')
      AND next_at<=now() AND (lease_until IS NULL OR lease_until<now())
      AND (phase<>'queued' OR NOT EXISTS (SELECT 1 FROM document_batches b WHERE b.id=s.batch_id AND b.paused))
    ORDER BY next_at,id FOR UPDATE SKIP LOCKED LIMIT 1
  ) UPDATE save_operations s SET lease_version=s.lease_version+1,
      lease_until=now()+($1 * interval '1 second'),updated_at=now()
    FROM ready WHERE s.id=ready.id RETURNING s.*`, params)
}

function owned(job: Job) {
  return [job.id, job.lease_version]
}

async function step(db: Query, job: Job, phase: Phase, target: string | null, proof: StatusProof | null) {
  const next = await row<Job>(db, `UPDATE save_operations
    SET phase=$3,target_id=$4,proof=$5,attempts=0,updated_at=now(),lease_until=now()+($6 * interval '1 second'),outcome=NULL,resume_phase=NULL
    WHERE id=$1 AND lease_version=$2 AND lease_until>now() RETURNING *`,
    [...owned(job), phase, target, proof ? JSON.stringify(proof) : null, leaseSeconds])
  if (!next) throw new LeaseLost()
  return next
}

class LeaseLost extends Error {}

async function wait(db: Database, job: Job, outcome: string, candidates: string[] = [], immediatelyManual = false) {
  const next = job.attempts + 1
  const phase = immediatelyManual || next >= maxChecks ? 'verify_manual' : job.phase
  await tx(db, async client => {
    const updated = await client.query(`UPDATE save_operations SET phase=$3,attempts=$4,outcome=$5,candidate_files=$6,
      next_at=now()+($7 * interval '1 second'),lease_until=NULL,updated_at=now(),
      resume_phase=CASE WHEN $3='verify_manual' THEN phase ELSE NULL END WHERE id=$1 AND lease_version=$2`,
      [...owned(job), phase, next, outcome, JSON.stringify(candidates), Math.min(120, 2 ** next)])
    if (updated.rowCount && job.batch_id && outcome === 'reconnect_drive') {
      await client.query('UPDATE document_batches SET paused=true,updated_at=now() WHERE id=$1', [job.batch_id])
    }
  })
}

async function conflict(db: Database, job: Job, outcome: string) {
  await tx(db, async client => {
    const saved = await row(client, `UPDATE save_operations SET phase='conflict',outcome=$3,lease_until=NULL,updated_at=now()
      WHERE id=$1 AND lease_version=$2 AND lease_until>now() RETURNING id`, [...owned(job), outcome])
    if (!saved) throw new LeaseLost()
    if (job.batch_id && ['source_conflict', 'cannot_copy', 'cannot_add_to_folder', 'copy_conflict_kept'].includes(outcome)) {
      await client.query('UPDATE document_batches SET paused=true,updated_at=now() WHERE id=$1', [job.batch_id])
    }
    if (job.batch_id && !job.target_id && ['source_conflict', 'cannot_copy', 'cannot_add_to_folder'].includes(outcome)) {
      await client.query("UPDATE premium_usage SET state='released' WHERE operation_id=$1 AND state='reserved'", [job.id])
    }
    const reserved = await client.query('SELECT 1 FROM number_reservations WHERE operation_id=$1 LIMIT 1', [job.id])
    if (reserved.rowCount) {
      // A conflict with a reservation requires explicit void so the history accounts for that number.
      await client.query("UPDATE save_operations SET phase='verify_manual' WHERE id=$1", [job.id])
    }
  })
}

export async function addVersion(client: Query, user: string, file: string, fields: Field[], occurrences: Occurrence[], version = ruleVersion) {
  const id = randomUUID()
  await client.query('INSERT INTO template_versions(id,user_id,file_id,fields,occurrences,rule_version) VALUES ($1,$2,$3,$4,$5,$6)',
    [id, user, file, JSON.stringify(fields), JSON.stringify(occurrences), version])
  await client.query('UPDATE documents SET active_version=$3 WHERE user_id=$1 AND file_id=$2', [user, file, id])
  return id
}

async function finalize(db: Database, job: Job, run: RunRow, target: string, title: string, occurrences: Occurrence[], unchanged = false) {
  await tx(db, async client => {
    const saved = await row(client, `UPDATE save_operations SET phase='done',target_id=$3,lease_until=NULL,
      outcome=$4,updated_at=now() WHERE id=$1 AND lease_version=$2 AND lease_until>now() RETURNING id`,
      [...owned(job), target, unchanged && job.intent.mode === 'existing' ? 'unchanged' : null])
    if (!saved) throw new LeaseLost()
    if (job.batch_id) await client.query("UPDATE premium_usage SET state='used' WHERE operation_id=$1 AND state='reserved'", [job.id])
    const display = job.intent.mode === 'copy' ? job.intent.title : title
    await client.query(`INSERT INTO output_documents(operation_id,user_id,file_id,title,mode,occurrences)
      VALUES ($1,$2,$3,$4,$5,$6)`, [job.id, job.user_id, target, display, job.intent.mode, JSON.stringify(occurrences)])
    await client.query(`WITH committed AS (
      UPDATE number_reservations SET state='committed' WHERE operation_id=$1 AND state='reserved'
      RETURNING user_id,series_id,field_id,number
    ) UPDATE number_heads h SET committed=greatest(h.committed,c.number)
      FROM committed c WHERE h.user_id=c.user_id AND h.series_id=c.series_id AND h.field_id=c.field_id`, [job.id])
    await client.query('UPDATE update_drafts SET finished=true,updated_at=now() WHERE id=$1', [run.draft_id])
    if (job.intent.mode === 'existing' && run.template_version && !unchanged) {
      const current = await row<{active_version: string}>(client,
        'SELECT active_version FROM documents WHERE user_id=$1 AND file_id=$2 FOR UPDATE', [job.user_id, target])
      if (current?.active_version === run.template_version) {
        await addVersion(client, job.user_id, target, run.payload.fields, occurrences, run.payload.ruleVersion)
      }
    }
  })
}

export async function processJob(db: Database, original: Job, resolveGateway = async (run: RunRow) =>
  (await driveAccess(db, run.user_id, run.google_sub)).gateway) {
  let job = original
  const run = await loadRun(db, job.user_id, job.run_id)
  if (!run) return conflict(db, job, 'missing_run')
  const pin = run.payload
  try {
    const gateway = await resolveGateway(run)
    if (job.phase === 'write_sent') {
      const target = await gateway.get(job.target_id!)
      try {
        verifyWrite(target, job.proof!)
      } catch {
        if (job.outcome !== 'retry_write' || target.revisionId !== job.proof!.revision ||
            fingerprint(target) !== job.proof!.before) {
          await wait(db, job, 'uncertain_write')
          return
        }
        const plan = prepareWrite(target, pin.occurrences, new Map(pin.values), pin.pages)
        job = await step(db, job, 'write_sent', target.documentId, job.proof)
        await gateway.batch(target.documentId, job.proof!.revision, plan.requests)
        const written = await gateway.get(target.documentId)
        verifyWrite(written, job.proof!)
      }
      await finalize(db, job, run, target.documentId, target.title, job.proof!.next)
      return
    }
    if (job.phase === 'copy_sent') {
      const search = await gateway.findCopies(marker(job))
      const ids = [...new Set(search.files.map(file => file.id))]
      if (ids.length > 1) return wait(db, job, 'multiple_copies', ids, true)
      if (search.incomplete || ids.length !== 1) return wait(db, job, 'uncertain_copy', ids)
      job = await step(db, job, 'copy_ready', ids[0], null)
    }
    if (job.phase === 'queued' && job.intent.mode === 'copy') {
      const metadata = await gateway.file(run.file_id)
      if (metadata.capabilities?.canCopy !== true) return conflict(db, job, 'cannot_copy')
      if (job.intent.folder) {
        const folder = await gateway.file(job.intent.folder)
        if (folder.mimeType !== folderMime || folder.capabilities?.canAddChildren !== true) {
          return conflict(db, job, 'cannot_add_to_folder')
        }
      }
      assertSource(await gateway.get(run.file_id, pin.source.readOnly), pin)
      job = await step(db, job, 'copy_sent', null, null)
      let copied
      try {
        copied = await gateway.copy(run.file_id, job.intent.title, marker(job), job.intent.folder, job.operation_key)
      } catch (error) {
        if (error instanceof GoogleError && [400, 401, 403, 404].includes(error.status)) {
          return conflict(db, job, 'cannot_copy')
        }
        throw error
      }
      job = await step(db, job, 'copy_ready', copied.id, null)
    }

    let target
    if (job.phase === 'copy_ready') {
      const metadata = await gateway.file(job.target_id!)
      if (metadata.trashed || metadata.mimeType !== docsMime || metadata.appProperties?.lenepOperation !== marker(job)) {
        return wait(db, job, 'copy_identity_mismatch', [], true)
      }
      target = await gateway.get(job.target_id!, pin.source.readOnly && !pin.occurrences.length && !pin.pages?.length)
      const source = await gateway.get(run.file_id, pin.source.readOnly)
      try { assertSource(source, pin) } catch (error) {
        if (error instanceof InputError) return conflict(db, job, 'copy_conflict_kept')
        throw error
      }
      if (copyFingerprint(target) !== copyFingerprint(source)) return conflict(db, job, 'copy_conflict_kept')
    } else {
      target = await gateway.get(run.file_id)
      assertSource(target, pin)
    }
    const current = await row<{ active_version: string | null; removed: boolean }>(db,
      'SELECT active_version,removed FROM documents WHERE user_id=$1 AND file_id=$2', [job.user_id, run.file_id])
    if (current?.removed || current?.active_version !== run.template_version) return conflict(db, job, 'source_conflict')
    const plan = prepareWrite(target, pin.occurrences, new Map(pin.values), pin.pages)
    if (!plan.requests.length) return finalize(db, job, run, target.documentId, target.title, plan.next, true)
    const proof = { ...plan.proof, revision: revision(target) }
    job = await step(db, job, 'write_sent', target.documentId, proof)
    try {
      await gateway.batch(target.documentId, proof.revision, plan.requests)
    } catch (error) {
      if (error instanceof GoogleError && [400, 401, 403, 404].includes(error.status)) {
        const snapshot = await gateway.get(target.documentId)
        if (fingerprint(snapshot) === proof.before || snapshot.revisionId !== proof.revision) {
          try { verifyWrite(snapshot, proof) } catch { return conflict(db, job, 'source_conflict') }
        }
      }
      else throw error
    }
    const written = await gateway.get(target.documentId)
    verifyWrite(written, proof)
    await finalize(db, job, run, written.documentId, written.title, plan.next)
  } catch (error) {
    if (error instanceof LeaseLost) return
    if (error instanceof AuthError) return wait(db, job, 'reconnect_drive')
    if (job.phase === 'write_sent') return wait(db, job, 'uncertain_write')
    if (job.phase === 'copy_sent') return wait(db, job, 'uncertain_copy')
    if (error instanceof InputError) return conflict(db, job, 'source_conflict')
    await wait(db, job, 'google_unavailable')
  }
}

export async function resolveManually(db: Database, user: string, id: string, action: 'resume' | 'void',
  requestTarget?: string, confirmer?: (job: Job, run: RunRow, target: string) => Promise<void>) {
  const job = await getJob(db, user, id)
  if (!job || job.phase !== 'verify_manual') throw new InputError('Thao tác chưa ở trạng thái cần xử lý thủ công.', "This operation is not awaiting manual review.")
  if (action === 'resume' && !job.resume_phase) throw new InputError('Bản đã duyệt xung đột. Hãy đánh dấu bỏ số rồi tạo bản xem trước mới.', "The approved version conflicts with the current document. Void the reservation and create a new preview.")
  const run = (await loadRun(db, user, job.run_id))!
  const target = requestTarget || job.target_id
  if (action === 'resume' && target) {
    if (job.proof && target !== job.target_id) throw new InputError('Hãy dùng đúng tài liệu của lần ghi.', "Use the exact document associated with this write.")
    if (confirmer) await confirmer(job, run, target)
    else {
      const { gateway } = await driveAccess(db, user, run.google_sub)
      if (job.intent.mode === 'copy' && (await gateway.file(target)).appProperties?.lenepOperation !== marker(job)) {
        throw new InputError('Bản sao không thuộc thao tác này.', "This copy is not associated with this operation.")
      }
    }
  }
  return tx(db, async client => {
    const updated = await row<Job>(client, `UPDATE save_operations SET phase=$4,target_id=$5,outcome=$6,next_at=now(),
      attempts=0,lease_until=NULL,updated_at=now(),lease_version=lease_version+1
      WHERE user_id=$1 AND id=$2 AND lease_version=$3 AND phase='verify_manual' RETURNING *`,
      [user, id, job.lease_version, action === 'void' ? 'void' : job.proof ? 'write_sent' : target && job.intent.mode === 'copy' ?
        'copy_ready' : job.resume_phase,
        target, action === 'void' && job.batch_id ? job.outcome : action === 'resume' && job.proof ? 'retry_write' : null])
    if (!updated) throw new InputError('Trạng thái thao tác đã thay đổi.', "The operation status has changed.")
    if (action === 'void') await client.query("UPDATE number_reservations SET state='void' WHERE operation_id=$1 AND state='reserved'", [id])
    if (action === 'void' && job.batch_id && !job.target_id &&
      ['source_conflict', 'cannot_copy', 'cannot_add_to_folder'].includes(job.outcome ?? '')) {
      await client.query("UPDATE premium_usage SET state='released' WHERE operation_id=$1 AND state='reserved'", [id])
    }
    return updated
  })
}

export async function publicStatus(db: Query, job: Job) {
  const numbers = (await db.query('SELECT field_id,number::text,state FROM number_reservations WHERE operation_id=$1',
    [job.id])).rows
  return {
    id: job.id, state: job.phase, active: running.has(job.phase), mode: job.intent.mode,
    title: job.intent.title, target: job.target_id, alternatives: job.candidate_files,
    outcome: job.outcome, numbers, updatedAt: job.updated_at, canResume: !!job.resume_phase,
  }
}

export function startWorker(db: Database) {
  let pending: Promise<void> | undefined
  const timer = setInterval(() => {
    if (pending) return
    pending = (async () => {
      const job = await claim(db)
      if (job) await processJob(db, job)
    })().catch(() => console.error('LENEP worker failed to process an operation')).finally(() => { pending = undefined })
  }, 700)
  timer.unref()
  return async () => { clearInterval(timer); await pending }
}
