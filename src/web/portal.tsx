import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, Clock3, Ellipsis, FileDown, FileText, FolderOpen, LogOut, Pencil, Search, Trash2 } from 'lucide-react'
import type { Role } from './admin-panel.tsx'
import type { Translate } from './field-editor.tsx'

export type Task = (label: string, run: () => Promise<void>) => void
export type Session = {
  user: {email: string | null; local: boolean; google: boolean} | null
  account: string; driveState: string; configured: boolean; testMode: boolean; premium: boolean; adminRole?: Role | null
}
export type Reservation = { field_id: string; number: string; state: 'reserved' | 'committed' | 'void' }
export type Job = {
  id: string; state: string; active: boolean; mode: 'copy' | 'existing'; title: string
  target: string | null; source?: string; series?: string; alternatives: string[]; outcome: string | null
  numbers: Reservation[]; updatedAt: string; canResume: boolean
}
export type LibraryDoc = {
  file_id: string; title: string; display_name: string | null; last_used_at: string
  access: string; field_count: number; configured: boolean; connected: boolean
}
export const docsUrl = (id: string) => 'https://docs.google.com/document/d/' + id + '/edit'

export function AuthPanel({ session, tr, busy, submit, test, initialMode = 'login' }: {
  session: Session; tr: Translate; busy: boolean; submit: (path: string, body: unknown) => void; test: () => void
  initialMode?: 'login' | 'register'
}) {
  const resetToken = new URLSearchParams(location.hash.slice(1)).get('reset')
  const [mode, setMode] = useState(resetToken ? 'reset' : initialMode)
  useEffect(() => {
    if (!resetToken) setMode(initialMode)
  }, [initialMode, resetToken])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  function send(event: FormEvent) {
    event.preventDefault()
    submit('auth/' + mode, mode === 'reset' ? { token: resetToken, password } : { email, password })
  }
  const captions: Record<string, string> = {
    login: tr('Đăng nhập', 'Sign in'), register: tr('Tạo tài khoản', 'Create an account'),
    forgot: tr('Gửi liên kết khôi phục', 'Send reset link'), reset: tr('Đặt mật khẩu mới', 'Reset password'),
  }
  return <section className="card auth-panel">
    <h2>{captions[mode]}</h2>
    <form onSubmit={send} className="stack">
      {mode !== 'reset' && <label>Email<input type="email" autoComplete="email" value={email}
        onChange={event => setEmail(event.target.value)} required/></label>}
      {mode !== 'forgot' && <label>{tr('Mật khẩu', 'Password')}<input type="password" value={password}
        minLength={mode === 'login' ? undefined : 12} maxLength={256}
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        onChange={event => setPassword(event.target.value)} required/></label>}
      <button className="button primary" disabled={busy}>{captions[mode]}</button>
      {mode === 'forgot' && <p className="muted">
        {tr('Nếu không thấy thư trong hộp thư đến, hãy kiểm tra thêm mục Thư rác / Spam.',
          'If you do not see the email in your inbox, please check your Spam / Junk folder.')}
      </p>}
    </form>
    <div className="auth-actions">
      {mode !== 'login' && <button className="button subtle" onClick={() => {
        if (resetToken) { window.history.replaceState(null, '', location.pathname); location.reload() }
        else setMode('login')
      }}>{captions.login}</button>}
      {mode === 'login' && <>
        <button className="link-button" onClick={() => setMode('register')}>{captions.register}</button>
        <button className="link-button" onClick={() => setMode('forgot')}>{tr('Quên mật khẩu', 'Forgot password')}</button>
      </>}
    </div>
    {mode === 'login' && (session.configured || session.testMode) && <div className="auth-actions sign-in-alternatives">
      {session.configured && <a className="button subtle" href="/api/oauth/login">{tr('Đăng nhập với Google', 'Sign in with Google')}</a>}
      {session.testMode && <button className="button subtle" disabled={busy} onClick={test}>{tr('Dùng tài khoản thử', 'Use test account')}</button>}
    </div>}
  </section>
}

