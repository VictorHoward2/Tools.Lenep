import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight, Check, ChevronRight, CircleHelp, Cloud, Copy, FileText, FolderOpen, Grid2X2,
  Highlighter, Layers, Link2, LoaderCircle, Plus, RotateCcw, Save, Sparkles, Trash2,
} from 'lucide-react'
import type { Block, Occurrence, PreviewRow, Range, Selection } from '../core/docs.ts'
import { pick } from './picker.ts'
import './style.css'

type Field = Occurrence & { range: Range }
type Tab = { id: string; title: string; path: string; blocks: Block[] }
type Doc = { id: string; title: string; revisionId: string; editable: boolean; tabs: Tab[]; fields: Field[]; anchorError: string }
type Session = { account: string; testMode: boolean; configured: boolean }
type Preview = { id: string; rows: PreviewRow[]; operationKey: string }
type Region = Selection & { id: string }
type ApiError = Error & { target?: string }
const urlFor = (id: string) => 'https://docs.google.com/document/d/' + id + '/edit'

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch('/api/' + path, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(data.error || 'Chưa thể hoàn tất yêu cầu.'), { target: data.target })
  return data as T
}

function point(node: Node, offset: number) {
  const block = (node.nodeType === Node.TEXT_NODE ? node.parentElement : node as Element)
    ?.closest<HTMLElement>('[data-block]')
  if (!block) return null
  const range = document.createRange()
  range.selectNodeContents(block)
  range.setEnd(node, offset)
  return { index: Number(block.dataset.docStart) + range.toString().length, block }
}

function renderBlock(block: Block, regions: Region[], active: string, choose: (id: string) => void) {
  return block.runs.map(run => {
    const relevant = regions.filter(item => item.range.startIndex < run.end && item.range.endIndex > run.start)
    const points = Array.from(new Set([run.start, run.end, ...relevant.flatMap(({ range }) => [
      Math.max(run.start, range.startIndex), Math.min(run.end, range.endIndex),
    ])])).sort((a, b) => a - b)
    return points.slice(0, -1).map((start, i) => {
      const region = relevant.find(item => item.range.startIndex <= start && item.range.endIndex > start)
      const end = points[i + 1]
      return <span key={start} data-start={start}
        className={region ? 'marked ' + (region.id === active ? 'marked-active' : '') : undefined}
        style={{ fontWeight: run.style.bold ? 700 : undefined, fontStyle: run.style.italic ? 'italic' : undefined,
          textDecoration: run.style.underline ? 'underline' : undefined }}
        onClick={() => region && choose(region.id)}>{run.text.slice(start - run.start, end - run.start)}</span>
    })
  })
}

