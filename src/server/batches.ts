import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { cellText, maxBatchColumns, maxBatchRows, normalizedInput, sheetDate } from '../core/batch.ts'
import type { BatchDraft, BatchReview, BatchReviewRow, Binding, Cell } from '../core/batch.ts'
import { todayAt } from '../core/calendar.ts'
import { InputError, resolve } from '../core/docs.ts'
import { currentInteger, evaluateFields, fieldDrafts } from '../core/fields.ts'
import type { Counter, FieldInput } from '../core/fields.ts'
import { number } from '../core/formula.ts'
import { driveAccess } from './auth.ts'
import type { auth } from './auth.ts'
import { row, tx } from './db.ts'
import type { Database, Query } from './db.ts'
import { fileId, newDraft, ownedDocument, uuid, versionOf } from './documents.ts'
import { GoogleError } from './google.ts'
import type { Google } from './google.ts'
import { pdfForFile, sendDownload } from './pdf.ts'
import { enqueueInTransaction, getJob, publicStatus } from './save-queue.ts'
import type { Pin } from './save-queue.ts'
import { quotaForBatch, requirePremium } from './entitlements.ts'
import { assertSource, buildPreview } from './workflow.ts'
import { fingerprint } from './integrity.ts'
import { buildZip, uniqueEntryName } from './zip.ts'

type Review = BatchReview & { pins: { id: string; title: string; pin: Pin }[] }
type Batch = {
  id: string; file_id: string; draft: BatchDraft; review: Review | null; jobs: { id: string; job: string }[] | null
  title: string; updated_at: Date; revision: number; day: string; paused: boolean; retried: string[]
}
const batchQuery = `SELECT b.*,coalesce(d.display_name,d.title) AS title FROM document_batches b
  JOIN documents d USING (user_id,file_id) WHERE b.user_id=$1`

function invalid() {
  return new InputError('Kiểm tra bảng dữ liệu và thử lại.', 'Check the data table and try again.')
}

function validatedDraft(draft: BatchDraft, fields: BatchDraft['fields'], version: string): BatchDraft {
  if (!draft || !['web', 'csv', 'sheets'].includes(draft.source) || !Array.isArray(draft.columns) ||
    !Array.isArray(draft.rows) || draft.columns.length > maxBatchColumns || draft.rows.length > maxBatchRows ||
    !Array.isArray(draft.fields) || typeof draft.title !== 'string' || draft.title.length > 200 || typeof draft.folder !== 'string' ||
    (draft.folder && !/^[A-Za-z0-9_-]{5,160}$/.test(draft.folder)) || typeof draft.zone !== 'string' ||
    draft.zone.length > 100 || !draft.bindings || typeof draft.bindings !== 'object') throw invalid()
  const columnIds = new Set<string>()
  for (const column of draft.columns) {
    if (!column || typeof column.name !== 'string' || column.name.length > 200 || columnIds.has(uuid(column.id))) throw invalid()
    columnIds.add(column.id)
  }
  const rowIds = new Set<string>()
  for (const item of draft.rows) {
    if (!item || rowIds.has(uuid(item.id)) || !Array.isArray(item.cells) || item.cells.length !== draft.columns.length ||
      item.cells.some(cell => !(typeof cell === 'string' && cell.length <= 8000) &&
        (!cell || typeof cell !== 'object' || typeof cell.text !== 'string' || cell.text.length > 8000 ||
        (cell.value !== undefined && (typeof cell.value !== 'string' || cell.value.length > 200)) ||
        (cell.date !== undefined && (typeof cell.date !== 'string' || cell.date.length > 10)) ||
        (cell.error !== undefined && typeof cell.error !== 'boolean')))) throw invalid()
    rowIds.add(item.id)
  }
  if (draft.key && !columnIds.has(draft.key)) throw invalid()
  const old = new Map(draft.fields.filter(field => field && typeof field === 'object').map(field => [field.id, field]))
  const bindings: BatchDraft['bindings'] = {}, aliases: Record<string, string> = {}
  for (const field of fields.filter(field => field.source.kind === 'manual')) {
    const prior = old.get(field.id)
    if (draft.version !== version && (prior?.type !== field.type || prior.source?.kind !== 'manual')) continue
    const binding = draft.bindings[field.id]
    if (binding) {
      if (typeof binding !== 'object' || (binding.column && !columnIds.has(binding.column)) ||
        (binding.constant !== undefined && (typeof binding.constant !== 'string' || binding.constant.length > 2000)) ||
        (binding.locale && !['vi', 'en'].includes(binding.locale)) ||
        (binding.date && !['iso', 'dmy', 'mdy'].includes(binding.date)) ||
        (binding.blank !== undefined && typeof binding.blank !== 'boolean')) throw invalid()
      bindings[field.id] = binding
    }
    const alias = draft.aliases?.[field.id]
    if (typeof alias === 'string' && alias.length <= 200) aliases[field.id] = alias
  }
  const sheet = draft.sheet
  if (sheet && (typeof sheet.id !== 'string' || !/^[A-Za-z0-9_-]{5,160}$/.test(sheet.id) ||
    !Number.isInteger(sheet.tab) || typeof sheet.header !== 'boolean' || typeof sheet.range !== 'string' ||
    sheet.range.length > 30)) throw invalid()
  const columns = draft.columns.map(column => ({
    ...column, name: draft.source === 'web' ? fields.find(field => field.id === column.id)?.name ?? column.name : column.name,
  }))
  const additions = draft.source === 'web' && draft.version !== version ?
    fields.filter(field => field.source.kind === 'manual' && !columnIds.has(field.id)) : []
  if (columns.length + additions.length > maxBatchColumns) throw invalid()
  for (const field of additions) {
    columns.push({ id: field.id, name: field.name })
    bindings[field.id] = { column: field.id }
  }
  return { version, fields, source: draft.source, columns,
    rows: additions.length ? draft.rows.map(row => ({ ...row, cells: [...row.cells, ...additions.map(() => '')] })) : draft.rows,
    bindings, aliases, folder: draft.folder, title: draft.title.trim(), zone: draft.zone, key: draft.key, sheet }
}

