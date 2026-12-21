import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { todayAt } from '../core/calendar.ts'
import { allTabs, blocksFor, documentLayoutFor, InputError, pageBreaksFor, pageTextFor, resolve } from '../core/docs.ts'
import type { Occurrence, Selection, Snapshot } from '../core/docs.ts'
import { compileFields, currentInteger, evaluateFields, fieldDrafts, idFormat, ruleVersion } from '../core/fields.ts'
import type { Counter, Field, FieldDraft, FieldInput } from '../core/fields.ts'
import { number } from '../core/formula.ts'
import { filePattern, googleFileId } from '../core/google-file-id.ts'
import { docsMime, importMime } from '../core/document-formats.ts'
import { driveAccess } from './auth.ts'
import { row, tx } from './db.ts'
import type { Database, Query } from './db.ts'
import { GoogleError } from './google.ts'
import type { FileInfo } from './google.ts'
import { checkedPageChanges, pageWrites } from './page-setup.ts'
import { pdfForFile } from './pdf.ts'
import { addVersion, claim, enqueue, getJob, loadRun, processJob, publicStatus, resolveManually } from './save-queue.ts'
import type { Intent, Job, Pin, RunRow } from './save-queue.ts'
import { buildPreview, mark } from './workflow.ts'
import { uniqueEntryName } from './zip.ts'

export type Access = 'readable' | 'editable' | 'unavailable' | 'grant_needed'
export type DocumentRow = {
  file_id: string; google_sub: string; series_id: string; title: string; display_name: string | null
  active_version: string | null; access: Access; removed: boolean; last_used_at: Date
}
export type Version = { id: string; fields: Field[]; occurrences: Occurrence[]; rule_version: number }
export type DraftMark = { revisionId: string; selections: Selection[]; fields: FieldDraft[] }
export type Draft = {
  id: string; file_id: string; today: string; time_zone: string; template_version: string | null
  mark_data: DraftMark | null; inputs: Array<[string, FieldInput]>; candidates: Array<[string, Counter]>
}
export type DriveAccessFn = typeof driveAccess

export function fileId(value: unknown) {
  const id = googleFileId(value)
  if (!id) throw new InputError('Hãy nhập liên kết hợp lệ của tài liệu Google Docs hoặc của tệp trên Google Drive.',
    'Enter a valid link to a Google Docs document or a Google Drive file.')
  return id
}

export function uuid(value: unknown) {
  if (typeof value !== 'string' || !idFormat.test(value)) throw new InputError('Mã tài nguyên không hợp lệ.', 'This resource ID is invalid.')
  return value
}

export function documentRow(db: Query, user: string, id: string, lock = false) {
  return row<DocumentRow>(db, 'SELECT * FROM documents WHERE user_id=$1 AND file_id=$2' + (lock ? ' FOR UPDATE' : ''), [user, id])
}

export async function ownedDocument(db: Query, user: string, id: string, lock = false) {
  const doc = await documentRow(db, user, id, lock)
  if (!doc || doc.removed) throw new InputError('Tài liệu không có trong danh sách LENEP.', 'This document is not in your LENEP list.')
  return doc
}

export async function versionOf(db: Query, user: string, doc: DocumentRow) {
  if (!doc.active_version) return undefined
  return row<Version>(db, 'SELECT * FROM template_versions WHERE id=$1 AND user_id=$2 AND file_id=$3',
    [doc.active_version, user, doc.file_id])
}

async function upsertDocument(db: Query, user: string, subject: string, file: FileInfo, series?: string) {
  return row<DocumentRow>(db, `INSERT INTO documents(user_id,file_id,google_sub,series_id,title,access)
    VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT(user_id,file_id) DO UPDATE SET title=EXCLUDED.title,
      access=EXCLUDED.access,removed=false,last_used_at=now() WHERE documents.google_sub=EXCLUDED.google_sub RETURNING *`,
    [user, file.id, subject, series ?? randomUUID(), file.name, file.capabilities?.canEdit ? 'editable' : 'readable'])
}

function draftQuery() {
  return 'SELECT id,file_id,today::text,time_zone,template_version,mark_data,inputs,candidates FROM update_drafts'
}

