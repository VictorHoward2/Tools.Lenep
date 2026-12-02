import { useEffect, useEffectEvent, useState } from 'react'
import { api } from './api.ts'
import type { Translate } from './field-editor.tsx'
import type { Language } from '../core/words.ts'

type PlanOption = { amount: number; days: number; quota: number; currency: 'VND' }
type Order = { id: string; code: number; amount: number; state: string; checkout: string | null;
  created: string; paid: string | null; expires: string; days: number; quota: number }
type Plans = { premium: PlanOption | null; packages?: PlanOption[]; pilot: boolean; checkout: boolean
  policies: { terms: string; privacy: string; refund: string; seller: string; support: string } }
type Account = { premium: boolean; pilot: boolean; expires: string | null; account: string | null; support: string;
  current: { starts: string; ends: string; quota: number; used: number; reserved: number } | null; orders: Order[] }

export function BillingPanel({ lang, tr, signedIn, returned, refresh, signIn }: {
  lang: Language; tr: Translate; signedIn: boolean; returned: string; refresh: () => Promise<void>; signIn: () => void
}) {
  const [plans, setPlans] = useState<Plans>()
  const [account, setAccount] = useState<Account>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(returned === 'plans' ? '' : returned)
  const [tierIndex, setTierIndex] = useState<number | null>(null)
  const [agree, setAgree] = useState(false)
  const date = (value: string) => new Date(value).toLocaleString(lang)
  const money = (amount: number) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en', { style: 'currency', currency: 'VND' }).format(amount)
  const status: Record<string, string> = {
    creating: tr('Đang xác minh', 'Verifying'), pending: tr('Chờ thanh toán', 'Awaiting payment'),
    paid: tr('Đã thanh toán', 'Paid'), cancelled: tr('Đã hủy', 'Cancelled'), expired: tr('Hết hạn', 'Expired'),
    review: tr('Cần đối soát', 'Needs review'), refunded: tr('Đã hoàn tiền', 'Refunded'),
  }
  async function run(action: () => Promise<void>) {
    setBusy(true); setError('')
    try { await action() }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { setBusy(false) }
  }
  async function loadAccount() {
    if (!signedIn) return
    const result = await api<Account>('billing', lang)
    setAccount(result)
    await refresh()
  }
  const initialize = useEffectEvent(async () => {
    await run(async () => {
      setPlans(await api<Plans>('billing/plans', lang))
      if (signedIn && selected && /^[0-9a-f-]{36}$/.test(selected)) {
        try { await api('billing/orders/' + selected + '/check', lang, {}) }
        catch { /* The account's order history still loads. */ }
      }
      await loadAccount()
    })
  })
  useEffect(() => { void initialize() }, [signedIn, lang])
  const waiting = !!account?.orders.some(order => order.id === selected && ['creating', 'pending'].includes(order.state))
  const poll = useEffectEvent(() => { void loadAccount().catch(() => {}) })
  useEffect(() => {
    if (!waiting) return
    const timer = window.setInterval(() => { poll() }, 7000)
    return () => window.clearInterval(timer)
  }, [waiting])

  const packages = plans?.packages?.length ? plans.packages : plans?.premium ? [plans.premium] : []
  const activeIndex = tierIndex !== null && tierIndex < packages.length
    ? tierIndex
    : packages.length === 1 ? 0 : null
  const chosenPlan = activeIndex !== null ? packages[activeIndex] ?? null : null
  const baseDailyRate = packages[0] ? packages[0].amount / packages[0].days : 0
  const prioritizeAccount = !!(account && (account.premium || account.orders.some(order => ['creating', 'pending', 'review'].includes(order.state))))

  function describePackage(item: PlanOption, idx: number) {
    const name = item.days <= 31
      ? tr('Premium Tháng', 'Monthly')
      : item.days <= 185
        ? tr('Premium 6 Tháng', '6-Month')
        : tr('Premium Năm', 'Annual')
    const dailyRate = item.amount / item.days
    const savePct = idx > 0 && baseDailyRate > 0 ? Math.round((1 - dailyRate / baseDailyRate) * 100) : 0
    const badge = item.days > 31 && item.days <= 185
      ? tr('Phổ biến', 'Popular')
      : savePct >= 10
        ? tr(`Tiết kiệm ${savePct}%`, `Save ${savePct}%`)
        : ''
    return { name, badge, perDoc: Math.round(item.amount / item.quota) }
  }

  const accountSections = account && <>
    <section className="card billing-card stack">
      <h2>{tr('Gói của tôi', 'My plan')}</h2>
      <strong>{account.premium ? 'Premium' : tr('Miễn phí', 'Free')}</strong>
      {account.expires && !account.pilot && <p>{account.premium ? tr('Hết hạn', 'Expires') : tr('Kỳ trước kết thúc', 'Previous term ended')} · {date(account.expires)}</p>}
      {account.pilot && <p>{tr('Đang dùng Premium miễn phí trong giai đoạn thử.', 'Free Premium access is active during testing.')}</p>}
      {account.current && !account.pilot && <p>{tr('Kỳ hiện tại', 'Current term')} · {date(account.current.ends)}<br/>
        {account.current.used} {tr('đã dùng', 'used')} · {account.current.reserved} {tr('đang giữ', 'reserved')} · {
          account.current.quota - account.current.used - account.current.reserved} {tr('còn lại', 'remaining')}</p>}
      {account.support && <a href={'mailto:' + account.support}>{tr('Hỗ trợ thanh toán', 'Billing support')}</a>}
    </section>
    <section className="card billing-card stack">
      <h2>{tr('Lịch sử đơn hàng', 'Order history')}</h2>
      {!account.orders.length && <p>{tr('Chưa có đơn hàng.', 'No orders yet.')}</p>}
      {account.orders.map(order => <div key={order.id} className={'billing-order' + (selected === order.id ? ' billing-order-selected' : '')}>
        <div><strong>#{order.code} · {money(order.amount)}</strong>
          <p>{status[order.state] ?? order.state} · {date(order.created)}</p></div>
        <div className="auth-actions">
          {order.checkout && <a className="button primary" href={order.checkout}>{tr('Mở thanh toán', 'Open checkout')}</a>}
          {['creating', 'pending', 'review', 'expired', 'cancelled'].includes(order.state) &&
            <button className="button subtle" disabled={busy} onClick={() => void run(async () => {
              setSelected(order.id)
              await api('billing/orders/' + order.id + '/check', lang, {})
              await loadAccount()
            })}>{tr('Kiểm tra trạng thái', 'Check status')}</button>}
        </div>
      </div>)}
    </section>
  </>

  return <div className="stack">
    {error && <div className="notice error" role="alert">{error}</div>}
    {prioritizeAccount && accountSections}
    {plans?.pilot && (
      <div className="notice billing-pilot-bar">
        <span>
          {tr(
            'Đang mở dùng thử miễn phí toàn bộ tính năng Premium · Bảng giá bên dưới áp dụng khi mở bán chính thức.',
            'Free Premium access is currently active for all accounts · Plans below apply once commercial checkout opens.',
          )}
        </span>
        {!signedIn && (
          <button className="button primary" onClick={signIn}>{tr('Dùng thử Premium', 'Try Premium free')}</button>
        )}
      </div>
    )}
    <div className="billing-grid">
      <section className="card billing-card billing-tier-card">
        <div className="billing-card-head">
          <h2>{tr('Khởi đầu', 'Starter')}</h2>
          <span className="billing-badge subtle-badge">{tr('Miễn phí', 'Free')}</span>
        </div>
        <div className="billing-price">
          <strong>{money(0)}</strong>
          <span>/ {tr('mãi mãi', 'forever')}</span>
        </div>
        <div className="billing-quota-box">
          <strong>{tr('Từng tài liệu', 'Single documents')}</strong>
          <small>{tr('Đánh dấu, tính công thức & tạo bản sao từng tệp', 'Mark templates, calculate & save individual copies')}</small>
        </div>
        <ul>
          <li>{tr('Tạo và quản lý mẫu Google Docs', 'Create & manage Google Docs templates')}</li>
          <li>{tr('Xem trước Trước / Sau chuẩn xác', 'Accurate Before / After preview')}</li>
        </ul>
      </section>

      {packages.map((item, idx) => {
        const { name, badge, perDoc } = describePackage(item, idx)
        const selectedTier = !!plans?.checkout && idx === activeIndex
        const featured = item.days > 31 && item.days <= 185
        return (
          <section
            key={`${item.amount}-${item.days}-${item.quota}`}
            className={
              'card billing-card billing-tier-card' +
              (featured ? ' is-featured' : '') +
              (selectedTier ? ' is-selected' : '')
            }
          >
            <div className="billing-card-head">
              <h2>{name}</h2>
              {selectedTier
                ? <span className="billing-badge selected-badge">✓ {tr('Đang chọn', 'Selected')}</span>
                : badge && <span className={'billing-badge' + (featured ? ' accent' : '')}>{badge}</span>}
            </div>
            <div className="billing-price">
              <strong>{money(item.amount)}</strong>
              <span>/ {item.days} {tr('ngày', 'days')}</span>
            </div>
            <div className="billing-quota-box">
              <strong>
                {new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en').format(item.quota)} {tr('lượt xuất', 'exports')}
              </strong>
              <small>
                {tr(`Dùng trong suốt ${item.days} ngày (tính cả kỳ, ~${money(perDoc)}/lượt)`,
                  `Total across the ${item.days}-day term (~${money(perDoc)}/doc)`)}
              </small>
            </div>
            <ul>
              <li>{tr('Gợi ý đánh dấu & xuất hàng loạt bảng, CSV, Sheets (tối đa 100 dòng/lô)',
                'Auto mark suggestions & batch export: tables, CSV, Sheets (up to 100 rows/batch)')}</li>
            </ul>
            {plans?.checkout && (
              <button
                type="button"
                className={'button ' + (selectedTier ? 'primary' : 'subtle')}
                aria-pressed={selectedTier}
                onClick={() => setTierIndex(idx)}
              >
                {selectedTier ? `✓ ${tr('Đang chọn gói này', 'Selected')}` : tr('Chọn gói này', 'Select plan')}
              </button>
            )}
          </section>
        )
      })}
    </div>

    <p className="billing-shared-note">
      {tr('Mọi gói trả phí đều mở khóa gợi ý đánh dấu tự động, xuất hàng loạt bảng / CSV / Google Sheets, giữ số thứ tự an toàn và dùng theo tổng lượt trong suốt thời hạn gói.',
        'Every paid plan includes automatic mark suggestions, batch export from tables / CSV / Google Sheets, atomic numbering, and total quota across the full term.')}
    </p>

    {plans?.checkout && !chosenPlan && (
      <section className="card billing-card billing-checkout-bar">
        <p className="muted" style={{ margin: 0 }}>
          {tr('Chọn một gói trả phí ở trên để xác nhận điều khoản và thanh toán nhanh qua VietQR.',
            'Select a paid plan above to review terms and pay via VietQR.')}
        </p>
      </section>
    )}

    {plans?.checkout && chosenPlan && (
      <section className="card billing-card billing-checkout-bar">
        <div className="stack" style={{ gap: 8 }}>
          <strong>
            {tr('Gói đang chọn:', 'Selected plan:')}{' '}
            {describePackage(chosenPlan, activeIndex ?? 0).name} · {money(chosenPlan.amount)} / {chosenPlan.days} {tr('ngày', 'days')} ({new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en').format(chosenPlan.quota)} {tr('lượt suốt kỳ', 'exports total')})
          </strong>
          <small className="muted">
            {tr('Trả trước, chủ động gia hạn. Kỳ mới nối tiếp ngày hết hạn nếu gói vẫn còn hạn.',
              'Prepaid with manual renewal. Renewals extend from your current expiration date if still active.')}
          </small>
          {plans.policies.seller && <small className="muted">{tr('Đơn vị bán', 'Seller')} · {plans.policies.seller}</small>}
          <div className="auth-actions">
            {[[plans.policies.terms, tr('Điều khoản', 'Terms')], [plans.policies.privacy, tr('Riêng tư', 'Privacy')],
              [plans.policies.refund, tr('Hoàn tiền', 'Refund policy')]].map(([url, label]) => url &&
                <a key={label} href={url} target="_blank" rel="noreferrer">{label}</a>)}
          </div>
          {signedIn ? (
            <>
              {account?.account && <small>{tr('Tài khoản nhận gói', 'Account receiving access')} · {account.account}</small>}
              <label className="match-choice">
                <input type="checkbox" checked={agree} onChange={event => setAgree(event.target.checked)} />
                <span>
                  {tr('Tôi đồng ý với điều khoản và xác nhận mua gói đã chọn cho tài khoản này.',
                    'I accept the terms and confirm this purchase for this account.')}
                </span>
              </label>
              <div>
                <button className="button primary" disabled={busy || !agree} onClick={() => void run(async () => {
                  const result = await api<Order>('billing/orders', lang, { ...chosenPlan, consent: agree })
                  setSelected(result.id)
                  setAgree(false)
                  if (result.checkout && result.amount === chosenPlan.amount && result.days === chosenPlan.days &&
                    result.quota === chosenPlan.quota) window.location.assign(result.checkout)
                  else await loadAccount()
                })}>{account?.premium ? tr('Gia hạn gói đã chọn', 'Renew selected plan') : tr('Mua gói đã chọn', 'Buy selected plan')}</button>
              </div>
            </>
          ) : (
            <div><button className="button primary" onClick={signIn}>{tr('Đăng nhập để mua', 'Sign in to buy')}</button></div>
          )}
        </div>
      </section>
    )}

    {!plans?.pilot && !plans?.checkout && plans && (
      <p className="muted">{tr('Thanh toán trực tuyến đang tạm đóng. Bạn vẫn có thể xem trước bảng giá các gói bên trên.', 'Online checkout is currently closed. You can review the upcoming package pricing above.')}</p>
    )}
    {!prioritizeAccount && accountSections}
  </div>
}
