import { useEffect, useEffectEvent, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Check, Copy, FileDown, FileSpreadsheet, FolderOpen, Plus,
  RefreshCw, Save, Table2, Trash2, Upload,
} from 'lucide-react'
import { batchCsvTemplate, batchCsvTemplateColumns, cellText, columnLabel, matchingColumn, maxBatchColumns, maxBatchRows, parseCsv } from '../core/batch.ts'
import type { BatchDraft, BatchReview, BatchRow, Binding, Cell, Column } from '../core/batch.ts'
import type { Language } from '../core/words.ts'
import { api, ApiError, download, downloadBlob } from './api.ts'
import { sourceLabel } from './field-editor.tsx'
import type { Translate } from './field-editor.tsx'
import { pick } from './picker.ts'
import { docsUrl, JobPanel, outcomeText, statusText } from './portal.tsx'
import type { Job, LibraryDoc } from './portal.tsx'
import './batch.css'

type Summary = { id: string; title: string; file_id: string; updated_at: string; started: boolean }
type Batch = Omit<Summary, 'started'> & {
  draft: BatchDraft; paused: boolean; revision: number; review: BatchReview | null; jobs: { id: string; status: Job }[] | null
  retried: string[]
}
type Sheet = { id: string; title: string; tabs: { sheetId: number; title: string; gridProperties: { rowCount: number; columnCount: number } }[]; cells?: Cell[][] }
type Props = {
  file: string; lang: Language; zone: string; tr: Translate; premium: boolean
  upgrade: () => void; openLibrary: () => void; openWorkspace: () => void
}
type Csv = { text: string; delimiter: string; header: boolean; upload?: boolean; start?: { row: number; column: number } }

function letter(index: number) {
  let label = ''
  for (let count = index + 1; count; count = Math.floor((count - 1) / 26)) label = String.fromCharCode(65 + (count - 1) % 26) + label
  return label
}