async function getDraft(db: Query, user: string, id: string, draftId: string, lock = false) {
  const draft = await row<Draft>(db, draftQuery() +
    ' WHERE user_id=$1 AND file_id=$2 AND id=$3 AND NOT finished' + (lock ? ' FOR UPDATE' : ''), [user, id, draftId])
  if (!draft) throw new InputError('Bản nháp đã kết thúc hoặc không tồn tại. Hãy mở một lần cập nhật mới.', 'The draft has finished or is missing. Start a new update.')
  return draft
}

export async function newDraft(db: Query, user: string, doc: DocumentRow, zone: string, inputs: Array<[string, FieldInput]> = [], pinnedDay?: string) {
  let today: string
  try {
    if (typeof zone !== 'string' || zone.length > 100) throw new RangeError()
    today = pinnedDay ?? todayAt(new Date(), zone)
  } catch { throw new InputError('Múi giờ không hợp lệ.', 'Enter a valid time zone.') }
  const id = randomUUID()
  await db.query(`INSERT INTO update_drafts(id,user_id,file_id,template_version,time_zone,today,inputs)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`, [id, user, doc.file_id, doc.active_version, zone, today, JSON.stringify(inputs)])
  return getDraft(db, user, doc.file_id, id)
}

function clientDoc(snapshot: Snapshot, doc: DocumentRow, file: FileInfo, version: Version | undefined, draft: Draft) {
  const fieldsById = new Map(version?.fields.map(field => [field.id, field]))
  const missing: Array<{ name: string; id: string; fieldId?: string }> = []
  const fields = (version?.occurrences ?? []).flatMap(occurrence => {
    const name = occurrence.fieldId ? fieldsById.get(occurrence.fieldId)?.name : undefined
    try {
      return [{ ...occurrence, field: name ?? occurrence.field, range: resolve(snapshot, occurrence).range }]
    } catch (error) {
      if (!(error instanceof InputError)) throw error
      missing.push({ id: occurrence.id, name: name ?? occurrence.field, fieldId: occurrence.fieldId })
      return []
    }
  })
  return {
    id: snapshot.documentId, title: snapshot.title, displayName: doc.display_name, revisionId: snapshot.revisionId, series: doc.series_id,
    editable: !!file.capabilities?.canEdit && !!snapshot.revisionId, copyable: !!file.capabilities?.canCopy,
    version: version?.id, definitions: fieldDrafts(version?.fields ?? []), draft,
    tabs: allTabs(snapshot.tabs).map(({ tab, path }) => {
      const page = documentLayoutFor(tab)
      return {
        id: tab.tabProperties.tabId, title: tab.tabProperties.title, path,
        ...(page ? { page } : {}),
        pageBreaks: page?.pageless ? [] : pageBreaksFor(tab),
        blocks: blocksFor(tab),
        ...pageTextFor(tab),
      }
    }),
    fields, missing,
  }
}

export function checkedInputs(value: unknown): Array<[string, FieldInput]> {
  if (!Array.isArray(value) || value.length > 80) throw new InputError('Dữ liệu nhập không hợp lệ.', 'The update inputs are invalid.')
  const result = new Map<string, FieldInput>()
  for (const pair of value) {
    if (!Array.isArray(pair) || pair.length !== 2) throw new InputError('Dữ liệu nhập không hợp lệ.', 'The update inputs are invalid.')
    const id = uuid(pair[0])
    const input = pair[1] as FieldInput
    if (!input || result.has(id) || !['keep', 'set', 'blank'].includes(input.intent) ||
        (input.intent === 'set' && (typeof input.value !== 'string' || input.value.length > 2000))) {
      throw new InputError('Giá trị hoặc ý định nhập không hợp lệ.', 'The value or update intent is invalid.')
    }
    result.set(id, input.intent === 'set' ? { intent: 'set', value: input.value } : { intent: input.intent })
  }
  return [...result]
}

export function checkedMark(value: DraftMark): DraftMark {
  if (!value || typeof value.revisionId !== 'string' || !Array.isArray(value.selections) || value.selections.length > 80 ||
      !Array.isArray(value.fields) || value.fields.length > 80 || value.selections.some(item =>
        !item?.range || typeof item.range.tabId !== 'string' || !Number.isInteger(item.range.startIndex) ||
        !Number.isInteger(item.range.endIndex) || !idFormat.test(item.fieldId ?? ''))) {
    throw new InputError('Dữ liệu vùng đánh dấu không hợp lệ.', 'The marked ranges are invalid.')
  }
  return value
}

