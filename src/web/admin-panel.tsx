import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ArrowLeft, ArrowRight, CheckCheck, CircleCheck, Clock3, Files, ListChecks, Pause, ReceiptText, ShieldCheck, ClipboardList, CreditCard, LayoutGrid, LogOut, Search, Users } from 'lucide-react'
import { api } from './api.ts'
import { Brand } from './brand-mark.tsx'
import type { Translate } from './field-editor.tsx'
import type { Language } from '../core/words.ts'
import './admin.css'

export type Role = 'owner' | 'finance' | 'support'
type Tab = 'overview' | 'orders' | 'accounts' | 'batches' | 'audit'
type Listing<T> = { items: T[]; page: number; more: boolean }
type Order = { order_code: number; state: string; amount: number; term_days: number; quota: number;
  user_id: string; email: string | null; created_at: string; updated_at: string; expires_at: string; paid_at: string | null; provider_id: string | null }
type Period = { id: string; order_id: string | null; starts_at: string; ends_at: string; quota: number; revoked_at: string | null; used: number; reserved: number }
type AccountRow = { id: string; email: string | null; created_at: string; role?: Role; premium: boolean }
type Batch = { id: string; user_id: string; paused: boolean; updated_at: string; started: boolean; total: number; done: number; attention: number }
type Audit = { id: string; user_id: string; email?: string; actor_id?: string; action: string; detail: string; created_at: string; entity_kind: string; entity_key: string;
  before_state?: Record<string, unknown>; after_state?: Record<string, unknown> }
type Overview = { role: Role; recent: boolean; counts: { paid: number; review: number; paused: number; oldest: string | null; from_day?: string };
  orders: { code: number; state: string; since: string }[]; batches: { id: string; since: string }[] }
type OrderDetail = { order: Order; period?: Period; other: Pick<Period, 'id' | 'starts_at' | 'ends_at'>[]; events: Audit[]; gateway: boolean }
type AccountDetail = { user: AccountRow; plan: { premium: boolean; expires: string | null; pilot: boolean }; periods: Period[]; role?: Role; self: boolean;
  orders: { order_code: number; state: string }[]; batches: { id: string; paused: boolean }[] }
type BatchDetail = { batch: Batch; operations: { id: string; phase: string; outcome: string | null; credit: string | null; updated_at: string }[];
  notes: { actor: string | null; detail: string; created_at: string }[] }
type Evidence = { eligible: boolean; status: string | null; amountPaid: number | null; providerId: string | null; settledAt: string | null }
type Detail = { kind: 'orders'; data: OrderDetail } | { kind: 'accounts'; data: AccountDetail } | { kind: 'batches'; data: BatchDetail }
type Filter = { q: string; state: string; from: string; to: string; actor: string; page: number }
type Action = { title: string; path: string; payload?: object; reference?: boolean; summary: ReactNode }
const empty: Filter = { q: '', state: '', from: '', to: '', actor: '', page: 1 }
const apiPath = 'admin/'
const keyPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return <div className="admin-table-wrap"><table className="admin-table">
    <thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table></div>
}

function ConfirmAction({ action, busy, tr, cancel, send }: {
  action: Action; busy: boolean; tr: Translate; cancel: () => void; send: (data: object) => void
}) {
  const [reason, setReason] = useState('')
  const [reference, setReference] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [request, setRequest] = useState(() => crypto.randomUUID())
  return <form className="admin-confirm stack" onSubmit={event => {
    event.preventDefault()
    if (confirmed && reason.trim() && (!action.reference || reference.trim())) {
      send({ ...action.payload, reason: reason.trim(), reference: reference.trim(), request, confirm: true })
    }
  }}>
    <h3>{action.title}</h3>
    <div>{action.summary}</div>
    {action.reference && <label>{tr('Mã tham chiếu', 'Reference')}<input value={reference} maxLength={120} required
      onChange={event => { setReference(event.target.value); setRequest(crypto.randomUUID()) }}/></label>}
    <label>{tr('Lý do', 'Reason')}<textarea value={reason} maxLength={500} required rows={2}
      onChange={event => { setReason(event.target.value); setRequest(crypto.randomUUID()) }}/></label>
    <label className="match-choice"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/>
      {tr('Tôi đã kiểm tra tài khoản và thông tin thay đổi.', 'I verified the account and these changes.')}</label>
    <div className="auth-actions">
      <button className="button primary" disabled={busy || !confirmed || !reason.trim() || !!action.reference && !reference.trim()}>
        {tr('Xác nhận', 'Confirm')}</button>
      <button type="button" className="button subtle" onClick={cancel} disabled={busy}>{tr('Hủy', 'Cancel')}</button>
    </div>
  </form>
}