export function AccountPanel({ session, tr, disconnect, logout, changePassword, test, zone, setZone }: {
  session: Session; tr: Translate; disconnect: () => void; logout: () => void
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  test: () => void; zone: string; setZone: (value: string) => void
}) {
  const [input, setInput] = useState(zone)
  const [invalid, setInvalid] = useState(false)
  const [pwOpen, setPwOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [pwError, setPwError] = useState('')
  const [changing, setChanging] = useState(false)
  const currentId = useId()
  const newId = useId()
  const helpId = useId()
  const pwErrId = useId()
  const currentRef = useRef<HTMLInputElement>(null)
  const newRef = useRef<HTMLInputElement>(null)

  async function submitPassword(event: FormEvent) {
    event.preventDefault()
    if (changing) return
    setPwError('')
    if (newPassword.length < 12 || newPassword.length > 256) {
      setPwError(tr('Mật khẩu mới phải có từ 12 đến 256 ký tự.', 'Use a new password from 12 to 256 characters.'))
      newRef.current?.focus()
      return
    }
    if (newPassword === currentPassword) {
      setPwError(tr('Mật khẩu mới cần khác mật khẩu hiện tại.', 'Choose a new password different from your current one.'))
      newRef.current?.focus()
      return
    }
    setChanging(true)
    try {
      await changePassword(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setShowPasswords(false)
      setPwOpen(false)
    } catch (failure) {
      setPwError(failure instanceof Error ? failure.message : String(failure))
      currentRef.current?.focus()
    } finally {
      setChanging(false)
    }
  }

  return <section className="card account-panel stack">
    <div><h2>{tr('Tài khoản LENEP', 'LENEP account')}</h2><p>{session.user?.email || tr('Tài khoản Google', 'Google account')}</p></div>
    <div className="auth-actions">
      {session.configured && !session.user?.google && <a className="button subtle" href="/api/oauth/link">{tr('Liên kết đăng nhập Google', 'Link Google sign-in')}</a>}
      <button type="button" className="button subtle" onClick={logout}><LogOut size={16}/>{tr('Đăng xuất', 'Sign out')}</button>
    </div>
    {session.user?.local ? (
      <details className="disclosure" open={pwOpen} onToggle={event => setPwOpen(event.currentTarget.open)}>
        <summary>{tr('Đổi mật khẩu', 'Change password')}</summary>
        <form className="stack disclosure-body" onSubmit={submitPassword}>
          <label htmlFor={currentId}>{tr('Mật khẩu hiện tại', 'Current password')}</label>
          <input ref={currentRef} id={currentId} name="currentPassword"
            type={showPasswords ? 'text' : 'password'} autoComplete="current-password"
            value={currentPassword} aria-invalid={!!pwError || undefined}
            aria-describedby={pwError ? pwErrId : undefined}
            onChange={event => { setCurrentPassword(event.target.value); if (pwError) setPwError('') }} required/>
          <label htmlFor={newId}>{tr('Mật khẩu mới', 'New password')}</label>
          <input ref={newRef} id={newId} name="newPassword"
            type={showPasswords ? 'text' : 'password'} minLength={12} maxLength={256}
            autoComplete="new-password" value={newPassword} aria-invalid={!!pwError || undefined}
            aria-describedby={pwError ? `${helpId} ${pwErrId}` : helpId}
            onChange={event => { setNewPassword(event.target.value); if (pwError) setPwError('') }} required/>
          <small id={helpId} className="muted">
            {tr('Từ 12 đến 256 ký tự, khác mật khẩu hiện tại. Các phiên đăng nhập khác sẽ được đăng xuất.',
              '12 to 256 characters, different from your current password. Other active sessions will be signed out.')}
          </small>
          {pwError && <span id={pwErrId} className="field-error" role="alert" aria-live="polite">{pwError}</span>}
          <div className="auth-actions">
            <button type="submit" className="button primary" disabled={changing}>
              {changing ? tr('Đang đổi mật khẩu...', 'Updating password...') : tr('Cập nhật mật khẩu', 'Update password')}
            </button>
            <button type="button" className="button subtle" aria-pressed={showPasswords}
              onClick={() => setShowPasswords(visible => !visible)}>
              {showPasswords ? tr('Ẩn mật khẩu', 'Hide passwords') : tr('Hiện mật khẩu', 'Show passwords')}
            </button>
          </div>
        </form>
      </details>
    ) : (
      <small className="muted">
        {tr('Tài khoản này đăng nhập bằng Google nên không dùng mật khẩu riêng.',
          'This account uses Google sign-in and does not use a separate LENEP password.')}
      </small>
    )}
    <hr/>
    <div><h2>Google Drive</h2><p>{session.account || (session.driveState === 'revoked' ?
      tr('Quyền đã bị thu hồi', 'Access revoked') : tr('Chưa kết nối', 'Disconnected'))}</p></div>
    <div className="auth-actions">
      {session.configured && <a className="button primary" href="/api/oauth/drive">{session.account ?
        tr('Đổi kết nối Google Drive', 'Switch Google Drive account') : tr('Kết nối Google Drive', 'Connect Google Drive')}</a>}
      {!!session.account && <button className="button subtle" onClick={disconnect}>{tr('Ngắt kết nối', 'Disconnect')}</button>}
      {session.testMode && <button className="button subtle" onClick={test}>{tr('Kết nối tài khoản thử', 'Connect test account')}</button>}
    </div>
    <details className="disclosure">
      <summary>{tr('Múi giờ', 'Time zone')} · {zone}</summary>
      <form className="stack disclosure-body" onSubmit={event => {
        event.preventDefault()
        try { new Intl.DateTimeFormat('en', { timeZone: input }); setZone(input); setInvalid(false) }
        catch { setInvalid(true) }
      }}>
        <label>{tr('Múi giờ cho lần cập nhật mới', 'Time zone for new updates')}
          <input value={input} onChange={event => setInput(event.target.value)} aria-invalid={invalid}/></label>
        {invalid && <span className="field-error">{tr('Múi giờ IANA không hợp lệ.', 'Invalid IANA time zone.')}</span>}
        <button className="button subtle">{tr('Lưu múi giờ', 'Save time zone')}</button>
      </form>
    </details>
  </section>
}

function access(doc: LibraryDoc, tr: Translate) {
  if (!doc.connected) return tr('Cần kết nối đúng tài khoản', 'Connect the correct account')
  switch (doc.access) {
    case 'editable': return tr('Có quyền sửa', 'Can edit')
    case 'readable': return tr('Chỉ đọc', 'Read-only')
    case 'grant_needed': return tr('Cần cấp quyền theo tệp', 'File grant needed')
    default: return tr('Chưa truy cập được', 'Access unavailable')
  }
}

export function Library({ docs, tr, lang, open, rename, remove, add, batch, pdf }: {
  docs: LibraryDoc[]; tr: Translate; lang: string; open: (id: string) => void
  rename: (id: string, name: string) => void; remove: (id: string) => void; add: () => void; batch?: (id: string) => void
  pdf?: (doc: LibraryDoc) => void
}) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('recent')
  const [edit, setEdit] = useState('')
  const [name, setName] = useState('')
  const [actions, setActions] = useState('')
  const format = (value: string) => new Date(value).toLocaleString(lang)
  const visible = docs.filter(item => (item.title + ' ' + (item.display_name ?? '')).toLocaleLowerCase(lang)
    .includes(query.trim().toLocaleLowerCase(lang))).sort((a, b) => sort === 'name' ?
      (a.display_name || a.title).localeCompare(b.display_name || b.title, lang) :
      b.last_used_at.localeCompare(a.last_used_at))
  const addButton = <button className="button primary" onClick={add}><FolderOpen size={17}/>{tr('Thêm tài liệu', 'Add document')}</button>
  if (!docs.length) return <section className="card library-empty stack">
    <h2>{tr('Chưa có tài liệu', 'No documents yet')}</h2>
    <p className="muted">{tr('Thêm một Google Docs để tạo mẫu đầu tiên.', 'Add a Google Docs file to create your first template.')}</p>
    {addButton}
  </section>
  return <section className="card">
    <div className="portal-actions">
      <label className="search"><Search size={18}/><input value={query} onChange={event => setQuery(event.target.value)}
        aria-label={tr('Tìm tài liệu', 'Search documents')} placeholder={tr('Tìm tài liệu', 'Search documents')}/></label>
      <select aria-label={tr('Sắp xếp', 'Sort')} value={sort} onChange={event => setSort(event.target.value)}>
        <option value="recent">{tr('Dùng gần đây', 'Recently used')}</option><option value="name">{tr('Tên A–Z', 'Name A–Z')}</option></select>
      {addButton}
    </div>
    {!visible.length ? <div className="portal-empty">{tr('Không có tài liệu phù hợp.', 'No matching documents.')}</div> :
      <ul className="portal-list">
        {visible.map(item => <li key={item.file_id} className="portal-row"><div className="portal-entry">
          {edit === item.file_id ? <form className="auth-actions" onSubmit={event => {
            event.preventDefault(); rename(item.file_id, name); setEdit('')
          }}><input aria-label={tr('Tên hiển thị', 'Display name')} required value={name} maxLength={120} onChange={event => setName(event.target.value)}/>
            <button className="button subtle">{tr('Lưu', 'Save')}</button>
            <button type="button" className="button subtle" onClick={() => setEdit('')}>{tr('Hủy', 'Cancel')}</button></form> :
            <button className="link-button" onClick={() => open(item.file_id)}><FileText size={17}/>{item.display_name || item.title}</button>}
          {item.display_name && <small>{item.title}</small>}
          <small>{item.configured ? item.field_count + ' ' + tr('trường', 'fields') : tr('Chưa cấu hình', 'Not configured')}
            {' · '}{format(item.last_used_at)}</small>
          {(!item.connected || item.access !== 'editable') && <small>{access(item, tr)}</small>}
          </div>
          <div className="portal-row-controls">
            <button className="button icon-button subtle" aria-label={tr('Tùy chọn tài liệu', 'Document options')}
              aria-expanded={actions === item.file_id} onClick={() => setActions(actions === item.file_id ? '' : item.file_id)}>
              <Ellipsis size={18}/>
            </button>
          </div>
          {actions === item.file_id && <div className="auth-actions portal-row-actions">
            {pdf && <button type="button" className="button subtle" onClick={() => { pdf(item); setActions('') }}>
              <FileDown size={16}/>{tr('Tải PDF', 'Download PDF')}</button>}
            {batch && item.configured && <button className="button subtle" onClick={() => batch(item.file_id)}>
              {tr('Xuất hàng loạt', 'Batch export')}</button>}

            <button className="button subtle" onClick={() => { setName(item.display_name || item.title); setEdit(item.file_id); setActions('') }}>
              <Pencil size={16}/>{tr('Đổi tên hiển thị', 'Rename display name')}
            </button>
            <button className="button subtle" onClick={() => {
              if (window.confirm(tr('Gỡ khỏi danh sách LENEP? Tệp trên Drive vẫn được giữ.',
                'Remove from the LENEP list? The Drive file will be kept.'))) { remove(item.file_id); setActions('') }
            }}><Trash2 size={16}/>{tr('Gỡ khỏi LENEP', 'Remove from LENEP')}</button>
          </div>}
        </li>)}
      </ul>}
  </section>
}

export function statusText(job: Job, tr: Translate) {
  switch (job.state) {
    case 'done': return job.mode === 'copy' ? tr('Đã tạo bản sao', 'Copy created') : job.outcome === 'unchanged' ?
      tr('Đã giữ nguyên tài liệu', 'Document kept unchanged') : tr('Đã ghi Google Docs', 'Written to Google Docs')
    case 'void': return tr('Đã hủy và đánh dấu bỏ', 'Cancelled and voided')
    case 'verify_manual': return tr('Cần xử lý thủ công', 'Manual review needed')
    case 'conflict': return tr('Dừng vì xung đột', 'Stopped on conflict')
    case 'copy_sent':
    case 'write_sent': return tr('Đang xác minh kết quả', 'Verifying the result')
    default: return tr('Đang xử lý', 'Processing')
  }
}

export function outcomeText(job: Job, tr: Translate) {
  switch (job.outcome) {
    case 'source_conflict': return tr('Tài liệu hoặc cấu hình đã đổi. Hãy duyệt lại bản xem trước.', 'The document or template changed. Review a new preview.')
    case 'copy_conflict_kept': return tr('Bản sao khác nguồn đã duyệt. LENEP giữ bản sao trên Drive.', 'The copy differs from the approved source. LENEP kept the Drive file.')
    case 'reconnect_drive': return tr('Kết nối lại đúng tài khoản Google Drive rồi tiếp tục.', 'Reconnect the correct Google Drive account, then resume.')
    case 'cannot_copy': return tr('Google không cho sao chép tài liệu.', 'Google did not allow the document to be copied.')
    case 'cannot_add_to_folder': return tr('Không có quyền tạo tệp trong thư mục đích.', 'You cannot create files in the destination folder.')
    case 'multiple_copies': return tr('Tìm thấy nhiều bản sao. Chọn đúng tệp trước khi tiếp tục.', 'Several copies were found. Select the correct file.')
    default: return ''
  }
}

export function History({ jobs, tr, lang, show, reuse, pdf }: {
  jobs: Job[]; tr: Translate; lang: string; show: (job: Job) => void; reuse: (job: Job) => void; pdf?: (job: Job) => void
}) {
  return <section className="card">
    {!jobs.length ? <div className="portal-empty"><Clock3 size={19}/>{tr('Chưa có lần cập nhật.', 'No updates yet.')}</div> :
      <ul className="portal-list">
        {jobs.map(job => <li className="portal-row" key={job.id}><div className="portal-entry">
          <button className="link-button" onClick={() => show(job)}>{job.title}</button>
          <small>{statusText(job, tr)} · {new Date(job.updatedAt).toLocaleString(lang)}</small>
          {!!job.numbers.length && <small>{tr('Số đã giữ', 'Reserved numbers')} {job.numbers.map(item =>
            item.number + (item.state === 'void' ? tr(' (đã bỏ)', ' (void)') : '')).join(', ')}</small>}
          {job.target && <div className="auth-actions">
            <a className="result-link" href={docsUrl(job.target)} target="_blank" rel="noreferrer">
              {tr('Mở kết quả', 'Open result')}<ArrowUpRight size={14}/></a>
            {job.state === 'done' && pdf && <button type="button" className="link-button" onClick={() => pdf(job)}>
              <FileDown size={14}/>{tr('Tải PDF', 'Download PDF')}</button>}
          </div>}
          </div>
          {job.state === 'done' && <button className="button subtle" onClick={() => reuse(job)}>
            {tr('Dùng lại dữ liệu', 'Reuse inputs')}</button>}
        </li>)}
      </ul>}
  </section>
}

export function JobPanel({ job, tr, resolve, adopt, pdf, close, closeLabel, showTarget = true }: {
  job: Job; tr: Translate; resolve: (action: 'resume' | 'void', target?: string) => void; adopt?: () => void
  pdf?: () => void; close?: () => void; closeLabel?: string; showTarget?: boolean
}) {
  const [chosen, setChosen] = useState('')
  useEffect(() => setChosen(job.target ?? (job.alternatives.length === 1 ? job.alternatives[0] : '')), [job.id, job.target, job.alternatives.join(',')])
  return <section className={'notice job ' + (job.state === 'done' ? 'success' : '')} role="status">
    <div><strong>{statusText(job, tr)} · {job.title}</strong>
      <small>{outcomeText(job, tr)} {job.mode === 'copy' ? tr('Bản sao', 'Copy') : tr('Ghi trực tiếp', 'In place')}
        {' · ' + new Date(job.updatedAt).toLocaleString()}
        {job.numbers.length ? ' · ' + tr('Số', 'Number') + ' ' + job.numbers.map(item => item.number).join(', ') : ''}</small>
    </div>
    {close && <button className="button subtle job-close" aria-label={closeLabel} onClick={close}>{tr('Đóng', 'Close')}</button>}
    {showTarget && job.target && <div className="auth-actions">
      <a href={docsUrl(job.target)} target="_blank" rel="noreferrer">{tr('Mở tệp trên Google Docs', 'Open file in Google Docs')}<ArrowUpRight size={16}/></a>
      {job.state === 'done' && pdf && <button type="button" className="button subtle" onClick={pdf}>
        <FileDown size={16}/>{tr('Tải PDF', 'Download PDF')}</button>}
    </div>}
    {job.state === 'done' && adopt && <button className="button subtle" onClick={adopt}>{tr('Dùng kết quả cho lần tiếp theo', 'Use result for the next update')}</button>}
    {job.state === 'verify_manual' && <div className="auth-actions">
      {job.alternatives.length > 1 && job.alternatives.map((file, index) =>
        <a key={file} href={docsUrl(file)} target="_blank" rel="noreferrer">
          {tr('Mở bản sao', 'Open copy')} {index + 1}<ArrowUpRight size={14}/>
        </a>)}
      {job.alternatives.length > 1 && <select aria-label={tr('Bản sao tìm thấy', 'Copy to use')}
        value={chosen} onChange={event => setChosen(event.target.value)}><option value="">{tr('Chọn bản sao', 'Choose a copy')}</option>
        {job.alternatives.map(file => <option key={file} value={file}>{file}</option>)}</select>}
      {job.canResume && <button className="button subtle" disabled={job.alternatives.length > 1 && !chosen}
        onClick={() => resolve('resume', chosen || undefined)}>{tr('Đối soát tiếp với tệp này', 'Resume verification')}</button>}
      <button className="button subtle" onClick={() => {
        if (window.confirm(tr('Hủy thao tác và ghi các số đã giữ vào lịch sử bỏ số? Tệp hiện có được giữ.',
          'Cancel this operation and mark reserved numbers as void? Existing files are kept.'))) resolve('void')
      }}>{tr('Hủy và đánh dấu bỏ số', 'Cancel and void numbers')}</button>
    </div>}
  </section>
}