export function compatibleInputs(previous: Pin, current: Field[]) {
  const old = new Map(previous.fields.map(field => [field.id, field]))
  const target = new Map(current.map(field => [field.id, field]))
  const skipped: string[] = []
  const inputs = previous.inputs.flatMap(([id, input]): Array<[string, FieldInput]> => {
    const before = old.get(id), after = target.get(id)
    if (before?.source.kind !== 'manual') return []
    if (!after || before.type !== after.type || after.source.kind !== 'manual') {
      skipped.push(before.name)
      return []
    }
    return [[id, input]]
  })
  return { inputs, skipped }
}

export async function listDocuments(db: Query, userId: string) {
  return (await db.query(`SELECT d.file_id,d.title,d.display_name,d.last_used_at,d.access,d.google_sub,
    coalesce(jsonb_array_length(v.fields),0) AS field_count,d.active_version IS NOT NULL as configured,
    coalesce(c.subject=d.google_sub AND NOT c.revoked,false) AS connected
    FROM documents d LEFT JOIN template_versions v ON d.active_version=v.id
    LEFT JOIN drive_connections c ON c.user_id=d.user_id
    WHERE d.user_id=$1 AND NOT d.removed ORDER BY d.last_used_at DESC`, [userId])).rows
    .map(({ google_sub: _subject, ...doc }) => doc)
}

export async function renameDocument(db: Query, userId: string, rawId: unknown, rawName: unknown) {
  const id = fileId(rawId)
  const name = typeof rawName === 'string' ? rawName.trim() : ''
  if (!name || name.length > 120) throw new InputError('Tên hiển thị cần từ 1 đến 120 ký tự.', 'Use 1 to 120 characters for the display name.')
  await ownedDocument(db, userId, id)
  await db.query('UPDATE documents SET display_name=$3 WHERE user_id=$1 AND file_id=$2', [userId, id, name])
  return { ok: true }
}

export async function removeDocument(db: Query, userId: string, rawId: unknown) {
  await db.query('UPDATE documents SET removed=true WHERE user_id=$1 AND file_id=$2', [userId, fileId(rawId)])
  return { ok: true }
}

async function readForOpen<T>(read: () => Promise<T>): Promise<T> {
  const retryDelays = [1_000, 2_000]
  for (let attempt = 0; ; attempt++) {
    try {
      return await read()
    } catch (error) {
      if (!(error instanceof GoogleError) || !([429, 500, 502, 503, 504].includes(error.status) ||
        ['rateLimitExceeded', 'userRateLimitExceeded'].includes(error.reason))) throw error
      if (attempt === retryDelays.length || error.reason === 'connection_uncertain') {
        throw new GoogleError(error.status, 'google_open_retry')
      }
      await delay(retryDelays[attempt] + Math.floor(Math.random() * 250))
    }
  }
}