export function AdminPanel({ lang, tr, role, logout }: { lang: Language; tr: Translate; role?: Role | null; logout: () => Promise<void> }) {
  const [tab, setTab] = useState<Tab>('overview')
  const [days, setDays] = useState('7')
  const [filter, setFilter] = useState<Filter>(empty)
  const [query, setQuery] = useState('')
  const [global, setGlobal] = useState('')
  const [data, setData] = useState<Overview | Listing<Order | AccountRow | Batch | Audit>>()
  const [detail, setDetail] = useState<Detail>()
  const [detailId, setDetailId] = useState('')
  const [detailHistory, setDetailHistory] = useState<Array<{ kind: Detail['kind']; id: string }>>([])
  const detailPane = useRef<HTMLElement>(null)
  const [evidence, setEvidence] = useState<Evidence>()
  const [action, setAction] = useState<Action>()
  const [daysToGrant, setDaysToGrant] = useState('7')
  const [quota, setQuota] = useState('20')
  const [newRole, setNewRole] = useState<Role | 'none'>('none')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const canFinance = role === 'owner' || role === 'finance'
  const name = { overview: tr('Tổng quan', 'Overview'), orders: tr('Đơn hàng', 'Orders'), accounts: tr('Tài khoản', 'Accounts'),
    batches: tr('Lô tài liệu', 'Document batches'), audit: tr('Nhật ký', 'Audit log') }
  const roleLabel = { owner: tr('Chủ hệ thống', 'Owner'), finance: tr('Tài chính', 'Finance'), support: tr('Hỗ trợ', 'Support') }
  const date = (value?: string | null) => value ? new Date(value).toLocaleString(lang, { dateStyle: 'short', timeStyle: 'short' }) : '—'
  const money = (value: number) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en', { style: 'currency', currency: 'VND' }).format(value)
  const status: Record<string, string> = {
    creating: tr('Đang xác minh', 'Verifying'), pending: tr('Chờ thanh toán', 'Awaiting payment'), paid: tr('Đã thanh toán', 'Paid'),
    cancelled: tr('Đã hủy', 'Cancelled'), expired: tr('Hết hạn', 'Expired'), review: tr('Cần đối soát', 'Needs review'),
    refunded: tr('Đã hoàn tiền', 'Refunded'), paused: tr('Tạm dừng', 'Paused'), draft: tr('Nháp', 'Draft'),
    started: tr('Đã chạy', 'Started'), queued: tr('Đang chờ', 'Queued'), done: tr('Hoàn tất', 'Done'),
    copy_sent: tr('Đang xác minh bản sao', 'Verifying copy'), copy_ready: tr('Đã tạo bản sao', 'Copy ready'),
    write_sent: tr('Đang xác minh việc ghi', 'Verifying write'), verify_manual: tr('Cần xử lý', 'Needs attention'),
    conflict: tr('Xung đột', 'Conflict'), void: tr('Đã hủy', 'Voided'),
    reserved: tr('Đang giữ', 'Reserved'), used: tr('Đã dùng', 'Used'), released: tr('Đã trả', 'Released'),
  }
  const auditLabels: Record<string, string> = {
    operator_grant: tr('Cấp kỳ', 'Granted period'), operator_revoked: tr('Thu hồi kỳ', 'Revoked period'),
    operator_accepted: tr('Xác nhận đơn', 'Accepted order'), operator_refunded: tr('Ghi nhận hoàn tiền', 'Recorded refund'),
    operator_role: tr('Đổi vai trò', 'Changed role'), operator_note: tr('Ghi chú hỗ trợ', 'Support note'),
  }
  const badge = (value: string) => <span className={'admin-status admin-status-' + value}>{status[value] ?? value}</span>
  function closeDetail() { setDetail(undefined); setAction(undefined); setEvidence(undefined); setDetailId(''); setDetailHistory([]) }
  function navigate(target: Tab, update: Partial<Filter> = {}) {
    closeDetail(); setError(''); setQuery(update.q ?? ''); setData(undefined)
    setTab(target); setFilter({ ...empty, ...update })
  }
  useEffect(() => {
    if (!role) return
    let current = true
    const params = tab === 'overview' ? new URLSearchParams({ days }) : new URLSearchParams(
      Object.entries(filter).filter(([, value]) => !!value).map(([key, value]) => [key, String(value)]))
    void api<Overview | Listing<Order | AccountRow | Batch | Audit>>(apiPath + tab + '?' + params, lang)
      .then(result => { if (current) setData(result) })
      .catch(failure => { if (current) setError(failure.message) })
    return () => { current = false }
  }, [role, tab, filter, days, lang])
  useEffect(() => {
    if (detailId && window.matchMedia('(max-width: 1050px)').matches) detailPane.current?.scrollIntoView({ block: 'start' })
  }, [detailId])
  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(''); setNotice('')
    try { await fn() }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { setBusy(false) }
  }
  async function open(kind: Detail['kind'], id: string, recordHistory = false) {
    if (recordHistory && detail && detailId && (detail.kind !== kind || detailId !== id)) {
      setDetailHistory(stack => [...stack.slice(-9), { kind: detail.kind, id: detailId }])
    }
    const path = apiPath + kind + '/' + encodeURIComponent(id)
    if (kind === 'orders') setDetail({ kind, data: await api<OrderDetail>(path, lang) })
    else if (kind === 'accounts') {
      const result = await api<AccountDetail>(path, lang)
      setNewRole(result.role ?? 'none'); setDetail({ kind, data: result })
    } else setDetail({ kind, data: await api<BatchDetail>(path, lang) })
    setDetailId(id); setAction(undefined); setEvidence(undefined)
  }
  function show(kind: Detail['kind'], id: string) { void run(() => open(kind, id, true)) }
  function backDetail() {
    const previous = detailHistory[detailHistory.length - 1]
    if (!previous) return
    setDetailHistory(stack => stack.slice(0, -1))
    void run(() => open(previous.kind, previous.id, false))
  }
  function searchEverywhere(event: FormEvent) {
    event.preventDefault()
    const value = global.trim().replace(/^#/, '')
    if (/^\d{1,10}$/.test(value)) { navigate('orders', { q: value }); show('orders', value) }
    else if (value.includes('@')) navigate('accounts', { q: value })
    else if (keyPattern.test(value)) navigate('batches', { q: value })
    else setError(tr('Nhập mã đơn, email hoặc UUID của lô hay thao tác.', 'Enter an order code, email, or batch or operation UUID.'))
  }
  function journal(events: Audit[]) {
    return <ul className="admin-events">{events.map((event, i) => <li key={event.id ?? i}>
      <strong>{auditLabels[event.action] ?? status[event.action] ?? event.action}</strong> · {date(event.created_at)}
      {event.email && <> · {event.email}</>}<br/>{event.detail}
      {(event.before_state || event.after_state) && <details><summary>{tr('Trước và sau', 'Before and after')}</summary>
        <pre>{JSON.stringify({ before: event.before_state, after: event.after_state }, null, 2)}</pre></details>}
    </li>)}</ul>
  }
  function listContent(list: Listing<Order | AccountRow | Batch | Audit>) {
    if (!list.items.length) return <p className="muted">{tr('Không tìm thấy kết quả.', 'No matching records.')}</p>
    if (tab === 'orders') return <Table headers={[tr('Mã đơn', 'Order code'), 'Email', tr('Số tiền', 'Amount'), tr('Trạng thái', 'Status'), tr('Ngày tạo', 'Created')]}>
      {(list.items as Order[]).map(item => <tr key={item.order_code}><td><button className="link-button" onClick={() => show('orders', String(item.order_code))}>#{item.order_code}</button></td>
        <td>{item.email ?? '—'}</td><td>{money(item.amount)}</td><td>{badge(item.state)}</td><td>{date(item.created_at)}</td></tr>)}</Table>
    if (tab === 'accounts') return <Table headers={[tr('Tài khoản', 'Account'), tr('Gói', 'Plan'), tr('Vai trò', 'Role'), tr('Ngày tạo', 'Created')]}>
      {(list.items as AccountRow[]).map(item => <tr key={item.id}><td><button className="link-button" onClick={() => show('accounts', item.id)}>
        {item.email ?? item.id}</button></td><td>{item.premium ? 'Premium' : tr('Miễn phí', 'Free')}</td>
        <td>{item.role ? roleLabel[item.role] : '—'}</td><td>{date(item.created_at)}</td></tr>)}</Table>
    if (tab === 'batches') return <Table headers={[tr('Mã lô', 'Batch ID'), tr('Trạng thái', 'Status'), tr('Hoàn tất', 'Complete'), tr('Cần xem', 'Attention'), tr('Cập nhật', 'Updated')]}>
      {(list.items as Batch[]).map(item => <tr key={item.id}><td><button className="link-button" onClick={() => show('batches', item.id)}>{item.id}</button></td>
        <td>{badge(item.paused ? 'paused' : item.started ? 'started' : 'draft')}</td><td>{item.done}/{item.total}</td>
        <td>{item.attention}</td><td>{date(item.updated_at)}</td></tr>)}</Table>
    return <div className="stack">{(list.items as Audit[]).map(item => {
      const kind = item.entity_kind === 'order' ? 'orders' : item.entity_kind === 'batch' ? 'batches' : 'accounts'
      const recordLabel = kind === 'orders'
        ? tr(`Xem đơn hàng #${item.entity_key}`, `View order #${item.entity_key}`)
        : kind === 'batches'
          ? tr('Xem lô tài liệu', 'View batch')
          : tr('Xem tài khoản', 'View account')
      return <div className="admin-event-row" key={item.id}>
        {journal([item])}
        {item.entity_key && <small className="muted admin-id">{tr('Mã đối tượng:', 'Record ID:')} {item.entity_key}</small>}
        <div>
          <button className="link-button" onClick={() => show(kind, kind === 'accounts' ? item.user_id : item.entity_key)}>
            {recordLabel}
          </button>
        </div>
      </div>
    })}</div>
  }
  function details() {
    if (!detail) return null
    if (detail.kind === 'orders') {
      const { order, period, other, events, gateway } = detail.data
      const path = 'orders/' + order.order_code
      return <>
        <h2>#{order.order_code} · {money(order.amount)}</h2>
        {badge(order.state)}
        <button className="link-button" onClick={() => show('accounts', order.user_id)}>{order.email ?? order.user_id}</button>
        <p>{order.term_days} {tr('ngày', 'days')} · {order.quota} {tr('lượt', 'credits')}</p>
        <dl><dt>{tr('Tạo đơn', 'Created')}</dt><dd>{date(order.created_at)}</dd>
          <dt>{tr('Thanh toán', 'Paid')}</dt><dd>{date(order.paid_at)}</dd>
          <dt>{tr('Hết hạn link', 'Checkout expires')}</dt><dd>{date(order.expires_at)}</dd></dl>
        {period && <p>{tr('Kỳ của đơn', 'Order term')} · {date(period.starts_at)} → {date(period.ends_at)}
          {period.revoked_at && ' · ' + tr('Đã thu hồi', 'Revoked')}</p>}
        {!!other.length && <p>{other.length} {tr('kỳ khác đang dùng hoặc đã đặt trước', 'other active or scheduled terms')}</p>}
        {evidence && <div className="admin-evidence">
          <strong>{evidence.eligible ? tr('Đúng đơn và đủ tiền', 'Order and amount verified') : tr('Chưa đủ điều kiện xác nhận', 'Payment is not eligible')}</strong>
          <p>payOS · {evidence.status ?? '—'} · {evidence.amountPaid === null ? '—' : money(evidence.amountPaid)}</p>
          {evidence.providerId && <small>{evidence.providerId}</small>}
        </div>}
        {canFinance && <div className="auth-actions">
          <button className="button subtle" disabled={busy || !gateway} onClick={() => void run(async () =>
            setEvidence(await api<Evidence>(apiPath + path + '/check', lang, {})))}>{tr('Kiểm tra payOS', 'Check payOS')}</button>
          {['review','cancelled','expired','pending','creating'].includes(order.state) &&
            <button className="button subtle" disabled={busy || !evidence?.eligible} onClick={() => setAction({
              title: tr('Xác nhận và cấp kỳ Premium', 'Confirm and grant Premium'), path: path + '/resolve',
              payload: { action: 'accept', state: order.state },
              summary: <p>#{order.order_code} · {order.email ?? order.user_id} · {money(order.amount)} · {order.term_days} {tr('ngày', 'days')}</p>,
            })}>{tr('Xác nhận và cấp kỳ', 'Confirm and grant')}</button>}
          {['paid','review'].includes(order.state) &&
            <button className="button subtle" disabled={busy} onClick={() => setAction({
              title: tr('Ghi nhận đã hoàn tiền', 'Record completed refund'), path: path + '/resolve', reference: true,
              payload: { action: 'refund', state: order.state },
              summary: <p>#{order.order_code} · {order.email ?? order.user_id}. {period ? tr(
                `Kỳ ${date(period.starts_at)} → ${date(period.ends_at)} sẽ bị thu hồi.`,
                `The term ${date(period.starts_at)} → ${date(period.ends_at)} will be revoked.`) : tr('Đơn chưa có kỳ được cấp.', 'This order has no granted term.')}
                {' '}{tr('Chỉ xác nhận sau khi khoản tiền đã được hoàn qua cổng hoặc ngân hàng.', 'Confirm after the gateway or bank has completed the refund.')}</p>,
            })}>{tr('Ghi nhận đã hoàn tiền', 'Record refund')}</button>}
        </div>}
        {!gateway && canFinance && <small>{tr('Chưa cấu hình payOS.', 'payOS is not configured.')}</small>}
        <h3>{tr('Lịch sử đơn', 'Order history')}</h3>{journal(events)}
      </>
    }
    if (detail.kind === 'accounts') {
      const { user, plan, periods, role: assigned, self, orders, batches } = detail.data
      const latest = plan.expires ? new Date(plan.expires) : undefined
      const estimated = latest && latest.getTime() > Date.now() ? latest : new Date()
      return <>
        <h2>{user.email ?? tr('Tài khoản', 'Account')}</h2>
        <small className="admin-id">{user.id}</small>
        <p>{plan.premium ? 'Premium' : tr('Miễn phí', 'Free')} · {assigned ? roleLabel[assigned] : tr('Khách hàng', 'Customer')}
          {plan.expires && <> · {tr('Hết hạn', 'Expires')} {date(plan.expires)}</>}</p>
        {role === 'owner' && <div className="admin-form-grid">
          <label>{tr('Số ngày', 'Days')}<input type="number" min={1} max={366} value={daysToGrant} onChange={event => setDaysToGrant(event.target.value)}/></label>
          <label>{tr('Hạn mức', 'Quota')}<input type="number" min={1} max={1000000} value={quota} onChange={event => setQuota(event.target.value)}/></label>
          <button className="button subtle" disabled={busy || !/^[1-9]\d*$/.test(daysToGrant) || Number(daysToGrant) > 366 ||
            !/^[1-9]\d*$/.test(quota) || Number(quota) > 1000000} onClick={() => setAction({
            title: tr('Cấp kỳ Premium thử', 'Grant a Premium trial'), path: 'accounts/' + user.id + '/grant', payload: { days: Number(daysToGrant), quota: Number(quota) },
            summary: <p>{user.email ?? user.id} · {quota} {tr('lượt', 'credits')} · {tr('Dự kiến', 'Estimated')} {date(estimated.toISOString())} → {
              date(new Date(estimated.getTime() + Number(daysToGrant) * 86400000).toISOString())}</p>,
          })}>{tr('Cấp kỳ thử', 'Grant trial')}</button>
          {!self && <>
            <label>{tr('Vai trò mới', 'New role')}<select value={newRole} onChange={event => setNewRole(event.target.value as Role | 'none')}>
              <option value="none">{tr('Khách hàng', 'Customer')}</option>
              {Object.entries(roleLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            <button className="button subtle" disabled={busy || newRole === (assigned ?? 'none')} onClick={() => setAction({
              title: tr('Đổi vai trò', 'Change role'), path: 'accounts/' + user.id + '/role', payload: { role: newRole },
              summary: <p>{user.email ?? user.id} → {newRole === 'none' ? tr('Khách hàng', 'Customer') : roleLabel[newRole]}</p>,
            })}>{tr('Đổi vai trò', 'Change role')}</button>
          </>}
        </div>}
        <h3>{tr('Các kỳ Premium', 'Premium terms')}</h3>
        <ul className="admin-events">{periods.map(period => <li key={period.id}>{date(period.starts_at)} → {date(period.ends_at)}<br/>
          {period.order_id ? tr('Từ đơn hàng', 'Purchased') : tr('Cấp thủ công', 'Manually granted')}
          {period.revoked_at && ' · ' + tr('Đã thu hồi', 'Revoked')} · {period.used} {tr('đã dùng', 'used')} · {period.reserved} {
            tr('đang giữ', 'reserved')} · {period.quota - period.used - period.reserved} {tr('còn lại', 'remaining')}
          {role === 'owner' && !period.order_id && !period.revoked_at && Date.parse(period.ends_at) > Date.now() && <>
            {' '}<button className="link-button" disabled={busy} onClick={() => setAction({
              title: tr('Thu hồi kỳ thủ công', 'Revoke manual term'), path: 'accounts/' + user.id + '/periods/' + period.id + '/revoke',
              summary: <p>{user.email ?? user.id} · {date(period.starts_at)} → {date(period.ends_at)}</p>,
            })}>{tr('Thu hồi', 'Revoke')}</button></>}
        </li>)}</ul>
        <div className="auth-actions">{orders.map(item => <button key={item.order_code} className="link-button" onClick={() => show('orders', String(item.order_code))}>
          #{item.order_code} · {status[item.state]}</button>)}</div>
        <div className="auth-actions">{batches.map(item => <button key={item.id} className="link-button" onClick={() => show('batches', item.id)}>
          {tr('Xem lô', 'View batch')} · {item.id.slice(0, 8)}</button>)}</div>
      </>
    }
    const { batch, operations, notes } = detail.data
    return <>
      <h2>{name.batches}</h2>
      <p className="admin-id">{batch.id} · {badge(batch.paused ? 'paused' : batch.started ? 'started' : 'draft')}</p>
      <div className="auth-actions">
        <button className="link-button" onClick={() => show('accounts', batch.user_id)}>{tr('Mở tài khoản', 'Open account')}</button>
        <button className="link-button" onClick={() => void run(async () => {
          await navigator.clipboard.writeText(batch.id); setNotice(tr('Đã sao chép mã lô.', 'Batch ID copied.'))
        })}>{tr('Sao chép mã lô', 'Copy batch ID')}</button>
      </div>
      <p>{batch.done}/{batch.total} {tr('đã hoàn tất', 'complete')} · {batch.attention} {tr('cần xem', 'need attention')}</p>
      {!!operations.length && <Table headers={[tr('Thao tác', 'Operation'), tr('Trạng thái', 'Status'), tr('Lỗi', 'Error'), tr('Lượt', 'Credit')]}>
        {operations.map(item => <tr key={item.id}><td>{item.id}</td><td>{badge(item.phase)}</td>
          <td>{item.outcome ?? '—'}</td><td>{item.credit ? status[item.credit] : '—'}</td></tr>)}</Table>}
      <button className="button subtle" onClick={() => setAction({
        title: tr('Thêm ghi chú hỗ trợ', 'Add support note'), path: 'batches/' + batch.id + '/note',
        summary: <p>{tr('Ghi trạng thái và mã hỗ trợ cần bàn giao.', 'Record the status and support reference.')}</p>,
      })}>{tr('Thêm ghi chú', 'Add note')}</button>
      <ul className="admin-events">{notes.map((note, index) => <li key={index}>{date(note.created_at)} · {note.actor ?? '—'}<br/>{note.detail}</li>)}</ul>
    </>
  }
  if (!role) return <main className="admin-denied card stack">
    <h1>{tr('Quản trị LENEP', 'LENEP admin')}</h1>
    <p>{tr('Tài khoản không có quyền quản trị.', 'This account has no admin access.')}</p>
    <a className="button subtle" href="/">{tr('Về LENEP', 'Back to LENEP')}</a>
  </main>

  const list = data && 'items' in data ? data : undefined
  const overview = data && 'counts' in data ? data : undefined
  return <div className="admin-shell">
    <nav className="admin-nav" aria-label={tr('Điều hướng quản trị', 'Admin navigation')}>
      <div className="admin-nav-head">
        <div className="admin-nav-title">
          <a href="/" aria-label="LENEP" className="admin-brand"><Brand size={32}/></a>
          <div className="admin-role-label"><ShieldCheck size={16} aria-hidden="true"/>{roleLabel[role]}</div>
        </div>
        <div className="admin-mobile-actions">
          <a href="/" className="button subtle">{tr('Về LENEP', 'Back')}</a>
          <button className="button subtle" aria-label={tr('Đăng xuất', 'Sign out')} onClick={() => void run(logout)}><LogOut size={16}/></button>
        </div>
      </div>
      <div className="admin-nav-tabs">
        {([['overview', LayoutGrid], ['orders', CreditCard], ['accounts', Users], ['batches', Files], ['audit', ClipboardList]] as const)
          .map(([value, Icon]) => <button className="admin-nav-item" key={value} aria-current={tab === value ? 'page' : undefined}
            onClick={() => navigate(value)}><Icon size={17}/>{name[value]}</button>)}
      </div>
    </nav>
    <main className="admin-main">
      <header className="admin-top">
        <form className="admin-search" onSubmit={searchEverywhere}><label className="sr-only" htmlFor="admin-global">{tr('Tìm nhanh', 'Quick search')}</label>
          <input id="admin-global" value={global} onChange={event => setGlobal(event.target.value)} placeholder={tr('Mã đơn, email, mã lô', 'Order code, email, batch ID')}/>
          <button className="button subtle" aria-label={tr('Tìm nhanh', 'Quick search')}><Search size={17}/></button></form>
        <div className="admin-top-actions">
          <a href="/" className="button subtle">{tr('Về LENEP', 'Back to LENEP')}</a>
          <button className="button subtle" onClick={() => void run(logout)}><LogOut size={16}/>{tr('Đăng xuất', 'Sign out')}</button>
        </div>
      </header>
      {error && <div className="notice error" role="alert">{error}</div>}
      {notice && <div className="notice success" role="status">{notice}</div>}
      <div className={'admin-content' + (detail ? ' has-detail' : '')}>
        <section className="admin-work stack">
          <div className="admin-heading"><div><p>{tr('Quản trị LENEP', 'LENEP administration')}</p><h1>{name[tab]}</h1></div></div>
          {tab === 'overview' && overview && <>
            <div className="admin-metrics">
              <div className="admin-paid-metric">
                <button onClick={() => navigate('orders', { state: 'paid', from: overview.counts.from_day ?? '' })}>
                  <CheckCheck aria-hidden="true"/><span>{tr('Đơn đã thanh toán', 'Paid orders')}</span><strong>{overview.counts.paid}</strong>
                </button>
                <select aria-label={tr('Khoảng thời gian của đơn đã thanh toán', 'Paid orders date range')} value={days}
                  onChange={event => setDays(event.target.value)}>
                  {[1, 7, 30].map(day => <option key={day} value={day}>{day} {tr('ngày qua', day === 1 ? 'day' : 'days')}</option>)}
                </select>
              </div>
              <button onClick={() => navigate('orders', { state: 'review' })}><ReceiptText aria-hidden="true"/><span>{tr('Đơn cần đối soát', 'Orders to reconcile')}</span><strong>{overview.counts.review}</strong></button>
              <button onClick={() => navigate('batches', { state: 'paused' })}><Pause aria-hidden="true"/><span>{tr('Lô tạm dừng', 'Paused batches')}</span><strong>{overview.counts.paused}</strong></button>
              <div><Clock3 aria-hidden="true"/><span>{tr('Thao tác chờ lâu nhất', 'Oldest pending operation')}</span><strong className="admin-time">{date(overview.counts.oldest)}</strong></div>
            </div>
            <div className="card admin-card stack"><h2 className="admin-queue-title"><ListChecks aria-hidden="true"/>{tr('Cần xử lý', 'Needs attention')}</h2>
              {!overview.orders.length && !overview.batches.length && <p className="admin-empty"><CircleCheck aria-hidden="true"/>{tr('Chưa có mục cần xử lý.', 'No items need attention.')}</p>}
              {!!(overview.orders.length || overview.batches.length) && <Table headers={[tr('Mã', 'Reference'), tr('Vấn đề', 'Issue'), tr('Từ lúc', 'Since')]}>
                {overview.orders.map(item => <tr key={item.code}><td><button className="link-button" onClick={() => show('orders', String(item.code))}>#{item.code}</button></td>
                  <td>{badge(item.state)}</td><td>{date(item.since)}</td></tr>)}
                {overview.batches.map(item => <tr key={item.id}><td><button className="link-button" onClick={() => show('batches', item.id)}>{tr('Xem lô', 'Batch')} · {item.id.slice(0, 8)}</button></td>
                  <td>{badge('paused')}</td><td>{date(item.since)}</td></tr>)}</Table>}
            </div>
          </>}
          {tab !== 'overview' && <div className="card admin-card stack">
            <form className="admin-form-grid" onSubmit={event => { event.preventDefault(); setFilter({ ...filter, q: query.trim().replace(/^#/, ''), page: 1 }) }}>
              <label>{tr('Tìm trong danh sách', 'Search this list')}<input value={query} onChange={event => setQuery(event.target.value)}/></label>
              {(tab === 'orders' || tab === 'batches') && <label>{tr('Trạng thái', 'Status')}<select value={filter.state} onChange={event =>
                setFilter({ ...filter, state: event.target.value, page: 1 })}>
                <option value="">{tr('Tất cả', 'All')}</option>
                {(tab === 'orders' ? ['creating','pending','paid','cancelled','expired','review','refunded'] : ['paused','started','draft'])
                  .map(value => <option key={value} value={value}>{status[value]}</option>)}</select></label>}
              {(tab === 'orders' || tab === 'audit') && <>
                <label>{tr('Từ ngày', 'From')}<input type="date" value={filter.from} onChange={event =>
                  setFilter({ ...filter, from: event.target.value, page: 1 })}/></label>
                <label>{tr('Đến ngày', 'To')}<input type="date" value={filter.to} onChange={event =>
                  setFilter({ ...filter, to: event.target.value, page: 1 })}/></label>
              </>}
              {tab === 'audit' && <label>{tr('Người thực hiện', 'Actor')}<input value={filter.actor} onChange={event =>
                setFilter({ ...filter, actor: event.target.value, page: 1 })}/></label>}
              <button className="button primary">{tr('Tìm', 'Search')}</button>
            </form>
            {list && <>{listContent(list)}
              <div className="auth-actions">
                <button className="button subtle" disabled={list.page < 2} onClick={() => setFilter({ ...filter, page: list.page - 1 })}>
                  <ArrowLeft size={16}/>{tr('Trang trước', 'Previous')}</button>
                <span>{tr('Trang', 'Page')} {list.page}</span>
                <button className="button subtle" disabled={!list.more} onClick={() => setFilter({ ...filter, page: list.page + 1 })}>
                  {tr('Trang sau', 'Next')}<ArrowRight size={16}/></button>
              </div></>}
          </div>}
          {!data && !error && <p role="status">{tr('Đang tải…', 'Loading…')}</p>}
        </section>
        {detail && <aside ref={detailPane} className="card admin-card admin-detail stack" aria-label={tr('Chi tiết', 'Details')}>
          <div className="auth-actions">
            {detailHistory.length > 0 && (
              <button type="button" className="button subtle" onClick={backDetail} disabled={busy}>
                <ArrowLeft size={16}/>{tr('Quay lại', 'Back')}
              </button>
            )}
            <button type="button" className="button subtle admin-close" onClick={closeDetail} disabled={busy}>
              {detailHistory.length > 0 ? tr('Đóng chi tiết', 'Close') : <><ArrowLeft size={16}/>{tr('Đóng chi tiết', 'Close details')}</>}
            </button>
          </div>
          {details()}
          {action && <ConfirmAction key={action.path + JSON.stringify(action.payload)} action={action} busy={busy} tr={tr}
            cancel={() => setAction(undefined)} send={payload => void run(async () => {
              await api(apiPath + action.path, lang, detail.kind === 'batches' ? { ...payload, note: (payload as {reason: string}).reason } : payload)
              await open(detail.kind, detailId); setFilter({ ...filter })
              setNotice(tr('Đã ghi nhận thao tác.', 'Action recorded.'))
            })}/>}
        </aside>}
      </div>
    </main>
  </div>
}