export function sheetRange(raw: string) {
  const match = raw.trim().toUpperCase().match(/^([A-Z]{1,3})([1-9]\d{0,6}):([A-Z]{1,3})([1-9]\d{0,6})$/)
  if (!match) throw new InputError('Chọn vùng ô có điểm đầu và cuối, ví dụ A1:E30.', 'Enter a bounded cell range, such as A1:E30.')
  const [, first, firstRow, last, lastRow] = match
  const column = (name: string) => Array.from(name).reduce((value, char) => value * 26 + char.charCodeAt(0) - 64, 0)
  const rows = +lastRow - +firstRow + 1, width = column(last) - column(first) + 1
  if (rows < 1 || rows > maxBatchRows + 1 || width < 1 || width > maxBatchColumns) throw invalid()
  return { range: match[0], rows, width }
}

function sheetId(raw: unknown) {
  if (typeof raw !== 'string') throw invalid()
  const value = raw.trim()
  const match = value.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]+)(?:[/?#]|$)/)
  if (match || /^[A-Za-z0-9_-]{5,160}$/.test(value)) return fileId(match?.[1] ?? value)
  throw new InputError('Liên kết Google Sheets không hợp lệ.', 'This Google Sheets link is invalid.')
}

async function checkDestination(gateway: Google, folderId: string) {
  if (!folderId) return undefined
  const folder = await gateway.file(folderId)
  if (folder.trashed || folder.mimeType !== 'application/vnd.google-apps.folder' || !folder.capabilities?.canAddChildren) {
    throw new InputError('Không thể tạo tệp trong thư mục đích.', 'Files cannot be created in the destination folder.')
  }
  return folder.name
}

function publicReview(review: Review | null) {
  if (!review) return null
  const { pins: _pins, ...visible } = review
  return visible
}

function outputTitle(pattern: string, fallback: string, fields: BatchDraft['fields'], values: [string, string | undefined][], index: number) {
  const tokens = new Map<string, string | undefined>(values)
  tokens.set('row', String(index + 1))
  for (const match of pattern.matchAll(/\{([^{}]+)\}/g)) {
    if (!tokens.has(match[1]) || !tokens.get(match[1])) {
      const error = new InputError('Tên bản sao thiếu giá trị cho ' + match[1] + '.', 'The copy title needs a value for ' + match[1] + '.')
      error.fieldId = fields.find(field => field.code === match[1])?.id
      throw error
    }
  }
  const title = (pattern || fallback + ' · {row}').replace(/\{([^{}]+)\}/g, (_, code: string) => tokens.get(code) ?? '')
    .trim().slice(0, 200).replace(/[\uD800-\uDBFF]$/, '')
  if (!title || /[\r\n]/.test(title)) throw invalid()
  return title
}

export function batchRoutes(db: Database, app: FastifyInstance, requireUser: ReturnType<typeof auth>['requireUser'], access = driveAccess) {
  async function premium(request: FastifyRequest) {
    const user = await requireUser(request)
    await requirePremium(db, user.id)
    return user.id
  }
  async function batch(client: Query, user: string, id: unknown, lock = false) {
    const record = await row<Batch>(client, batchQuery + ' AND b.id=$2' + (lock ? ' FOR UPDATE OF b' : ''), [user, uuid(id)])
    if (!record) throw new InputError('Không tìm thấy lô tài liệu.', 'This batch was not found.')
    return record
  }
  function dayFor(zone: string) {
    try { return todayAt(new Date(), zone) }
    catch { throw new InputError('Múi giờ không hợp lệ.', 'Enter a valid time zone.') }
  }

  async function details(user: string, record: Batch) {
    return { ...record, review: publicReview(record.review),
      jobs: record.jobs && await Promise.all(record.jobs.map(async item => ({
        id: item.id, status: await publicStatus(db, (await getJob(db, user, item.job))!),
      }))) }
  }

  app.post<{ Body: { id: string; revision: string } }>('/api/premium/mark-check', async request => {
    const user = await premium(request)
    const doc = await ownedDocument(db, user, fileId(request.body?.id))
    const { gateway } = await access(db, user, doc.google_sub)
    const snapshot = await gateway.get(doc.file_id)
    if (typeof request.body?.revision !== 'string' || snapshot.revisionId !== request.body.revision) {
      throw new InputError('Tài liệu đã đổi. Mở lại tài liệu và quét lại vùng cần đánh dấu.',
        'The document changed. Reopen it and scan again.')
    }
    return { ok: true }
  })

  app.post<{ Body: { id: string; tab?: number; range?: string; picked?: boolean } }>('/api/premium/sheets', async request => {
    const user = await premium(request)
    const id = sheetId(request.body?.id)
    const { gateway } = await access(db, user)
    try {
      const book = await gateway.spreadsheet(id)
      const tabs = book.sheets.map(sheet => sheet.properties).filter(tab => !!tab.gridProperties)
      if (request.body.range === undefined) return { id, title: book.properties.title, tabs }
      const tab = tabs.find(item => item.sheetId === request.body.tab)
      if (!tab || typeof request.body.range !== 'string') throw invalid()
      const { range, rows, width } = sheetRange(request.body.range)
      const data = await gateway.spreadsheet(id, "'" + tab.title.replaceAll("'", "''") + "'!" + range)
      const grid = data.sheets.find(sheet => sheet.properties.sheetId === tab.sheetId)?.data?.[0]?.rowData ?? []
      const cells: Cell[][] = Array.from({ length: Math.min(rows, grid.length) }, (_, r) =>
        Array.from({ length: width }, (_, c) => {
          const cell = grid[r]?.values?.[c]
          const text = cell?.formattedValue ?? ''
          if (cell?.effectiveValue?.errorValue) return { text, error: true }
          const value = cell?.effectiveValue?.numberValue
          if (value === undefined) return text
          const isDate = ['DATE', 'DATE_TIME'].includes(cell?.effectiveFormat?.numberFormat?.type ?? '')
          if (isDate) {
            try { return { text, date: sheetDate(value) } }
            catch { return { text, error: true } }
          }
          return { text, value: String(value) }
        }))
      return { id, title: book.properties.title, tabs, cells }
    } catch (error) {
      if (error instanceof GoogleError) {
        if (['SERVICE_DISABLED', 'accessNotConfigured'].includes(error.reason)) throw new InputError(
          'Google Sheets API chưa được bật cho LENEP. Bạn có thể dùng bảng LENEP hoặc tệp CSV.',
          'The Google Sheets API is not enabled for LENEP. You can use a LENEP table or a CSV file.')
        if ([403, 404].includes(error.status)) {
          throw new GoogleError(error.status, request.body.picked ? 'google_read_unavailable' : 'picker_required')
        }
      }
      throw error
    }
  })

  app.get('/api/premium/batches', async request => {
    const user = (await requireUser(request)).id
    return (await db.query(batchQuery.replace('b.*', 'b.id,b.file_id,b.updated_at,b.jobs IS NOT NULL AS started') + ' ORDER BY b.updated_at DESC LIMIT 100', [user])).rows
  })

  app.post<{ Body: { file: string; zone: string } }>('/api/premium/batches', async request => {
    const user = await premium(request)
    const doc = await ownedDocument(db, user, fileId(request.body?.file))
    const version = await versionOf(db, user, doc)
    if (!version) throw new InputError('Hãy lưu cấu hình mẫu trước.', 'Save the template first.')
    const id = randomUUID(), fields = fieldDrafts(version.fields)
    const columns = fields.filter(field => field.source.kind === 'manual').map(field => ({ id: field.id, name: field.name }))
    const draft = validatedDraft({
      version: version.id, fields, source: 'web', columns, rows: [{ id: randomUUID(), cells: columns.map(() => '') }],
      bindings: Object.fromEntries(columns.map(column => [column.id, { column: column.id }])),
      title: '', folder: '', zone: request.body.zone,
    }, fields, version.id)
    await db.query('INSERT INTO document_batches(id,user_id,file_id,draft,day) VALUES($1,$2,$3,$4,$5)',
      [id, user, doc.file_id, JSON.stringify(draft), dayFor(draft.zone)])
    return details(user, await batch(db, user, id))
  })

  app.get<{ Params: { id: string } }>('/api/premium/batches/:id', async request => {
    const user = (await requireUser(request)).id
    return details(user, await batch(db, user, request.params.id))
  })

  app.post<{ Params: { id: string }; Body: { draft: BatchDraft; revision: number; review?: boolean } }>(
    '/api/premium/batches/:id/draft', async request => {
      const user = await premium(request)
      const record = await batch(db, user, request.params.id)
      if (record.jobs || record.revision !== request.body?.revision) throw invalid()
      const doc = await ownedDocument(db, user, record.file_id)
      const version = await versionOf(db, user, doc)
      if (!version) throw invalid()
      const draft = validatedDraft(request.body.draft, fieldDrafts(version.fields), version.id)
      if (request.body.review && request.body.draft.version !== version.id) {
        throw new InputError('Mẫu đã đổi. Lưu nháp rồi kiểm tra lại cặp ghép.', 'The template changed. Save the draft and review the mappings.')
      }
      let review: Review | null = null
      if (request.body.review) {
        const { gateway } = await access(db, user, doc.google_sub)
        const file = await gateway.file(doc.file_id)
        if (!file.capabilities?.canCopy) throw new InputError('Google không cho sao chép tài liệu này.', 'Google does not allow this document to be copied.')
        const folderName = await checkDestination(gateway, draft.folder)
        const readOnly = !file.capabilities.canEdit
        const snapshot = await gateway.get(doc.file_id, readOnly)
        const today = record.draft.zone === draft.zone ? record.day : dayFor(draft.zone)
        const present = new Map<string, string[]>()
        for (const occurrence of version.occurrences) {
          const current = resolve(snapshot, occurrence), key = occurrence.fieldId!
          present.set(key, [...(present.get(key) ?? []), current.text])
        }
        const heads = new Map<string, string>()
        for (const field of version.fields.filter(field => field.source.kind === 'increment')) {
          const head = await row<{ allocated: string }>(db, `SELECT allocated::text FROM number_heads
            WHERE user_id=$1 AND series_id=$2 AND field_id=$3`, [user, doc.series_id, field.id])
          const existing = [...new Set((present.get(field.id) ?? []).map(text => currentInteger(text, field)))]
          if (!head && existing.length !== 1) throw new InputError('Giá trị ban đầu của bộ đếm không thống nhất.',
            'The initial counter values disagree.')
          heads.set(field.id, head?.allocated ?? existing[0])
        }
        const indices = new Map(draft.columns.map((column, i) => [column.id, i]))
        const manual = version.fields.filter(field => field.source.kind === 'manual')
        const keyIndex = draft.key ? indices.get(draft.key) : undefined
        const keys = new Map<string, number>()
        if (keyIndex !== undefined) for (const item of draft.rows.filter(item => !item.skip)) {
          const key = cellText(item.cells[keyIndex]).trim()
          keys.set(key, (keys.get(key) ?? 0) + 1)
        }
        review = { id: randomUUID(), today, folderName, rows: [], pins: [] }
        const sourceFingerprint = fingerprint(snapshot)
        for (const [index, item] of draft.rows.entries()) {
          const key = keyIndex === undefined ? undefined : cellText(item.cells[keyIndex]).trim()
          const result: BatchReviewRow = { id: item.id, key }
          review.rows.push(result)
          if (item.skip) continue
          try {
            if (key !== undefined && (!key || keys.get(key)! > 1)) throw new InputError(
              'Mã dòng bị trống hoặc trùng.', 'The row key is blank or duplicated.')
            const input: [string, FieldInput][] = manual.map(field => {
              const binding: Binding = draft.bindings[field.id] ?? {}
              const value = binding.column ? item.cells[indices.get(binding.column)!] : binding.constant
              try { return [field.id, normalizedInput(value, field, binding)] }
              catch (error) { if (error instanceof InputError) error.fieldId = field.id; throw error }
            })
            const counters = new Map<string, Counter>([...heads].map(([id, previous]) =>
              [id, { previous, value: number(previous).plus(1).toFixed() }]))
            if ([...counters.values()].some(counter => counter.value.replace('-', '').length > 50)) throw invalid()
            const business = evaluateFields(version.fields, present, new Map(input), { today, counters })
            const preview = buildPreview(snapshot, version.occurrences, business.values, sourceFingerprint)
            const display = new Map(business.outputs.map(output => [output.id, output.display]))
            result.title = outputTitle(draft.title, snapshot.title, draft.fields,
              version.fields.map(field => [field.code, display.get(field.id)]), index)
            result.positions = preview.rows
            const candidates = [...counters].filter(([id]) => business.outputs.some(output => output.id === id && output.intent === 'set'))
            review.pins.push({ id: item.id, title: result.title, pin: {
              source: { title: snapshot.title, revisionId: snapshot.revisionId, readOnly },
              fingerprint: preview.fingerprint, ruleVersion: version.rule_version, today, fields: version.fields,
              occurrences: version.occurrences, values: [...business.values], candidates, inputs: input, outputs: business.outputs,
            } })
            for (const [id, candidate] of candidates) heads.set(id, candidate.value)
          } catch (error) {
            if (!(error instanceof InputError)) throw error
            Object.assign(result, { error: error.message, errorEn: error.messageEn, fieldId: error.fieldId })
          }
        }
      }
      const change = await db.query(`UPDATE document_batches SET draft=$3,review=$4,revision=revision+1,updated_at=now(),day=$6
        WHERE user_id=$1 AND id=$2 AND revision=$5 AND jobs IS NULL`,
        [user, record.id, JSON.stringify(draft), review && JSON.stringify(review), record.revision, record.draft.zone === draft.zone ? record.day : dayFor(draft.zone)])
      if (!change.rowCount) throw invalid()
      return details(user, await batch(db, user, record.id))
    })

  app.post<{ Params: { id: string }; Body: { review: string } }>('/api/premium/batches/:id/start', async request => {
    const user = (await requireUser(request)).id
    const record = await batch(db, user, request.params.id)
    if (record.review?.id !== request.body?.review || !record.review?.pins.length) throw invalid()
    if (record.jobs) return details(user, record)
    const doc = await ownedDocument(db, user, record.file_id)
    const { gateway } = await access(db, user, doc.google_sub)
    const file = await gateway.file(doc.file_id)
    if (file.trashed || !file.capabilities?.canCopy) throw new InputError('Tài liệu chưa thể sao chép.', 'The document cannot be copied yet.')
    await checkDestination(gateway, record.draft.folder)
    const { pin } = record.review.pins[0]
    assertSource(await gateway.get(doc.file_id, pin.source.readOnly), pin)
    const result = await tx(db, async client => {
      const current = await batch(client, user, record.id, true)
      if (current.review?.id !== request.body.review) throw invalid()
      if (current.jobs) return current
      const source = await ownedDocument(client, user, current.file_id, true)
      if (source.active_version !== current.draft.version) throw new InputError('Mẫu đã đổi. Hãy xem trước lại.', 'The template changed. Review again.')
      const period = await quotaForBatch(client, user, current.review!.pins.length)
      const jobs: NonNullable<Batch['jobs']> = []
      for (const item of current.review!.pins) {
        const run = randomUUID(), draft = await newDraft(client, user, source, current.draft.zone, item.pin.inputs, item.pin.today)
        await client.query(`INSERT INTO update_runs(id,draft_id,user_id,file_id,google_sub,series_id,template_version,payload)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [run, draft.id, user, source.file_id, source.google_sub, source.series_id,
          source.active_version, JSON.stringify(item.pin)])
        // The batch keeps its own draft. Do not surface these internally generated drafts in single-document editing.
        await client.query('UPDATE update_drafts SET finished=true WHERE id=$1', [draft.id])
        const job = await enqueueInTransaction(client, user, run, {
          runId: run, mode: 'copy', title: item.title, ...(current.draft.folder ? { folder: current.draft.folder } : {}),
        }, current.id)
        if (period) await client.query("INSERT INTO premium_usage(operation_id,period_id,state) VALUES($1,$2,'reserved')", [job.id, period])
        jobs.push({ id: item.id, job: job.id })
      }
      await client.query('UPDATE document_batches SET jobs=$3,updated_at=now() WHERE user_id=$1 AND id=$2',
        [user, current.id, JSON.stringify(jobs)])
      return { ...current, jobs }
    })
    return details(user, result)
  })
  app.post<{ Params: { id: string } }>('/api/premium/batches/:id/resume', async request => {
    const user = (await requireUser(request)).id
    const record = await batch(db, user, request.params.id)
    if (!record.jobs || !record.paused) throw invalid()
    const doc = await ownedDocument(db, user, record.file_id)
    if (doc.active_version !== record.draft.version) throw new InputError('Mẫu đã đổi. Chuyển các dòng chưa xử lý sang nháp mới.',
      'The template changed. Move the unprocessed rows to a new draft.')
    const { gateway } = await access(db, user, doc.google_sub)
    const file = await gateway.file(doc.file_id)
    if (file.trashed || !file.capabilities?.canCopy) throw new InputError('Tài liệu chưa thể sao chép.', 'The document cannot be copied yet.')
    await checkDestination(gateway, record.draft.folder)
    const pin = record.review!.pins[0].pin
    assertSource(await gateway.get(doc.file_id, pin.source.readOnly), pin)
    await db.query('UPDATE document_batches SET paused=false,updated_at=now() WHERE user_id=$1 AND id=$2', [user, record.id])
    return details(user, await batch(db, user, record.id))
  })

  app.post<{ Params: { id: string } }>('/api/premium/batches/:id/retry', async request => {
    const user = await premium(request)
    const id = await tx(db, async client => {
      const record = await batch(client, user, request.params.id, true)
      if (!record.jobs) throw invalid()
      const doc = await ownedDocument(client, user, record.file_id)
      const version = await versionOf(client, user, doc)
      if (!version) throw invalid()
      const original = new Map(record.jobs.map(item => [item.job, item.id]))
      const candidates = await client.query<{ id: string; phase: string }>(`SELECT id,phase FROM save_operations
        WHERE user_id=$1 AND batch_id=$2 AND (
          ($3::boolean AND phase='queued' AND lease_version=0) OR
          (phase IN ('conflict','void') AND target_id IS NULL AND outcome IN ('cannot_copy','cannot_add_to_folder','source_conflict')))
        FOR UPDATE SKIP LOCKED`, [user, record.id, record.paused])
      const eligible = new Set(candidates.rows.map(job => original.get(job.id)))
      const queuedRows = new Set(record.jobs.map(item => item.id))
      const rows = record.draft.rows.filter(row =>
        !record.retried.includes(row.id) && (eligible.has(row.id) || !row.skip && !queuedRows.has(row.id)))
      if (!rows.length) throw new InputError('Chưa có dòng nào đủ điều kiện chuyển sang nháp mới.', 'No rows can be moved to a new draft.')
      const selected = new Set(rows.map(row => row.id))
      const cancelled = candidates.rows.filter(job => job.phase === 'queued' && selected.has(original.get(job.id)!)).map(job => job.id)
      if (cancelled.length) {
        await client.query("UPDATE save_operations SET phase='void',updated_at=now() WHERE id=ANY($1::uuid[])", [cancelled])
        await client.query("UPDATE number_reservations SET state='void' WHERE state='reserved' AND operation_id=ANY($1::uuid[])", [cancelled])
        await client.query("UPDATE premium_usage SET state='released' WHERE state='reserved' AND operation_id=ANY($1::uuid[])", [cancelled])
      }
      const draft = validatedDraft({ ...record.draft, rows: rows.map(item => ({ ...item, skip: false })) },
        fieldDrafts(version.fields), version.id)
      const newId = randomUUID()
      await client.query('INSERT INTO document_batches(id,user_id,file_id,draft,day) VALUES($1,$2,$3,$4,$5)',
        [newId, user, doc.file_id, JSON.stringify(draft), dayFor(draft.zone)])
      await client.query('UPDATE document_batches SET retried=retried || $3::uuid[],updated_at=now() WHERE user_id=$1 AND id=$2',
        [user, record.id, [...selected]])
      return newId
    })
    return details(user, await batch(db, user, id))
  })

  app.get<{ Params: { id: string } }>('/api/premium/batches/:id/pdf-zip', async (request, reply) => {
    const user = (await requireUser(request)).id
    const record = await batch(db, user, request.params.id)
    if (!record.jobs?.length) {
      throw new InputError('Lô chưa có tệp hoàn tất để xuất PDF.', 'This batch has no completed files to export as PDF.')
    }
    const done = await db.query<{ id: string; target_id: string; title: string; google_sub: string }>(
      `SELECT s.id, s.target_id, coalesce(o.title, s.intent->>'title') AS title, r.google_sub
       FROM save_operations s
       JOIN update_runs r ON r.id = s.run_id
       LEFT JOIN output_documents o ON o.operation_id = s.id
       WHERE s.user_id=$1 AND s.batch_id=$2 AND s.phase='done' AND s.target_id IS NOT NULL`,
      [user, record.id],
    )
    const byId = new Map(done.rows.map(item => [item.id, item]))
    const ordered = record.jobs.flatMap(item => {
      const found = byId.get(item.job)
      return found ? [found] : []
    })
    if (!ordered.length) {
      throw new InputError('Lô chưa có tệp hoàn tất để xuất PDF.', 'This batch has no completed files to export as PDF.')
    }

    const gateways = new Map<string, Google>()
    for (const subject of new Set(ordered.map(item => item.google_sub))) {
      gateways.set(subject, (await access(db, user, subject)).gateway)
    }

    const usedNames = new Set<string>()
    const targets = ordered.map(item => ({
      name: uniqueEntryName(item.title, usedNames),
      targetId: item.target_id,
      gateway: gateways.get(item.google_sub)!,
    }))

    const results = new Array<{ name: string; data: Buffer }>(targets.length)
    let cursor = 0
    const workers = Array.from({ length: Math.min(4, targets.length) }, async () => {
      while (cursor < targets.length) {
        const index = cursor++
        const target = targets[index]
        results[index] = { name: target.name, data: await pdfForFile(target.gateway, target.targetId) }
      }
    })
    await Promise.all(workers)

    const archiveName = uniqueEntryName(record.title || 'lenep-batch', new Set(), '.zip')
    return sendDownload(reply, buildZip(results), 'application/zip', archiveName)
  })

}