export async function openDocument(
  db: Database,
  userId: string,
  body: { url: unknown; timeZone?: string; draftId?: string; newDraft?: boolean; picker?: boolean },
  access: DriveAccessFn = driveAccess,
) {
  const id = fileId(body?.url)
  const existing = await documentRow(db, userId, id)
  const drive = await access(db, userId, existing?.google_sub)
  try {
    const file = await readForOpen(() => drive.gateway.file(id))
    if (file.trashed) throw new InputError('Tệp đang nằm trong thùng rác của Google Drive.', 'This file is in Google Drive trash.')
    if (file.mimeType !== docsMime) {
      if (importMime(file)) throw new GoogleError(409, file.capabilities?.canDownload === false ? 'drive_import_download_disabled' : 'drive_import_supported')
      throw new InputError('Hãy chọn tệp Google Docs, .txt hoặc .docx để mở trong LENEP.', 'Choose a Google Docs, .txt or .docx file to open in LENEP.')
    }
    const snapshot = await readForOpen(() => drive.gateway.get(id, !file.capabilities?.canEdit))
    return tx(db, async client => {
      const document = (await upsertDocument(client, userId, drive.subject, file))!
      const version = await versionOf(client, userId, document)
      let draft: Draft | undefined
      if (body.draftId) draft = await getDraft(client, userId, id, uuid(body.draftId))
      else if (!body.newDraft) draft = await row<Draft>(client, draftQuery() +
        ' WHERE user_id=$1 AND file_id=$2 AND NOT finished ORDER BY updated_at DESC LIMIT 1', [userId, id])
      if (draft && draft.template_version !== document.active_version) {
        const old = await versionOf(client, userId, { ...document, active_version: draft.template_version })
        const current = new Map(version?.fields.map(field => [field.id, field]))
        const previous = new Map(old?.fields.map(field => [field.id, field]))
        const entries = draft.inputs.filter(([fieldId]) => previous.get(fieldId)?.type === current.get(fieldId)?.type && current.has(fieldId))
        draft = await newDraft(client, userId, document, body.timeZone ?? draft.time_zone, entries)
      }
      draft ??= await newDraft(client, userId, document, body.timeZone ?? 'Asia/Bangkok')
      return clientDoc(snapshot, document, file, version, draft)
    })
  } catch (error) {
    if (error instanceof GoogleError && ['appNotAuthorizedToFile', 'notFound', 'insufficientFilePermissions', 'PERMISSION_DENIED'].includes(error.reason)) {
      const grant = error.reason === 'appNotAuthorizedToFile' || (error.status === 404 && !body?.picker && !existing)
      await db.query('UPDATE documents SET access=$3 WHERE user_id=$1 AND file_id=$2', [userId, id, grant ? 'grant_needed' : 'unavailable'])
      const reason = grant ? (body?.picker ? 'picker_grant_missing' : 'picker_required') : 'google_read_unavailable'
      throw new GoogleError(error.status, reason)
    }
    throw error
  }
}

export async function saveDraft(
  db: Query,
  userId: string,
  body: { id: unknown; draftId: unknown; version: string | null; mark?: DraftMark | null; inputs?: unknown },
) {
  const { id, draftId, version, mark: data, inputs } = body ?? {}
  const file = fileId(id)
  const draft = await getDraft(db, userId, file, uuid(draftId))
  const changed = await db.query(`UPDATE update_drafts SET
    mark_data=CASE WHEN $6::boolean THEN $4::jsonb ELSE mark_data END,
    inputs=CASE WHEN $7::boolean THEN $5::jsonb ELSE inputs END,updated_at=now()
    WHERE user_id=$1 AND file_id=$2 AND id=$3 AND NOT finished AND template_version IS NOT DISTINCT FROM $8::uuid`, [
    userId, file, draft.id, data == null ? null : JSON.stringify(checkedMark(data)),
    inputs === undefined ? null : JSON.stringify(checkedInputs(inputs)), data !== undefined, inputs !== undefined,
    version === null ? null : uuid(version),
  ])
  if (!changed.rowCount) throw new InputError('Lần cập nhật đã kết thúc.', 'This update has ended.')
  return { ok: true }
}

export async function markDocument(
  db: Database,
  userId: string,
  body: DraftMark & { id: unknown; draftId: unknown },
  access: DriveAccessFn = driveAccess,
) {
  const id = fileId(body?.id), draftId = uuid(body?.draftId)
  const document = await ownedDocument(db, userId, id)
  const drive = await access(db, userId, document.google_sub)
  const data = checkedMark(body)
  const fields = data.fields.length ? compileFields(data.fields) : []
  const byId = new Map(fields.map(field => [field.id, field]))
  if (new Set(data.selections.map(selection => selection.fieldId)).size !== fields.length ||
      data.selections.some(selection => !byId.has(selection.fieldId!))) {
    throw new InputError('Mỗi trường cần ít nhất một vùng đánh dấu.', 'Each field needs at least one marked occurrence.')
  }
  return tx(db, async client => {
    const doc = await ownedDocument(client, userId, id, true)
    const draft = await getDraft(client, userId, id, draftId, true)
    const snapshot = await drive.gateway.get(id)
    if (snapshot.revisionId !== data.revisionId || doc.active_version !== draft.template_version) {
      throw new InputError('Tài liệu hoặc cấu hình đã đổi. Hãy mở lại trước khi lưu.', 'The document or template changed. Reopen it before saving.')
    }
    const old = await versionOf(client, userId, doc)
    const removed = old?.occurrences.filter(occurrence => !byId.has(occurrence.fieldId!))
    const { marked, occurrences } = await mark(drive.gateway, snapshot,
      data.selections.map(selection => ({ ...selection, field: byId.get(selection.fieldId!)!.name })), removed)
    const versionId = await addVersion(client, userId, id, fields, occurrences)
    const byOld = new Map(old?.fields.map(field => [field.id, field]))
    const inputs = draft.inputs.filter(([key]) => byOld.get(key)?.type === byId.get(key)?.type && byId.has(key))
    await client.query('UPDATE update_drafts SET template_version=$2,mark_data=NULL,candidates=$3,inputs=$4,updated_at=now() WHERE id=$1',
      [draftId, versionId, '[]', JSON.stringify(inputs)])
    return clientDoc(marked, doc, await drive.gateway.file(id),
      { id: versionId, fields, occurrences, rule_version: ruleVersion },
      { ...draft, template_version: versionId, mark_data: null, candidates: [], inputs })
  })
}