function csvDelimiter(text: string) {
  const sample = text.slice(0, 20000)
  const counts = new Map([[',', 0], ['\t', 0], [';', 0]])
  let quoted = false
  for (const char of sample) {
    if (char === '"') quoted = !quoted
    else if (!quoted && /[\r\n]/.test(char)) break
    else if (!quoted && counts.has(char)) counts.set(char, counts.get(char)! + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0][0] || ','
}

function importGrid(draft: BatchDraft, grid: Cell[][], source: 'csv' | 'sheets', header: boolean): BatchDraft {
  const width = Math.max(0, ...grid.map(row => row.length))
  if (!width || width > maxBatchColumns || grid.length - Number(header) > maxBatchRows) {
    throw new ApiError('Bảng cần từ 1 đến 80 cột và tối đa 100 dòng dữ liệu. / Use 1–80 columns and up to 100 data rows.')
  }
  const columns: Column[] = Array.from({ length: width }, (_, i) => ({
    id: crypto.randomUUID(), name: header ? cellText(grid[0]?.[i]).trim() : '',
  }))
  const keyName = draft.columns.find(column => column.id === draft.key)?.name
  const key = header && keyName ? matchingColumn(keyName, columns) : undefined
  const oldIndex = draft.columns.findIndex(column => column.id === draft.key)
  const newIndex = columns.findIndex(column => column.id === key)
  const previous = new Map<string, BatchRow | undefined>()
  if (oldIndex >= 0) for (const row of draft.rows) {
    const id = cellText(row.cells[oldIndex]).trim()
    if (id) previous.set(id, previous.has(id) ? undefined : row)
  }
  const dataRows = grid.slice(Number(header)).filter(row => row.some(cell => cellText(cell).trim() || typeof cell !== 'string' && cell.error))
  const counts = new Map<string, number>()
  if (newIndex >= 0) {
    for (const cells of dataRows) {
      const value = cellText(cells[newIndex]).trim()
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
    }
  }
  const rows = dataRows.map(cells => {
    const value = newIndex < 0 ? '' : cellText(cells[newIndex]).trim()
    const old = counts.get(value) === 1 ? previous.get(value) : undefined
    return { id: old?.id ?? crypto.randomUUID(), cells: columns.map((_, i) => cells[i] ?? ''), skip: old?.skip }
  })
  const bindings: BatchDraft['bindings'] = {}, aliases = { ...draft.aliases }
  const templateColumns = source === 'csv' && header ? batchCsvTemplateColumns(draft.fields, columns) : undefined
  for (const field of draft.fields.filter(field => field.source.kind === 'manual')) {
    const current = draft.bindings[field.id] ?? {}
    if (templateColumns) {
      bindings[field.id] = { ...current, column: templateColumns.get(field.code), constant: undefined }
      aliases[field.id] = field.code
      continue
    }
    const oldColumn = draft.columns.find(column => column.id === current.column)
    if (oldColumn?.name && matchingColumn(oldColumn.name, draft.columns)) aliases[field.id] = oldColumn.name
    const names = oldColumn && draft.source !== 'web' ? [aliases[field.id]] : [aliases[field.id], field.code, field.name]
    const ambiguous = oldColumn && draft.source !== 'web' &&
      (!oldColumn.name || !matchingColumn(oldColumn.name, draft.columns))
    const column = header && !ambiguous ?
      names.filter(Boolean).map(name => matchingColumn(name, columns)).find(Boolean) : undefined
    bindings[field.id] = { ...current, column }
  }
  return { ...draft, source, columns, rows, bindings, aliases, key: key || undefined }
}

export function BatchPanel({ file, lang, zone, tr, premium, upgrade, openLibrary, openWorkspace }: Props) {
  const [templates, setTemplates] = useState<LibraryDoc[]>([])
  const [hasDocs, setHasDocs] = useState(false)
  const [templatesLoaded, setTemplatesLoaded] = useState(false)
  const [list, setList] = useState<Summary[]>([])
  const [template, setTemplate] = useState(file)
  const [batch, setBatch] = useState<Batch>()
  const [draft, setDraft] = useState<BatchDraft>()
  const [step, setStep] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [selected, setSelected] = useState('')
  const [filter, setFilter] = useState('all')
  const [sheet, setSheet] = useState<Sheet>()
  const [sheetLink, setSheetLink] = useState('')
  const [sheetTab, setSheetTab] = useState(0)
  const [range, setRange] = useState('A1:E10')
  const [header, setHeader] = useState(true)
  const [sheetPreview, setSheetPreview] = useState<BatchDraft>()
  const [csv, setCsv] = useState<Csv>()
  const [pasted, setPasted] = useState('')
  const [activeJob, setActiveJob] = useState('')
  const [pane, setPane] = useState('data')
  const path = 'premium/batches'
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError(''); setNote('')
    try { await action() }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { setBusy(false) }
  }
  function install(value: Batch) {
    setBatch(value); setDraft(value.draft); setSelected(''); setFilter('all'); setCsv(undefined); setSheet(undefined)
    setSheetPreview(undefined); setActiveJob('')
    setStep(value.jobs ? 4 : value.review ? 3 : 1)
    if (value.draft.sheet) {
      setSheetLink(value.draft.sheet.id); setSheetTab(value.draft.sheet.tab)
      setRange(value.draft.sheet.range); setHeader(value.draft.sheet.header)
    } else { setSheetLink(''); setSheetTab(0); setRange('A1:E10'); setHeader(true) }
  }
  const initialize = useEffectEvent(async () => {
    await run(async () => {
      const [library, history] = await Promise.all([api<LibraryDoc[]>('documents', lang), api<Summary[]>(path, lang)])
      setHasDocs(library.length > 0)
      setTemplates(library.filter(item => item.configured)); setList(history); setTemplatesLoaded(true)
    })
  })
  useEffect(() => { void initialize() }, [])

  const pollBatch = useEffectEvent(async () => {
    if (batch) {
      try {
        const updated = await api<Batch>(path + '/' + batch.id, lang)
        setBatch(current => current?.id === updated.id ? updated : current)
      } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
    }
  })
  const running = batch?.jobs?.some(item => item.status.active && (!batch.paused || item.status.state !== 'queued')) ?? false
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => void pollBatch(), 2000)
    return () => window.clearInterval(timer)
  }, [batch?.id, running])

  function edit(value: BatchDraft) {
    setDraft(value)
  }
  function editBinding(id: string, update: Binding) {
    if (!draft) return
    edit({ ...draft, bindings: { ...draft.bindings, [id]: { ...draft.bindings[id], ...update } } })
  }
  function setCell(id: string, index: number, value: string) {
    if (!draft) return
    edit({ ...draft, rows: draft.rows.map(row => row.id === id ?
      { ...row, cells: row.cells.map((cell, i) => i === index ? value : cell) } : row) })
  }
  async function save(review: boolean) {
    if (!batch || !draft) return
    const result = await api<Batch>(path + '/' + batch.id + '/draft', lang, { revision: batch.revision, draft, review })
    setBatch(result); setDraft(result.draft)
    if (review) { setStep(3); setFilter('all') }
    else setNote(batch.draft.version !== result.draft.version ?
      tr('Mẫu đã đổi. Kiểm tra các cặp ghép rồi duyệt lại.', 'The template changed. Review the mappings.') :
      tr('Đã lưu nháp.', 'Draft saved.'))
  }
  async function configureSheet(value: string, picked = false): Promise<void> {
    try {
      const source = await api<Sheet>('premium/sheets', lang, { id: value, picked })
      setSheet(source); setSheetLink(source.id)
      if (!source.tabs.some(tab => tab.sheetId === sheetTab)) setSheetTab(source.tabs[0]?.sheetId ?? 0)
    } catch (failure) {
      if (failure instanceof ApiError && failure.reason === 'picker_required' && !picked) {
        const chosen = await picker('spreadsheet')
        if (!chosen) return
        const expected = value.match(/\/spreadsheets\/d\/([^/?#]+)/)?.[1] ?? value.trim()
        if (chosen !== expected) throw new Error(tr('Hãy chọn đúng tệp đã dán.', 'Select the same file you pasted.'))
        await configureSheet(chosen, true)
      } else throw failure
    }
  }
  async function picker(mode: 'spreadsheet' | 'folder') {
    return pick(await api('picker', lang, {}), mode, lang)
  }
  async function loadSheet() {
    if (!draft || !sheet) return
    const result = await api<Sheet>('premium/sheets', lang, { id: sheet.id, picked: true, tab: sheetTab, range })
    setSheetPreview({ ...importGrid(draft, result.cells ?? [], 'sheets', header),
      sheet: { id: sheet.id, tab: sheetTab, range, header } })
  }
  function applyCsv(candidate: Csv) {
    if (!draft) return
    const grid = parseCsv(candidate.text, candidate.delimiter)
    if (!candidate.upload && !candidate.start && draft.source === 'web' && candidate.header && candidate.delimiter === '\t') {
      const headings = grid[0] ?? []
      const targets = headings.map(name => matchingColumn(name, draft.columns) ?? draft.fields
        .filter(field => field.source.kind === 'manual' && columnLabel(field.code) === columnLabel(name))
        .find(field => draft.columns.some(column => column.id === field.id))?.id)
      if (targets.some(target => !target) || new Set(targets).size !== targets.length || grid.some(row => row.length !== headings.length)) {
        throw new Error(tr('Tiêu đề khi dán phải khớp với các cột LENEP và mỗi dòng phải có đủ số cột.',
          'Pasted headings must match LENEP columns and each row must have the same number of cells.'))
      }
      edit({ ...draft, rows: grid.slice(1).map(values => ({
        id: crypto.randomUUID(), cells: draft.columns.map(column => values[targets.indexOf(column.id)] ?? ''),
      })) })
      setCsv(undefined)
      return
    }
    if (!candidate.start) {
      if (new Set(grid.map(row => row.length)).size > 1) throw new Error(tr(
        'Các dòng CSV có số cột khác nhau. Hãy kiểm tra dấu phân cách hoặc sửa dòng lỗi.',
        'CSV rows have different column counts. Check the delimiter or correct the file.'))
      edit({ ...importGrid(draft, grid, 'csv', candidate.header), sheet: undefined })
      setCsv(undefined); return
    }
    const start = candidate.start
    const values = grid.slice(Number(candidate.header))
    if (start.row + values.length > maxBatchRows ||
      values.some(row => start.column + row.length > draft.columns.length)) throw new Error(tr(
      'Khối dán vượt khỏi bảng. Chọn ô đầu hoặc giảm kích thước khối.', 'The pasted cells exceed the table. Choose a start cell or reduce the selection.'))
    const rows = [...draft.rows]
    for (const [i, valuesInRow] of values.entries()) {
      const old = rows[start.row + i] ?? { id: crypto.randomUUID(), cells: draft.columns.map(() => '') }
      const cells = [...old.cells]
      valuesInRow.forEach((value, c) => { cells[start.column + c] = value })
      rows[start.row + i] = { ...old, cells }
    }
    edit({ ...draft, rows }); setCsv(undefined)
  }

  if (!batch || !draft) return <div className="batch-stack">
    {error && <div className="notice error" role="alert">{error}</div>}
    <section className="card batch-panel stack">
      <div className="batch-subcard-head">
        <div>
          <h2>{tr('Tạo lô xuất hàng loạt mới', 'Start a new batch')}</h2>
          <small className="muted">
            {tr('Chọn một mẫu đã đánh dấu để nhập dữ liệu từ bảng, CSV hoặc Google Sheets.',
              'Pick a saved template to import rows from a table, CSV, or Google Sheets.')}
          </small>
        </div>
        <button type="button" className="button subtle" onClick={openLibrary}>
          <FolderOpen size={16}/>{tr('Thư viện mẫu', 'Template library')}
        </button>
      </div>
      {templatesLoaded && !templates.length ? (
        <div className="notice stack">
          <p style={{ margin: 0 }}>
            {tr('Bạn cần đánh dấu và lưu một mẫu trước khi tạo lô.',
              'You need to mark fields and save a template before creating a batch.')}
          </p>
          <div className="auth-actions">
            <button type="button" className="button primary" onClick={hasDocs ? openLibrary : openWorkspace}>
              {hasDocs ? tr('Chọn tài liệu để đánh dấu', 'Choose a document to mark') : tr('Mở Google Docs', 'Open Google Docs')}
            </button>
            {!premium && <button type="button" className="button subtle" onClick={upgrade}>{tr('Xem gói Premium', 'View Premium plan')}</button>}
          </div>
        </div>
      ) : (
        <form className="batch-setup-form" onSubmit={event => {
          event.preventDefault()
          if (template) void run(async () => install(await api(path, lang, { file: template, zone })))
        }}>
          <label>{tr('Mẫu tài liệu', 'Document template')}
            <select value={template} onChange={event => setTemplate(event.target.value)} required>
              <option value="">{tr('Chọn mẫu đã cấu hình', 'Select a saved template')}</option>
              {templates.map(item => <option key={item.file_id} value={item.file_id}>{item.display_name || item.title}</option>)}
            </select>
          </label>
          {premium
            ? <button className="button primary" disabled={busy || !template}><Plus size={16}/>{tr('Tạo lô mới', 'Create batch')}</button>
            : <button type="button" className="button primary" onClick={upgrade}>{tr('Xem gói Premium', 'View Premium plan')}</button>}
        </form>
      )}
    </section>

    <section className="card batch-panel stack">
      <div className="batch-subcard-head">
        <h2>{tr('Lô tài liệu đã tạo', 'Recent batches')}</h2>
        {!!list.length && <span className="batch-badge">{list.length} {tr('lô', 'batches')}</span>}
      </div>
      {!list.length ? (
        <p className="muted">
          {templatesLoaded
            ? tr('Chưa có lô nào. Chọn một mẫu ở trên để tạo lô đầu tiên.', 'No batches yet. Choose a template above to start.')
            : tr('Đang tải danh sách lô…', 'Loading batches…')}
        </p>
      ) : (
        <ul className="batch-list">
          {list.map(item => (
            <li key={item.id}>
              <button type="button" className="batch-list-item" disabled={busy} onClick={() =>
                void run(async () => install(await api(path + '/' + item.id, lang)))}>
                <strong>{item.title}</strong>
                <div className="batch-list-meta">
                  <span>{new Date(item.updated_at).toLocaleString(lang)}</span>
                  <span className={'batch-badge ' + (item.started ? 'is-done' : '')}>
                    {item.started ? tr('Đã xuất', 'Started') : tr('Nháp', 'Draft')}
                  </span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  </div>

  const reviews = new Map(batch.review?.rows.map(item => [item.id, item]))
  const statuses = new Map(batch.jobs?.map(item => [item.id, item.status]))
  const ready = batch.review?.rows.filter(row => !!row.title && !row.error).length ?? 0
  const currentReview = draft === batch.draft ? batch.review : null
  const errors = batch.review?.rows.filter(row => !!row.error).length ?? 0
  const visible = draft.rows.filter(row => {
    const checked = reviews.get(row.id), job = statuses.get(row.id)
    if (filter === 'error') return !!checked?.error || !!job && ['conflict', 'verify_manual', 'void'].includes(job.state)
    if (filter === 'ready') return !!checked?.title && !checked.error
    if (filter === 'skipped') return !!row.skip || !!batch.jobs && !job && !checked?.error
    return true
  })
  const manual = draft.fields.filter(field => field.source.kind === 'manual')
  const automatic = draft.fields.filter(field => field.source.kind !== 'manual')
  const currentJob = activeJob ? statuses.get(activeJob) : undefined
  const doneJobs = batch.jobs?.filter(item => item.status.state === 'done' && item.status.target) ?? []
  const retried = new Set(batch.retried)
  const canRetry = batch.jobs && draft.rows.some(row => {
    if (retried.has(row.id)) return false
    const job = statuses.get(row.id)
    if (!job) return !row.skip
    return batch.paused && job.state === 'queued' || ['conflict', 'void'].includes(job.state) && !job.target &&
      ['cannot_copy', 'cannot_add_to_folder', 'source_conflict'].includes(job.outcome ?? '')
  })

  function table(editable: boolean) {
    if (!draft) return null
    return <div className="batch-scroll"><table className="batch-table">
      <thead><tr><th className="batch-row-num">#</th>{draft.columns.map((column, i) => <th key={column.id}>
        {letter(i)} · {column.name || tr('Cột', 'Column') + ' ' + (i + 1)}</th>)}
        {editable && <th>{tr('Thao tác', 'Actions')}</th>}</tr></thead>
      <tbody>{draft.rows.map((row, i) => <tr key={row.id} className={selected === row.id ? 'batch-selected' : ''}>
        <th className="batch-row-num">
          <button type="button" className="link-button batch-row-btn" aria-pressed={selected === row.id}
            aria-label={tr('Chọn dòng', 'Select row') + ' ' + (i + 1)} onClick={() => setSelected(row.id)}>{i + 1}</button>
        </th>
        {row.cells.map((cell, c) => <td key={draft.columns[c].id}>
          {editable && draft.source === 'web' && draft.fields.find(field => field.id === draft.columns[c].id)?.type === 'date' &&
            (!cellText(cell) || /^\d{4}-\d{2}-\d{2}$/.test(cellText(cell))) ? <input type="date"
              aria-label={tr('Dòng', 'Row') + ' ' + (i + 1) + ' · ' + draft.columns[c].name}
              value={cellText(cell)} onChange={event => setCell(row.id, c, event.target.value)}/>
            : editable ? <textarea rows={1} aria-label={tr('Dòng', 'Row') + ' ' + (i + 1) + ' · ' + draft.columns[c].name}
            autoCapitalize="none" autoCorrect="off" spellCheck={false}
            value={cellText(cell)} onChange={event => setCell(row.id, c, event.target.value)}
            onPaste={event => {
              const text = event.clipboardData.getData('text/plain')
              if (text.includes('\t')) {
                event.preventDefault()
                setCsv({ text, delimiter: '\t', header: false, start: { row: i, column: c } })
              }
            }}/> : cellText(cell)}
        </td>)}
        {editable && <td><div className="batch-row-actions">
          <button type="button" className="button subtle" title={tr('Nhân đôi dòng', 'Duplicate row')}
            aria-label={tr('Nhân đôi dòng', 'Duplicate row') + ' ' + (i + 1)}
            disabled={draft.rows.length >= maxBatchRows} onClick={() =>
              edit({ ...draft, rows: [...draft.rows.slice(0, i + 1), { ...row, id: crypto.randomUUID() }, ...draft.rows.slice(i + 1)] })}>
            <Copy size={14}/></button>
          <button type="button" className="button subtle" title={tr('Xóa dòng', 'Remove row')}
            aria-label={tr('Xóa dòng', 'Remove row') + ' ' + (i + 1)}
            onClick={() => edit({ ...draft, rows: draft.rows.filter(item => item.id !== row.id) })}>
            <Trash2 size={14}/></button>
        </div></td>}
      </tr>)}</tbody>
    </table></div>
  }

  const sourceKindLabel = draft.source === 'sheets'
    ? 'Google Sheets'
    : draft.source === 'csv'
      ? 'CSV'
      : tr('Bảng LENEP', 'LENEP table')

  return <section className="card batch-panel stack">
    <div className="batch-header">
      <div className="batch-header-title">
        <h2>{batch.title}</h2>
        <span className="batch-badge is-accent">{sourceKindLabel}</span>
        {batch.jobs && <span className={'batch-badge ' + (batch.paused ? 'is-warn' : 'is-done')}>
          {batch.paused ? tr('Tạm dừng', 'Paused') : tr('Đã tạo lệnh xuất', 'Started')}
        </span>}
      </div>
      <button type="button" className="button subtle" disabled={busy} onClick={() => void run(async () => {
        if (!batch.jobs && draft !== batch.draft) await save(false)
        setList(await api(path, lang)); setBatch(undefined); setDraft(undefined)
      })}><ArrowLeft size={16}/>{tr('Danh sách lô', 'All batches')}</button>
    </div>

    <nav className="batch-steps" aria-label={tr('Tiến trình xuất', 'Export steps')}>
      {[tr('Nguồn dữ liệu', 'Source data'), tr('Ghép cột', 'Map columns'), tr('Kiểm tra và duyệt', 'Review'), tr('Kết quả', 'Results')].map((label, i) =>
        <button type="button" key={label} className="batch-step-btn" aria-current={step === i + 1 ? 'step' : undefined} disabled={busy ||
          (batch.jobs ? i !== 3 : i === 3 || i === 2 && !batch.review)} onClick={() => { setStep(i + 1); setFilter('all') }}>
          <span className="batch-step-num">{i + 1}</span>
          <span>{label}</span>
        </button>)}
    </nav>

    {error && <div className="notice error" role="alert">{error}</div>}
    {note && <div className="notice success" role="status">{note}</div>}
    {!premium && !batch.jobs && (
      <div className="notice auth-actions" style={{ justifyContent: 'space-between' }}>
        <span>{tr('Gói Premium đã hết hạn. Gia hạn để chạy lô này.', 'Your Premium plan expired. Renew to run this batch.')}</span>
        <button type="button" className="button primary" onClick={upgrade}>{tr('Gia hạn gói Premium', 'Renew Premium')}</button>
      </div>
    )}

    <fieldset className="batch-content" disabled={busy || !premium && !batch.jobs}>
    {step === 1 && <>
      <div className="batch-subcard">
        <div className="batch-subcard-head">
          <h3>{tr('Chọn hoặc nhập nguồn dữ liệu', 'Choose data source')}</h3>
          <small className="muted">{tr('Tối đa 100 dòng và 80 cột mỗi lô.', 'Up to 100 rows and 80 columns per batch.')}</small>
        </div>
        <div className="batch-source-bar">
          <button type="button" className={'button subtle' + (draft.source === 'web' ? ' is-active' : '')} onClick={() => {
            const columns = manual.map(field => ({ id: field.id, name: field.name }))
            if (draft.source !== 'web') edit({ ...draft, source: 'web', sheet: undefined, key: undefined, columns,
              bindings: Object.fromEntries(columns.map(column => [column.id, { column: column.id }])),
              rows: [{ id: crypto.randomUUID(), cells: columns.map(() => '') }] })
            setSheet(undefined); setSheetPreview(undefined); setCsv(undefined)
          }}><Table2 size={16}/>{tr('Bảng trong LENEP', 'LENEP table')}</button>

          <button type="button" className={'button subtle' + (draft.source === 'sheets' ? ' is-active' : '')} onClick={() => void run(async () => {
            const chosen = await picker('spreadsheet')
            if (chosen) await configureSheet(chosen, true)
          })}><FileSpreadsheet size={16}/>{tr('Chọn Google Sheets', 'Pick Google Sheets')}</button>

          <label className={'button subtle batch-upload' + (draft.source === 'csv' ? ' is-active' : '')}>
            <Upload size={16}/>
            <span>{tr('Tải tệp CSV', 'Upload CSV')}</span>
            <input className="sr-only" type="file" accept=".csv,text/csv" onChange={event => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              void run(async () => {
                if (file.size > 350 * 1024) throw new Error(tr('Tệp CSV quá lớn (tối đa 350 KB).', 'The CSV file is too large (max 350 KB).'))
                const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
                setCsv({ text, header: true, upload: true, delimiter: csvDelimiter(text) })
              })
            }}/>
          </label>
          {!!manual.length && <button type="button" className="button subtle" onClick={() =>
            downloadBlob(new Blob([batchCsvTemplate(draft.fields)], { type: 'text/csv;charset=utf-8' }), 'lenep-batch-template.csv')}>
            <FileDown size={16}/>{tr('Tải CSV mẫu', 'Download CSV template')}
          </button>}
        </div>
        {!!manual.length && <small className="muted">
          {tr('Điền mỗi tài liệu vào một dòng CSV và giữ nguyên mã ở dòng tiêu đề.',
            'Use one CSV row per document and keep the field codes in the header.')}
        </small>}

        <div className="batch-sheet-link">
          <input aria-label={tr('Liên kết Google Sheets', 'Google Sheets link')}
            placeholder={tr('Hoặc dán đường dẫn Google Sheets vào đây…', 'Or paste a Google Sheets URL here…')}
            value={sheetLink} onChange={event => setSheetLink(event.target.value)}/>
          <button type="button" className="button subtle" disabled={!sheetLink.trim()} onClick={() => void run(() => configureSheet(sheetLink))}>
            {tr('Đọc từ link', 'Open link')}</button>
          {draft.sheet && <button type="button" className="button subtle" onClick={() => void run(async () => {
            const saved = draft.sheet!
            const preview = await api<Sheet>('premium/sheets', lang, { id: saved.id, picked: true, tab: saved.tab, range: saved.range })
            setSheetPreview({ ...importGrid(draft, preview.cells ?? [], 'sheets', saved.header), sheet: saved })
          })}><RefreshCw size={15}/>{tr('Làm mới từ Sheets', 'Refresh from Sheets')}</button>}
        </div>

        {sheet && <div className="form-grid">
          <label>{sheet.title}<select value={sheetTab} onChange={event => setSheetTab(Number(event.target.value))}>
            {sheet.tabs.map(tab => <option key={tab.sheetId} value={tab.sheetId}>{tab.title}</option>)}
          </select></label>
          <label>{tr('Vùng dữ liệu', 'Cell range')}<input value={range} onChange={event => setRange(event.target.value)} placeholder="A1:E30"/></label>
          <label className="match-choice"><input type="checkbox" checked={header} onChange={event => setHeader(event.target.checked)}/>
            <span>{tr('Dòng đầu của vùng là tiêu đề', 'First selected row contains headings')}</span></label>
          <div><button type="button" className="button primary" onClick={() => void run(loadSheet)}>{tr('Đọc vùng đã chọn', 'Read selected range')}</button></div>
        </div>}
      </div>

      {sheetPreview && <div className="notice stack">
        <strong>{tr('Xem dữ liệu từ Sheets', 'Review imported Sheet')}</strong>
        <p style={{ margin: 0 }}>{sheetPreview.rows.length} {tr('dòng', 'rows')} · {sheetPreview.columns.map(column => column.name).join(' · ')}</p>
        {draft.sheet && <p style={{ margin: 0 }}>{tr('Cột mới', 'New columns')} · {
          sheetPreview.columns.filter(column => column.name && !matchingColumn(column.name, draft.columns))
            .map(column => column.name).join(', ') || '—'}<br/>
          {tr('Cột cần đối chiếu lại', 'Columns to remap')} · {
          draft.columns.filter(column => column.name && !matchingColumn(column.name, sheetPreview.columns))
            .map(column => column.name).join(', ') || '—'}</p>}
        {draft.sheet && draft.key && sheetPreview.key && <p style={{ margin: 0 }}>{tr('Dòng mới', 'New rows')} · {
          sheetPreview.rows.filter(row => !draft.rows.some(old => old.id === row.id)).length} ·
          {' '}{tr('Dòng không còn trong vùng', 'Rows no longer in range')} · {
          draft.rows.filter(row => !sheetPreview.rows.some(next => next.id === row.id)).length}</p>}
        <div className="batch-scroll"><table className="batch-table"><tbody>{sheetPreview.rows.map(row => {
          const old = draft.rows.find(item => item.id === row.id)
          return <tr key={row.id}>{row.cells.map((cell, i) => {
            const oldIndex = draft.columns.findIndex(column => columnLabel(column.name) === columnLabel(sheetPreview.columns[i].name))
            const changed = old && oldIndex >= 0 && cellText(old.cells[oldIndex]) !== cellText(cell)
            return <td key={i}>{changed ? <><del>{cellText(old.cells[oldIndex])}</del> → </> : null}{cellText(cell)}</td>
          })}</tr>
        })}</tbody></table></div>
        <div className="auth-actions">
          <button type="button" className="button primary" onClick={() => { edit(sheetPreview); setSheetPreview(undefined) }}>{tr('Áp dụng vào nháp', 'Apply to draft')}</button>
          <button type="button" className="button subtle" onClick={() => setSheetPreview(undefined)}>{tr('Hủy', 'Cancel')}</button>
        </div>
      </div>}

      {csv && <div className="notice stack">
        <strong>{csv.start ? tr('Xem khối dán', 'Review pasted cells') : tr('Xem dữ liệu CSV', 'Review CSV data')}</strong>
        <pre className="batch-raw">{csv.text.slice(0, 900)}</pre>
        <div className="auth-actions">
          <label>{tr('Dấu phân cách', 'Delimiter')}<select value={csv.delimiter} onChange={event => setCsv({ ...csv, delimiter: event.target.value })}>
            <option value=",">{tr('Dấu phẩy', 'Comma')}</option><option value=";">{tr('Chấm phẩy', 'Semicolon')}</option><option value={'\t'}>Tab</option>
          </select></label>
          <label className="match-choice"><input type="checkbox" checked={csv.header} onChange={event => setCsv({ ...csv, header: event.target.checked })}/>
            <span>{tr('Dòng đầu là tiêu đề', 'First row contains headings')}</span></label>
          <button type="button" className="button primary" onClick={() => void run(async () => { applyCsv(csv) })}>{tr('Áp dụng vào nháp', 'Apply to draft')}</button>
          <button type="button" className="button subtle" onClick={() => setCsv(undefined)}>{tr('Hủy', 'Cancel')}</button>
        </div>
      </div>}

      <div className="batch-subcard">
        <div className="batch-subcard-head">
          <h3>{tr('Bảng dữ liệu', 'Data table')} · {draft.rows.length} {tr('dòng', 'rows')} · {draft.columns.length} {tr('cột', 'columns')}</h3>
          <div className="auth-actions">
            <button type="button" className="button subtle" disabled={draft.rows.length >= maxBatchRows} onClick={() =>
              edit({ ...draft, rows: [...draft.rows, { id: crypto.randomUUID(), cells: draft.columns.map(() => '') }] })}>
              <Plus size={15}/>{tr('Thêm dòng', 'Add row')}</button>
            <button type="button" className="button subtle" disabled={draft.columns.length >= maxBatchColumns} onClick={() =>
              edit({ ...draft, columns: [...draft.columns, { id: crypto.randomUUID(), name: tr('Mã dòng', 'Row key') }],
                rows: draft.rows.map(row => ({ ...row, cells: [...row.cells, ''] })) })}>
              <Plus size={15}/>{tr('Thêm cột mã dòng', 'Add key column')}</button>
          </div>
        </div>
        {table(true)}
        <details className="disclosure">
          <summary>{tr('Dán nhanh bảng từ Excel / Google Sheets (có dòng tiêu đề)', 'Quick-paste table from Excel / Sheets (with headers)')}</summary>
          <div className="disclosure-body">
            <textarea rows={4} aria-label={tr('Dán bảng có tiêu đề', 'Paste a table with headings')}
              placeholder={tr('Dán nội dung copy từ Excel hoặc CSV vào đây…', 'Paste copied cells from Excel or CSV here…')}
              value={pasted} onChange={event => setPasted(event.target.value)} onPaste={event => {
                event.preventDefault()
                const text = event.clipboardData.getData('text/plain')
                if (text) { setPasted(''); setCsv({ text, delimiter: csvDelimiter(text), header: true }) }
              }}/>
            <div>
              <button type="button" className="button subtle" disabled={!pasted.trim()} onClick={() => {
                setCsv({ text: pasted, delimiter: csvDelimiter(pasted), header: true }); setPasted('')
              }}>{tr('Xem bảng đã dán', 'Preview pasted data')}</button>
            </div>
          </div>
        </details>
      </div>

      <div className="batch-footer">
        <div className="batch-footer-group">
          <button type="button" className="button subtle" onClick={() => void run(() => save(false))}>
            <Save size={16}/>{tr('Lưu nháp lô', 'Save batch draft')}</button>
        </div>
        <div className="batch-footer-group">
          <button type="button" className="button primary" onClick={() => { setStep(2); setPane('mapping') }}>
            {tr('Tiếp tục ghép cột', 'Continue to mapping')}<ArrowRight size={16}/></button>
        </div>
      </div>
    </>}

    {step === 2 && <>
      <div className="batch-mobile-panes">
        <button type="button" className="button subtle" aria-pressed={pane === 'data'} onClick={() => setPane('data')}>{tr('Dữ liệu', 'Data')}</button>
        <button type="button" className="button subtle" aria-pressed={pane === 'mapping'} onClick={() => setPane('mapping')}>{tr('Ghép cột', 'Mapping')}</button>
      </div>
      <div className="batch-columns" data-pane={pane}>
        <div className="batch-data batch-subcard">
          <div className="batch-subcard-head">
            <h3>{tr('Bảng dữ liệu nguồn', 'Source rows')}</h3>
            <small className="muted">{tr('Bấm vào số dòng để xem giá trị mẫu bên phải', 'Click a row number to preview sample values')}</small>
          </div>
          {table(false)}
        </div>
        <div className="batch-mapping">
          {manual.map(field => {
            const binding = draft.bindings[field.id] ?? {}
            const chosen = draft.rows.find(row => row.id === selected) ?? draft.rows[0]
            const columnIndex = draft.columns.findIndex(column => column.id === binding.column)
            return <section key={field.id} className="batch-binding">
              <div className="batch-binding-head">
                <strong>{field.name}{field.required ? ' *' : ''}</strong>
                <code>{'{' + field.code + '}'}</code>
              </div>
              <label>{tr('Lấy giá trị từ cột', 'Source column')}
                <select value={binding.column ?? (binding.constant !== undefined ? 'constant' : '')} onChange={event => {
                  const column = event.target.value
                  if (column === 'constant') editBinding(field.id, { column: undefined, constant: '' })
                  else {
                    edit({ ...draft, bindings: { ...draft.bindings, [field.id]: {
                      ...binding, column: column || undefined, constant: undefined,
                    } }, aliases: { ...draft.aliases, [field.id]: draft.columns.find(item => item.id === column)?.name ?? '' } })
                  }
                }}>
                  <option value="">{tr('Chưa ghép', 'Unmapped')}</option>
                  <option value="constant">{tr('Giá trị cố định chung cho mọi dòng', 'Constant value for all rows')}</option>
                  {draft.columns.map((column, index) => <option key={column.id} value={column.id}>
                    {letter(index)} · {column.name || tr('Không có tiêu đề', 'Untitled')}</option>)}
                </select>
              </label>
              {binding.constant !== undefined && !binding.column && <input aria-label={field.name + ' · ' + tr('Giá trị chung', 'Constant value')}
                autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder={tr('Nhập giá trị chung…', 'Enter shared value…')}
                value={binding.constant} onChange={event => editBinding(field.id, { constant: event.target.value })}/>}
              {columnIndex >= 0 && <div className="batch-sample">{tr('Giá trị mẫu:', 'Sample:')} {cellText(chosen?.cells[columnIndex]) || '—'}</div>}
              {(field.type === 'date' || field.type === 'int' || field.type === 'float' || !field.required) && (
                <div className="batch-binding-options">
                  {field.type === 'date' && <label>{tr('Định dạng ngày nhập', 'Input date order')}<select value={binding.date ?? 'iso'}
                    onChange={event => editBinding(field.id, { date: event.target.value as Binding['date'] })}>
                    <option value="iso">YYYY-MM-DD</option><option value="dmy">DD/MM/YYYY</option><option value="mdy">MM/DD/YYYY</option>
                  </select></label>}
                  {(field.type === 'int' || field.type === 'float') && <label>{tr('Định dạng số nhập', 'Input number format')}
                    <select value={binding.locale ?? ''} onChange={event =>
                      editBinding(field.id, { locale: (event.target.value || undefined) as Binding['locale'] })}>
                      <option value="">{tr('Dạng chuẩn', 'Canonical')}</option><option value="vi">VI · 1.250,50</option><option value="en">EN · 1,250.50</option>
                    </select></label>}
                  {!field.required && <label>{tr('Khi ô trống', 'When cell is empty')}<select value={binding.blank ? 'blank' : 'keep'}
                    onChange={event => editBinding(field.id, { blank: event.target.value === 'blank' })}>
                    <option value="keep">{tr('Giữ nguyên mẫu', 'Keep existing text')}</option>
                    <option value="blank">{tr('Xuất trống', 'Export blank')}</option>
                  </select></label>}
                </div>
              )}
            </section>
          })}
          {!!automatic.length && <div className="batch-subcard">
            <strong>{tr('Trường tự động (tính theo từng dòng)', 'Automatic fields')}</strong>
            <ul style={{ margin: 0, paddingInlineStart: '1.2rem' }}>{automatic.map(field => <li key={field.id}>{field.name} · {sourceLabel(field, tr)}</li>)}</ul>
          </div>}
        </div>
      </div>

      <div className="batch-subcard">
        <h3>{tr('Tùy chọn tên tệp và thư mục lưu trên Drive', 'Output naming & Drive folder')}</h3>
        <div className="form-grid">
          <label>{tr('Mẫu tên bản sao', 'Copy title pattern')}
            <input value={draft.title} placeholder={batch.title + ' · {row}'} maxLength={200}
              onChange={event => edit({ ...draft, title: event.target.value })}/>
          </label>
          <label>{tr('Cột mã dòng (tùy chọn)', 'Row key column (optional)')}
            <select value={draft.key ?? ''} onChange={event => edit({ ...draft, key: event.target.value || undefined })}>
              <option value="">{tr('Không chọn', 'None')}</option>
              {draft.columns.map((column, index) => <option key={column.id} value={column.id}>{letter(index)} · {column.name}</option>)}
            </select>
          </label>
        </div>
        <small className="muted">{tr('Chèn mã trường trong ngoặc nhọn để đặt tên tệp, ví dụ ', 'Use field codes in braces for file names, e.g. ')}
          <code>{'{' + (draft.fields[0]?.code ?? 'row') + '}'}</code> · <code>{'{row}'}</code></small>
        <div className="batch-folder-row">
          <label>{tr('Thư mục đích trên Drive', 'Destination Drive folder')}
            <input value={draft.folder} placeholder={tr('Drive của tôi (mặc định)', 'My Drive (default)')}
              onChange={event => edit({ ...draft, folder: event.target.value.trim() })}/>
          </label>
          <button type="button" className="button subtle" onClick={() => void run(async () => {
            const folder = await picker('folder')
            if (folder) edit({ ...draft, folder })
          })}><FolderOpen size={16}/>{tr('Chọn thư mục', 'Choose folder')}</button>
        </div>
      </div>

      <div className="batch-footer">
        <div className="batch-footer-group">
          <button type="button" className="button subtle" onClick={() => setStep(1)}>
            <ArrowLeft size={16}/>{tr('Quay lại dữ liệu', 'Back to data')}</button>
          <button type="button" className="button subtle" onClick={() => void run(() => save(false))}>
            <Save size={16}/>{tr('Lưu nháp lô', 'Save batch draft')}</button>
        </div>
        <div className="batch-footer-group">
          <button type="button" className="button primary" onClick={() => void run(() => save(true))}>
            <Check size={16}/>{tr('Kiểm tra và xem trước', 'Validate and preview')}</button>
        </div>
      </div>
    </>}

    {(step === 3 || step === 4) && <>
      <div className="batch-subcard">
        <div className="batch-review-bar">
          <div className="auth-actions">
            <select aria-label={tr('Lọc dòng', 'Filter rows')} value={filter} onChange={event => setFilter(event.target.value)}>
              <option value="all">{tr('Tất cả dòng', 'All rows')}</option><option value="error">{tr('Có lỗi', 'Needs attention')}</option>
              <option value="ready">{tr('Hợp lệ', 'Valid')}</option><option value="skipped">{tr('Không xuất', 'Excluded')}</option>
            </select>
            <span className="batch-badge is-done">{ready} {tr('hợp lệ', 'valid')}</span>
            {errors > 0 && <span className="batch-badge is-warn">{errors} {tr('lỗi dữ liệu', 'errors')}</span>}
            {batch.review?.today && <span className="muted" style={{ fontSize: '.85rem' }}>{tr('Ngày chốt:', 'Date:')} {batch.review.today}</span>}
          </div>
          {batch.jobs && doneJobs.length > 0 && (
            <div className="auth-actions">
              {doneJobs.length === 1 ? (
                <button type="button" className="button subtle" onClick={() => void run(() =>
                  download('save/' + doneJobs[0].status.id + '/pdf', lang, (doneJobs[0].status.title || batch.title || 'document') + '.pdf'))}>
                  <FileDown size={16}/>{tr('Tải PDF', 'Download PDF')}
                </button>
              ) : (
                <button type="button" className="button primary" onClick={() => void run(() =>
                  download('premium/batches/' + batch.id + '/pdf-zip', lang, (batch.title || 'lenep-batch') + '.zip'))}>
                  <FileDown size={16}/>{tr(`Tải ${doneJobs.length} PDF (.zip)`, `Download ${doneJobs.length} PDFs (.zip)`)}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="batch-scroll"><table className="batch-table">
          <thead><tr><th className="batch-row-num">#</th><th>{tr('Tên bản sao / Mã dòng', 'Title or row key')}</th><th>{tr('Trạng thái & Kết quả', 'Status & Actions')}</th></tr></thead>
          <tbody>{visible.map(row => {
            const result = reviews.get(row.id), job = statuses.get(row.id)
            const field = draft.fields.find(field => field.id === result?.fieldId)
            const outcome = job && outcomeText(job, tr)
            return <tr key={row.id} className={selected === row.id ? 'batch-selected' : ''}>
              <th className="batch-row-num">{draft.rows.indexOf(row) + 1}</th>
              <td>
                <button type="button" className="link-button" onClick={() => { setSelected(row.id); setActiveJob(row.id) }}>
                  {result?.title || result?.key || cellText(row.cells[0]) || '—'}
                </button>
                {job?.numbers.length ? <small className="muted" style={{ display: 'block' }}>{job.numbers.map(item => item.number).join(', ')}</small> : null}
              </td>
              <td>{job ? <div className="auth-actions">
                <span className={'batch-badge ' + (job.state === 'done' ? 'is-done' : batch.paused && job.state === 'queued' || ['conflict', 'verify_manual'].includes(job.state) ? 'is-warn' : '')}>
                  {batch.paused && job.state === 'queued' ? tr('Tạm dừng', 'Paused') : statusText(job, tr)}
                </span>
                {outcome && <small className="muted">{outcome}</small>}
                {!job.active && job.target && <>
                  <a href={docsUrl(job.target)} target="_blank" rel="noreferrer">
                    {job.state === 'done' ? tr('Mở Docs', 'Open Docs') : tr('Mở tệp để kiểm tra', 'Review file')}</a>
                  {job.state === 'done' && <button type="button" className="link-button" onClick={() =>
                    void run(() => download('save/' + job.id + '/pdf', lang, (result?.title || job.title || 'document') + '.pdf'))}>
                    <FileDown size={14}/>{tr('Tải PDF', 'PDF')}</button>}
                </>}
              </div> : result?.error ?
                <span className="field-error" role="status">{field ? field.name + ' · ' : ''}{lang === 'en' ? result.errorEn || result.error : result.error}</span> :
                <span className={'batch-badge ' + (row.skip ? '' : 'is-done')}>{row.skip ? tr('Không xuất', 'Excluded') : tr('Hợp lệ', 'Valid')}</span>}
                {retried.has(row.id) && <small className="muted"> · {tr('Đã chuyển sang nháp mới', 'Moved to a new draft')}</small>}
                {!batch.jobs && <label className="match-choice" style={{ marginTop: 6 }}><input type="checkbox" checked={!row.skip} onChange={event => {
                  edit({ ...draft, rows: draft.rows.map(item => item.id === row.id ? { ...item, skip: !event.target.checked } : item) })
                }}/><span>{tr('Chọn xuất', 'Include')}</span></label>}
              </td>
            </tr>
          })}</tbody>
        </table></div>
      </div>

      {selected && reviews.get(selected)?.positions?.length ? <div className="batch-subcard">
        <h3>{tr('Chi tiết thay thế dòng', 'Preview for row')} #{draft.rows.findIndex(r => r.id === selected) + 1}</h3>
        <div className="batch-scroll"><table className="batch-table">
          <thead><tr><th>{tr('Trường', 'Field')}</th><th>{tr('Trước', 'Before')}</th><th>{tr('Sau', 'After')}</th></tr></thead>
          <tbody>{reviews.get(selected)!.positions!.map((position, i) => <tr key={i}>
            <th>{position.name}</th><td>{position.before}</td><td>{position.after}
              {position.mixedStyle && <small className="muted"> · {tr('Dùng kiểu chữ ký tự đầu', 'Uses first character style')}</small>}</td>
          </tr>)}</tbody>
        </table></div>
      </div> : null}

      {currentJob && <JobPanel job={currentJob} tr={tr} showTarget={!currentJob.active} close={() => setActiveJob('')}
        pdf={currentJob.state === 'done' && currentJob.target ? () => void run(() =>
          download('save/' + currentJob.id + '/pdf', lang, (currentJob.title || 'document') + '.pdf')) : undefined}
        closeLabel={tr('Đóng chi tiết lần lưu', 'Close save details')} resolve={(action, target) => void run(async () => {
        await api('save/' + currentJob.id + '/resolve', lang, { action, target })
        setBatch(await api(path + '/' + batch.id, lang))
      })}/>}

      {batch.jobs && (batch.paused || (premium && canRetry)) && <div className="batch-subcard">
        {batch.paused && <p role="status" style={{ margin: 0 }}>{tr('Lô tạm dừng các dòng chưa xử lý. Kiểm tra quyền và nguồn trước khi tiếp tục.',
          'The batch paused pending rows. Check permissions and the source before resuming.')}</p>}
        <div className="auth-actions">
          {batch.paused && <button type="button" className="button primary" onClick={() => void run(async () => {
            setBatch(await api(path + '/' + batch.id + '/resume', lang, {}))
          })}>{tr('Tiếp tục lô', 'Resume batch')}</button>}
          {premium && canRetry && <button type="button" className="button subtle" onClick={() => {
            if (batch.paused && !window.confirm(tr(
              'Chuyển dòng chưa xử lý sang nháp mới và đánh dấu bỏ số đã giữ cho các dòng đó?',
              'Move unprocessed rows to a new draft and void the numbers reserved for them?'))) return
            void run(async () => install(await api(path + '/' + batch.id + '/retry', lang, {})))
          }}>{tr('Đưa dòng chưa xử lý vào nháp mới', 'Move unprocessed rows to a new draft')}</button>}
        </div>
      </div>}

      {!batch.jobs && (
        <div className="batch-footer">
          <div className="batch-footer-group">
            <button type="button" className="button subtle" onClick={() => setStep(2)}>
              <ArrowLeft size={16}/>{tr('Quay lại ghép cột', 'Back to mapping')}</button>
            <button type="button" className="button subtle" onClick={() => void run(() => save(false))}>
              <Save size={16}/>{tr('Lưu nháp lô', 'Save batch draft')}</button>
            {batch.review && <button type="button" className="button subtle" onClick={() => void run(() => save(true))}>
              <RefreshCw size={15}/>{tr('Làm mới xem trước', 'Refresh preview')}</button>}
          </div>
          <div className="batch-footer-group">
            <span className="muted" style={{ fontSize: '.86rem' }}>
              {tr('Đích:', 'To:')} <strong>{batch.review?.folderName || draft.folder || tr('Drive của tôi', 'My Drive')}</strong>
            </span>
            <button type="button" className="button primary" disabled={!!currentReview && ready === 0} onClick={() => void run(async () => {
              if (!currentReview) { await save(true); return }
              install(await api(path + '/' + batch.id + '/start', lang, { review: currentReview.id }))
            })}>
              {currentReview ? tr(`Tạo ${ready} tài liệu`, `Create ${ready} documents`) : tr('Kiểm tra lại các dòng đã chọn', 'Review selected rows again')}
              <ArrowRight size={16}/>
            </button>
          </div>
        </div>
      )}
    </>}
    </fieldset>
  </section>
}