function App() {
  const [session, setSession] = useState<Session>()
  const [doc, setDoc] = useState<Doc>()
  const [url, setUrl] = useState('')
  const [tabId, setTab] = useState('')
  const [draft, setDraft] = useState<Region[]>([])
  const [editing, setEditing] = useState(true)
  const [selection, setSelection] = useState<{ range: Range; text: string }>()
  const [field, setField] = useState('')
  const [active, setActive] = useState('')
  const [values, setValues] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<Preview>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [retained, setRetained] = useState('')
  const [mode, setMode] = useState<'copy' | 'existing'>('copy')
  const [title, setTitle] = useState('')
  const [folder, setFolder] = useState('')
  const [result, setResult] = useState('')
  const [showHelp, setShowHelp] = useState(false)

  useEffect(() => {
    api<Session>('session').then(setSession).catch((problem: Error) => setError(problem.message))
    if (new URLSearchParams(location.search).get('oauth') === 'failed') setError('Chưa kết nối được Google. Hãy thử lại.')
  }, [])

  const tab = doc?.tabs.find(item => item.id === tabId)
  const regions = editing ? draft : doc?.fields ?? []
  const names = [...new Set((doc?.fields ?? []).map(item => item.field))]
  const stage = preview ? 'preview' : doc ? (editing ? 'mark' : 'fill') : 'choose'

  async function task(label: string, run: () => Promise<void>) {
    setBusy(label); setError(''); setRetained('')
    try { await run() } catch (problem) {
      setError((problem as Error).message)
      setRetained((problem as ApiError).target || '')
    } finally { setBusy('') }
  }

  function show(item: Doc) {
    setDoc(item); setTab(item.tabs[0]?.id ?? ''); setDraft([]); setValues({})
    setEditing(!item.fields.length || !!item.anchorError); setSelection(undefined)
    setPreview(undefined); setResult(''); setMode('copy'); setTitle(item.title + ' · Bản sao')
  }

  async function open(value: string) {
    const item = await api<Doc>('open', { url: value.trim() })
    setUrl(urlFor(item.id)); show(item)
  }

  function capture() {
    const chosen = window.getSelection()
    if (!editing || !doc?.editable || !tab || !chosen || chosen.isCollapsed || !chosen.rangeCount) return
    const raw = chosen.getRangeAt(0)
    const start = point(raw.startContainer, raw.startOffset)
    const end = point(raw.endContainer, raw.endOffset)
    if (!start?.block || start.block !== end?.block || start.block.dataset.selectable !== 'true') {
      setSelection(undefined); setError('Hãy chọn chữ trong một đoạn, mục danh sách hoặc ô bảng đơn giản.'); return
    }
    const selected = chosen.toString().replace(/\n$/, '')
    if (!selected) return
    const range = { tabId: tab.id, startIndex: start.index, endIndex: end.index - (chosen.toString().endsWith('\n') ? 1 : 0) }
    if (draft.some(item => item.range.tabId === tab.id &&
      item.range.startIndex < range.endIndex && item.range.endIndex > range.startIndex)) {
      setSelection(undefined); setError('Vùng chọn chồng lên một trường đã đánh dấu.'); return
    }
    setError(''); setSelection({ range, text: selected })
  }

  function addRegion(event: FormEvent) {
    event.preventDefault()
    if (!selection || !field.trim()) return
    if (draft.some(item => item.range.tabId !== selection.range.tabId)) {
      setError('Mỗi cấu hình mốc 2 chỉ đánh dấu trong một tab.'); return
    }
    const id = crypto.randomUUID()
    setDraft([...draft, { id, range: selection.range, field: field.trim() }])
    setActive(id); setSelection(undefined); setField('')
    window.getSelection()?.removeAllRanges()
  }

  function focusRegion(region: Region) {
    setTab(region.range.tabId); setActive(region.id)
    requestAnimationFrame(() => {
      const spans = document.querySelectorAll<HTMLElement>('[data-start="' + region.range.startIndex + '"]')
      spans[0]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  }

  function logInTest() {
    void task('Đang kết nối Google', async () => {
      const result = await api<{account: string}>('connect/test', {})
      setSession(state => state && ({ ...state, account: result.account }))
    })
  }

  return <div className="app">
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><Layers size={22}/></div><div>lenep<span>.</span><small>KHÔNG GIAN MẪU</small></div></div>
      <div className="rail">
        <div className="nav-label">LÀM VIỆC</div>
        <button className="nav active" onClick={() => document.getElementById('workspace')?.scrollIntoView()}><Grid2X2 size={18}/> Mẫu tài liệu</button>
        <button className="nav" onClick={() => { setDoc(undefined); setPreview(undefined); document.getElementById('doc-link')?.focus() }}><Plus size={19}/> Mở tài liệu</button>
      </div>
      <div className="rail foot">
        <button className="nav" onClick={() => setShowHelp(!showHelp)}><CircleHelp size={18}/> Hướng dẫn</button>
        <div className="connection"><span className={session?.account ? 'dot online' : 'dot'}/><div><strong>Google Drive</strong><small>{session?.account || 'Chưa kết nối'}</small></div></div>
        {session?.account && <button className="disconnect" onClick={() => void task('Đang ngắt kết nối', async () => {
          await api('disconnect', {}); setSession({ ...session, account: '' }); setDoc(undefined); setPreview(undefined); setResult('')
        })}>Ngắt kết nối</button>}
      </div>
    </aside>
    <main id="workspace">
      <header className="top"><span>Không gian làm việc <ChevronRight size={14}/> <strong>Mẫu tài liệu</strong></span><span className="local"><Cloud size={15}/> Mốc kiểm chứng</span></header>
      <section className="content">
        <div className="masthead">
          <div><h1>Mẫu tài liệu</h1><p>Đánh dấu các phần cần thay đổi trong Google Docs và lưu thành bản mới.</p></div>
          <a className="button subtle" href="/api/connect/google" aria-disabled={!session?.configured}
            onClick={event => { if (!session?.configured) { event.preventDefault(); setError('Hãy cấu hình OAuth theo hướng dẫn trong README.md.') } }}>
            <Link2 size={16}/>{session?.account ? 'Đổi tài khoản Google' : 'Kết nối Google'}
          </a>
        </div>
        <ol className="steps">
          {([['choose','Chọn tài liệu'], ['mark','Đánh dấu'], ['fill','Nhập dữ liệu'], ['preview','Xem trước và lưu']] as const)
            .map(([key, label], i, steps) => <li key={key} className={key === stage ? 'current' : i < steps.findIndex(([step]) => step === stage) ? 'complete' : ''}>
              <span>{i < steps.findIndex(([step]) => step === stage) ? <Check size={13}/> : i + 1}</span>{label}
            </li>)}
        </ol>
        <div className="document-bar">
          <form onSubmit={event => { event.preventDefault(); void task('Đang mở tài liệu', () => open(url)) }}>
            <FileText size={20}/><label className="sr-only" htmlFor="doc-link">Liên kết Google Docs</label>
            <input id="doc-link" value={url} onChange={event => setUrl(event.target.value)} placeholder="Dán liên kết Google Docs" required/>
            <button className="button primary" disabled={!!busy}>Mở tài liệu</button>
          </form>
          <button type="button" className="button subtle" disabled={!!busy} onClick={() => void task('Đang mở Picker', async () => {
            const id = await pick(await api('picker', {}))
            if (!id) return
            const pasted = url.match(/\/document\/d\/([A-Za-z0-9_-]+)/)?.[1]
            if (!doc && pasted && pasted !== id) throw new Error('Hãy chọn đúng tài liệu đã dán hoặc xóa liên kết để chọn tài liệu khác.')
            await open(id)
          })}><FolderOpen size={17}/> Chọn từ Drive</button>
        </div>
        {statusNotice()}
        {preview ? previewPanel() : <div className="columns">
          <section className="card doc-card">
            <div className="card-head"><div className="doc-icon"><FileText size={20}/></div><div><h2>{doc?.title ?? 'Tài liệu'}</h2><small>{doc ? 'Bản xem nội dung Google Docs' : 'Bản minh họa'}</small></div>
              {doc && <a className="icon-link" href={urlFor(doc.id)} target="_blank" rel="noreferrer" aria-label="Mở trên Google Docs"><ArrowUpRight size={19}/></a>}</div>
            <div className="tabs" aria-label="Các tab tài liệu">
              {(doc?.tabs ?? [{ id: 'placeholder', title: 'Hợp đồng', path: '/0' }]).map(item =>
                <button type="button" key={item.id} className={item.id === tabId || !doc ? 'selected' : ''} onClick={() => { setTab(item.id); setSelection(undefined) }}>{item.title}</button>)}
            </div>
            <div className="paper-wrap">
              <div className="paper" tabIndex={doc ? 0 : undefined} onMouseUp={capture} onKeyUp={capture}>
                {tab ? tab.blocks.map(block => <p key={block.id} data-block={block.id} data-doc-start={block.start}
                  data-selectable={String(block.selectable)} className={'block-' + block.kind}>
                  {renderBlock(block, regions.filter(item => item.range.tabId === tabId), active, id => setActive(id))}
                </p>) : <div className="example-paper">
                  <span className="paper-label">TÀI LIỆU MẪU</span><h3>Hợp đồng dịch vụ</h3>
                  <p>Số hợp đồng <mark>125</mark></p><p>Khách hàng <mark>Công ty An Phát</mark></p>
                  <hr/><p>Bên cung cấp và khách hàng thống nhất thực hiện các hạng mục công việc theo nội dung của hợp đồng.</p>
                  <p>Đại diện khách hàng <mark>Công ty An Phát</mark></p>
                  <p className="paper-muted">Chi tiết phạm vi thực hiện được trình bày trong phụ lục kèm theo.</p>
                </div>}
              </div>
            </div>
          </section>
          <section className="card fields-card">
            <div className="card-head"><div className="doc-icon purple"><Highlighter size={19}/></div><div><h2>{editing ? 'Vùng đánh dấu' : 'Giá trị trường'}</h2><small>{regions.length} vị trí</small></div></div>
            <div className="fields-content">
              {!doc && <div className="empty"><Highlighter size={24}/><h3>Chọn tài liệu để bắt đầu</h3><p>Sau khi mở tài liệu, bôi đen nội dung cần thay đổi rồi đặt tên trường.</p>
                {session?.testMode && (session.account ? <button className="button subtle" onClick={() => void task('Đang mở hồ sơ thử', async () => {
                  const fixture = await api<{url: string}>('fixture'); await open(fixture.url)
                })}>Mở hồ sơ kiểm chứng</button> : <button className="button subtle" onClick={logInTest}>Dùng tài khoản thử</button>)}</div>}
              {doc && editing && <>
                {!doc.editable && <p className="muted">Tệp ở chế độ chỉ đọc. Hãy mở bản sao có quyền sửa để đánh dấu.</p>}
                {doc.editable && !selection && <p className="muted hint">Bôi đen chữ trong tài liệu để thêm vùng.</p>}
                {selection && <form className="add-field" onSubmit={addRegion}><strong>{selection.text}</strong>
                  <label htmlFor="field-name">Tên trường</label>
                  <input id="field-name" list="existing-fields" placeholder="Ví dụ Khách hàng" value={field} onChange={event => setField(event.target.value)} maxLength={80} required/>
                  <datalist id="existing-fields">{[...new Set(draft.map(item => item.field))].map(name => <option key={name} value={name}/>)}</datalist>
                  <button className="button subtle"><Plus size={16}/> Thêm vị trí</button></form>}
                {draft.map(region => <div key={region.id} className={'field-row ' + (region.id === active ? 'focus' : '')}>
                  <button onClick={() => focusRegion(region)}>{region.field}</button>
                  <button aria-label={'Xóa ' + region.field} onClick={() => setDraft(draft.filter(item => item.id !== region.id))}><Trash2 size={16}/></button>
                </div>)}
              </>}
              {doc && !editing && names.map(name => <div className="value" key={name}>
                <button className="value-label" onClick={() => {
                  const matches = doc.fields.filter(item => item.field === name)
                  focusRegion(matches[(matches.findIndex(item => item.id === active) + 1) % matches.length])
                }}>{name}<small>{doc.fields.filter(item => item.field === name).length} vị trí</small></button>
                <input aria-label={name} value={Object.hasOwn(values, name) ? values[name] : ''} placeholder={doc.fields.find(item => item.field === name)?.text}
                  onChange={event => setValues({ ...values, [name]: event.target.value })}/>
              </div>)}
            </div>
            {doc && <div className="card-foot">{editing ? <>
              <small>Lưu cấu hình sẽ ghi neo vào Google Docs.</small>
              {doc.fields.length > 0 && <button className="button subtle" onClick={() => setEditing(false)}>Dùng cấu hình đã lưu</button>}
              <button className="button primary" disabled={!!busy || !draft.length} onClick={() => void task('Đang lưu cấu hình', async () => {
                const item = await api<Doc>('mark', { id: doc.id, revisionId: doc.revisionId, selections: draft })
                show(item)
              })}><Save size={17}/> Lưu cấu hình</button>
            </> : <>
              <button className="button subtle" onClick={() => setEditing(true)}><RotateCcw size={15}/> Đánh dấu lại</button>
              <button className="button primary" disabled={!!busy} onClick={() => void task('Đang tạo bản xem trước', async () => {
                setPreview(await api<Preview>('preview', { id: doc.id, values: Object.entries(values) }))
              })}>Xem trước <ChevronRight size={17}/></button>
            </>}</div>}
          </section>
        </div>}
      </section>
    </main>
  </div>

  function statusNotice(): ReactNode {
    return <>
      {showHelp && <div className="notice"><CircleHelp size={18}/> Mở tài liệu, chọn chữ trong một đoạn hoặc ô bảng, lưu cấu hình rồi nhập giá trị cho từng trường.</div>}
      {busy && <div className="notice" role="status"><LoaderCircle size={17} className="spin"/>{busy}</div>}
      {(error || doc?.anchorError) && <div className="notice error" role="alert">
        {error || doc?.anchorError}{retained && <a href={urlFor(retained)} target="_blank" rel="noreferrer">Mở bản đã giữ</a>}
      </div>}
      {result && <div className="notice success" role="status"><Check size={18}/> Đã ghi Google Docs.
        <a href={urlFor(result)} target="_blank" rel="noreferrer">Mở kết quả <ArrowUpRight size={16}/></a>
        <button className="button subtle" onClick={() => void task('Đang mở kết quả', () => open(result))}>Dùng kết quả cho lần kế tiếp</button>
      </div>}
    </>
  }

  function previewPanel() {
    if (!preview || !doc) return null
    const current = preview
    return <section className="card preview-card">
      <div className="card-head"><div className="doc-icon purple"><Sparkles size={19}/></div><div><h2>Xem trước thay đổi</h2><small>{doc.title}</small></div></div>
      <div className="table-wrap"><table><thead><tr><th>Trường</th><th>Trước</th><th>Sau</th></tr></thead>
        <tbody>{preview.rows.map(row => <tr key={row.name}><th>{row.field}</th><td>{row.before}</td>
          <td><span className={row.before === row.after ? 'muted' : 'new-value'}>{row.after}</span>{row.mixedStyle && <small>Dùng kiểu chữ của ký tự đầu vùng.</small>}</td></tr>)}</tbody></table></div>
      <div className="save-options">
        <label><span>Hình thức lưu</span><select value={mode} onChange={event => setMode(event.target.value as typeof mode)}><option value="copy">Lưu thành tài liệu mới</option><option value="existing">Ghi vào tài liệu hiện có</option></select></label>
        {mode === 'copy' ? <>
          <label><span>Tên bản sao</span><input value={title} onChange={event => setTitle(event.target.value)} maxLength={200}/></label>
          <label><span>ID thư mục đích (tùy chọn)</span><input value={folder} onChange={event => setFolder(event.target.value)} placeholder="Drive của tôi"/></label>
        </> : <p className="muted">Tài liệu sẽ được cập nhật trực tiếp <strong>{doc.title}</strong>.</p>}
      </div>
      <div className="card-foot"><small>Google Docs quyết định phân trang. Nội dung ảnh và các phần API không trả về chưa được đối chiếu.</small>
        <button className="button subtle" onClick={() => setPreview(undefined)}>Sửa dữ liệu</button>
        <button className="button primary" disabled={!!busy || (mode === 'copy' && !title.trim())} onClick={() => void task('Đang ghi Google Docs', async () => {
          const saved = await api<{ id: string; doc?: Doc }>('save', {
            id: current.id, key: current.operationKey, mode, title: mode === 'copy' ? title.trim() : doc.title,
            ...(mode === 'copy' && folder.trim() ? { folder: folder.trim() } : {}),
          })
          if (mode === 'existing' && saved.doc) show(saved.doc)
          setResult(saved.id); setPreview(undefined)
        })}>{mode === 'copy' ? <Copy size={16}/> : <Save size={16}/>}
          {mode === 'copy' ? 'Tạo bản sao' : 'Ghi vào tài liệu này'}</button>
      </div>
    </section>
  }
}

createRoot(document.getElementById('root')!).render(<App/>)