export async function previewDocument(
  db: Database,
  userId: string,
  body: { id: unknown; draftId: unknown; inputs?: unknown; copyOnly?: boolean; pages?: unknown; revisionId?: unknown },
  access: DriveAccessFn = driveAccess,
) {
  const id = fileId(body?.id), draftId = uuid(body?.draftId)
  const existing = await ownedDocument(db, userId, id)
  const { gateway } = await access(db, userId, existing.google_sub)
  const metadata = await gateway.file(id)
  const readOnly = !metadata.capabilities?.canEdit
  const snapshot = await gateway.get(id, readOnly)
  const pages = pageWrites(snapshot, checkedPageChanges(body.pages, snapshot)).map(update => update.proof.page)
  if (pages.length && (body.revisionId !== snapshot.revisionId || (readOnly && !metadata.capabilities?.canCopy))) {
    throw new InputError('Hãy mở lại tài liệu để xem thiết lập trang hiện tại.', 'Reopen the document to review its current page setup.')
  }
  return tx(db, async client => {
    const doc = await ownedDocument(client, userId, id, true)
    const draft = await getDraft(client, userId, id, draftId, true)
    const version = await versionOf(client, userId, doc)
    const copyOnly = body.copyOnly === true
    if (!copyOnly && (version ? draft.template_version !== version.id : !pages.length)) {
      throw new InputError('Hãy dùng cấu hình hiện hành trước.', 'Load the current template first.')
    }
    if (copyOnly && (version || !metadata.capabilities?.canCopy)) {
      throw new InputError('Chỉ tạo bản sao chưa cấu hình khi tệp cho phép sao chép.', 'Creating a copy without a template requires permission to copy the file.')
    }
    const fields = version?.fields ?? [], occurrences = version?.occurrences ?? []
    const input = checkedInputs(body.inputs ?? draft.inputs)
      .filter(([key]) => fields.some(field => field.id === key))
    const present = new Map<string, string[]>()
    for (const item of occurrences) {
      const current = resolve(snapshot, item)
      const key = item.fieldId!
      present.set(key, [...(present.get(key) ?? []), current.text])
    }
    const counters = new Map(draft.candidates)
    for (const field of fields.filter(field => field.source.kind === 'increment')) {
      const assignment = new Map(input).get(field.id)
      if (assignment && assignment.intent !== 'set') continue
      if (counters.has(field.id)) continue
      const head = await row<{ allocated: string }>(client, `SELECT allocated::text FROM number_heads
        WHERE user_id=$1 AND series_id=$2 AND field_id=$3`, [userId, doc.series_id, field.id])
      const values = [...new Set((present.get(field.id) ?? []).map(raw => currentInteger(raw, field)))]
      if (!head && values.length !== 1) throw new InputError('Giá trị ban đầu của bộ đếm ' + field.code + ' không thống nhất.',
        'The occurrences of ' + field.code + ' disagree on the initial increment value.')
      const previous = head?.allocated ?? values[0]
      const value = number(previous).plus(1).toFixed()
      if (value.replace('-', '').length > 50) throw new InputError('Số tự tăng đã vượt 50 chữ số.', 'The incrementing number exceeds 50 digits.')
      counters.set(field.id, { previous, value })
    }
    const business = evaluateFields(fields, present, new Map(input), { today: draft.today, counters })
    const selected = [...counters].filter(([key]) => business.outputs.find(item => item.id === key)?.intent === 'set' &&
      fields.find(field => field.id === key)?.source.kind === 'increment')
    const preview = buildPreview(snapshot, occurrences, business.values)
    const pin: Pin = {
      source: { revisionId: snapshot.revisionId, title: snapshot.title, readOnly }, fingerprint: preview.fingerprint,
      ruleVersion: version?.rule_version ?? ruleVersion, today: draft.today, fields, occurrences, values: [...business.values],
      candidates: selected, inputs: input, outputs: business.outputs,
      ...(pages.length ? { pages } : {}),
    }
    const runId = randomUUID()
    await client.query(`INSERT INTO update_runs(id,draft_id,user_id,file_id,google_sub,series_id,template_version,payload)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [runId, draftId, userId, id, doc.google_sub, doc.series_id, version?.id,
      JSON.stringify(pin)])
    await client.query('UPDATE update_drafts SET inputs=$2,candidates=$3,updated_at=now() WHERE id=$1',
      [draftId, JSON.stringify(input), JSON.stringify([...counters])])
    return { id: runId, rows: preview.rows, outputs: business.outputs, today: draft.today, operationKey: randomUUID(),
      copyOnly, pages, hasBlank: preview.next.some(item => item.needsMark) }
  })
}

export async function enqueueSave(db: Database, userId: string, body: Intent & { key: string }) {
  const { runId, key, mode, title, folder } = body ?? {}
  if (!['copy', 'existing'].includes(mode) || typeof title !== 'string' || !title.trim() ||
      title.length > 200 || (folder !== undefined && (typeof folder !== 'string' || !filePattern.test(folder)))) {
    throw new InputError('Ý định lưu không hợp lệ.', 'The save intent is invalid.')
  }
  const intent: Intent = { runId: uuid(runId), mode, title: title.trim(), ...(folder && mode === 'copy' ? { folder } : {}) }
  const job = await enqueue(db, userId, uuid(key), intent)
  return { statusCode: job.phase === 'done' ? 200 : 202, status: await publicStatus(db, job) }
}

export async function getSaveStatus(db: Query, userId: string, rawId: unknown) {
  const job = await getJob(db, userId, uuid(rawId))
  if (!job) throw new InputError('Thao tác không tồn tại.', 'This operation does not exist.')
  return publicStatus(db, job)
}

export async function resolveSave(db: Database, userId: string, rawId: unknown, action: unknown, target?: unknown) {
  if ((action !== 'resume' && action !== 'void') || (target !== undefined && (typeof target !== 'string' || !filePattern.test(target)))) {
    throw new InputError('Cách xử lý không hợp lệ.', 'This resolution action is invalid.')
  }
  return publicStatus(db, await resolveManually(db, userId, uuid(rawId), action, target))
}

export async function listHistory(db: Query, userId: string, limit = 100) {
  const capped = Math.max(1, Math.min(100, Math.floor(limit)))
  const history = await db.query<Job & { source: string; result_title: string | null; series: string }>(`SELECT s.*,r.file_id AS source,
    r.series_id AS series,o.title AS result_title FROM save_operations s JOIN update_runs r ON r.id=s.run_id
    LEFT JOIN output_documents o ON o.operation_id=s.id WHERE s.user_id=$1 ORDER BY s.created_at DESC LIMIT $2`, [userId, capped])
  return Promise.all(history.rows.map(async job => ({
    ...await publicStatus(db, job), source: job.source, series: job.series, title: job.result_title ?? job.intent.title,
  })))
}

export async function reuseHistory(db: Query, userId: string, body: { id: unknown; target: unknown; timeZone?: string }) {
  const { id, target, timeZone } = body ?? {}
  const job = await getJob(db, userId, uuid(id))
  if (!job || job.phase !== 'done') throw new InputError('Chỉ dùng lại dữ liệu của lần ghi thành công.', 'Only successful writes have reusable inputs.')
  const run = await loadRun(db, userId, job.run_id)
  const doc = await ownedDocument(db, userId, fileId(target))
  if (run?.series_id !== doc.series_id) throw new InputError('Lần cập nhật không thuộc mẫu này.', 'This update belongs to another template.')
  const version = await versionOf(db, userId, doc)
  const { inputs, skipped } = compatibleInputs(run.payload, version?.fields ?? [])
  return { draft: await newDraft(db, userId, doc, timeZone ?? 'Asia/Bangkok', inputs), skipped }
}

export async function adoptCopy(db: Database, userId: string, rawId: unknown, access: DriveAccessFn = driveAccess) {
  const job = await getJob(db, userId, uuid(rawId))
  if (!job || job.phase !== 'done' || !job.target_id) throw new InputError('Lần ghi chưa hoàn tất.', 'This write has not finished.')
  if (job.intent.mode === 'existing') return { id: job.target_id }
  const run = (await loadRun(db, userId, job.run_id))!
  const { gateway, subject } = await access(db, userId, run.google_sub)
  const file = await gateway.file(job.target_id)
  const snapshot = await gateway.get(job.target_id, !file.capabilities?.canEdit)
  if (file.trashed || file.mimeType !== docsMime) throw new InputError('Bản sao không còn khả dụng.', 'The copy is no longer available.')
  const output = await row<{ occurrences: Occurrence[] }>(db, 'SELECT occurrences FROM output_documents WHERE operation_id=$1',
    [job.id])
  const occurrences = output?.occurrences ?? []
  for (const occurrence of occurrences) if (!occurrence.needsMark) resolve(snapshot, occurrence)
  await tx(db, async client => {
    const doc = await upsertDocument(client, userId, subject, file, run.series_id)
    if (!doc) throw new InputError('Bản sao đã được thêm dưới tài khoản Google khác.', 'The copy was added using a different Google account.')
    if (doc.active_version && doc.series_id !== run.series_id) throw new InputError('Bản sao đã được cấu hình cho mẫu khác.', 'The copy was configured for a different template.')
    if (!doc.active_version) {
      await client.query('UPDATE documents SET series_id=$3 WHERE user_id=$1 AND file_id=$2', [userId, file.id, run.series_id])
      if (run.template_version) await addVersion(client, userId, file.id, run.payload.fields, occurrences, run.payload.ruleVersion)
    }
  })
  return { id: file.id }
}

export async function exportSavePdf(db: Database, userId: string, rawId: unknown, access: DriveAccessFn = driveAccess) {
  const job = await getJob(db, userId, uuid(rawId))
  if (!job || job.phase !== 'done' || !job.target_id) {
    throw new InputError('Chưa có tài liệu hoàn tất để xuất PDF.', 'There is no completed document to export as PDF.')
  }
  const run = await loadRun(db, userId, job.run_id)
  const output = await row<{ title: string }>(db, 'SELECT title FROM output_documents WHERE operation_id=$1', [job.id])
  const drive = await access(db, userId, run?.google_sub)
  const data = await pdfForFile(drive.gateway, job.target_id)
  const filename = uniqueEntryName(output?.title ?? job.intent.title, new Set())
  return { data, filename }
}

export async function exportDocumentPdf(db: Database, userId: string, rawId: unknown, access: DriveAccessFn = driveAccess) {
  const doc = await ownedDocument(db, userId, fileId(rawId))
  const drive = await access(db, userId, doc.google_sub)
  const data = await pdfForFile(drive.gateway, doc.file_id)
  const filename = uniqueEntryName(doc.display_name || doc.title, new Set())
  return { data, filename }
}

export async function waitForSaveJob(
  db: Database,
  userId: string,
  jobId: string,
  options: {
    processLocally?: boolean
    timeoutMs?: number
    access?: DriveAccessFn
  } = {},
) {
  const timeoutMs = options.timeoutMs ?? 25_000
  const processLocally = options.processLocally ?? true
  const access = options.access ?? driveAccess
  const resolveGateway = async (run: RunRow) => (await access(db, run.user_id, run.google_sub)).gateway
  const deadline = Date.now() + timeoutMs
  while (true) {
    const job = await getJob(db, userId, jobId)
    if (!job) throw new InputError('Thao tác không tồn tại.', 'This operation does not exist.')
    if (!['queued', 'copy_sent', 'copy_ready', 'write_sent'].includes(job.phase)) {
      return { ...(await publicStatus(db, job)), timedOut: false }
    }
    if (Date.now() >= deadline) {
      return { ...(await publicStatus(db, job)), timedOut: true }
    }
    if (processLocally) {
      const claimed = await claim(db, { userId, id: jobId })
      if (claimed) {
        await processJob(db, claimed, resolveGateway)
        continue
      }
    }
    await new Promise(resolveDelay => setTimeout(resolveDelay, 300))
  }
}
