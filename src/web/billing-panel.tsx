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
  const [tierIndex, setTierIndex] = useState(0)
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
  const chosenPlan = packages[tierIndex] ?? packages[0] ?? null

  return <div className="stack">
    {error && <div className="notice error" role="alert">{error}</div>}
    <div className="billing-plans">
      <section className="card billing-card stack">
        <h2>{tr('Miễn phí', 'Free')}</h2>
        <strong>{money(0)}</strong>
        <ul><li>{tr('Tạo và quản lý mẫu Google Docs', 'Create and manage Google Docs templates')}</li>
          <li>{tr('Xem trước và lưu từng tài liệu', 'Preview and save individual documents')}</li></ul>
      </section>
      <section className="card billing-card stack">
        <h2>Premium</h2>
        {plans?.pilot ? <strong>{tr('Miễn phí trong giai đoạn thử', 'Free during testing')}</strong> : chosenPlan &&
          <strong>{money(chosenPlan.amount)} / {chosenPlan.days} {tr('ngày', 'days')}</strong>}
        <ul><li>{tr('Gợi ý vùng đánh dấu', 'Suggested document marks')}</li>
          <li>{tr('Xuất hàng loạt từ bảng LENEP, Google Sheets và CSV', 'Batch export from LENEP tables, Google Sheets and CSV')}</li></ul>
        {!!packages.length && <div className="billing-tiers" role={plans?.checkout ? 'radiogroup' : undefined}
          aria-label={tr('Các gói Premium', 'Premium packages')}>
          {packages.map((item, idx) => {
            const label = `${money(item.amount)} / ${item.days} ${tr('ngày', 'days')}`
            const quotaLabel = `${new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en').format(item.quota)} ${tr('lượt xuất thành công', 'successful exports')}`
            return plans?.checkout ? (
              <label key={`${item.amount}-${item.days}-${item.quota}`} className="billing-tier">
                <input type="radio" name="lenep-premium-tier" checked={idx === (tierIndex < packages.length ? tierIndex : 0)}
                  onChange={() => setTierIndex(idx)} />
                <span><strong>{label}</strong><small>{quotaLabel}</small></span>
              </label>
            ) : (
              <div key={`${item.amount}-${item.days}-${item.quota}`} className="billing-tier">
                <span><strong>{label}</strong><small>{quotaLabel}</small></span>
              </div>
            )
          })}
        </div>}
        {plans?.policies.seller && <small>{tr('Đơn vị bán', 'Seller')} · {plans.policies.seller}</small>}
        {plans && <div className="auth-actions">
          {[[plans.policies.terms, tr('Điều khoản', 'Terms')], [plans.policies.privacy, tr('Riêng tư', 'Privacy')],
            [plans.policies.refund, tr('Hoàn tiền', 'Refund policy')]].map(([url, label]) => url &&
              <a key={label} href={url} target="_blank" rel="noreferrer">{label}</a>)}
        </div>}
        {plans?.pilot ? <>
          <p>{tr('Premium tự bật cho mọi tài khoản LENEP trong giai đoạn thử.', 'Premium is automatically enabled for every LENEP account during testing.')}</p>
          {!signedIn && <button className="button primary" onClick={signIn}>{tr('Đăng nhập để dùng Premium', 'Sign in to use Premium')}</button>}
        </> : plans?.checkout && chosenPlan ? <>
          <p>{tr('Trả trước, chủ động gia hạn. Mỗi kỳ bắt đầu sau khi kỳ hiện tại kết thúc hoặc từ lúc xác nhận nếu gói đã hết hạn.',
            'Prepaid with manual renewal. A term begins when the current term ends or when payment is confirmed if access expired.')}</p>
          {signedIn ? <>
            {account?.account && <small>{tr('Tài khoản nhận gói', 'Account receiving access')} · {account.account}</small>}
            <label className="match-choice"><input type="checkbox" checked={agree} onChange={event => setAgree(event.target.checked)}/>
              {tr('Tôi đồng ý với điều khoản và xác nhận mua gói đã chọn cho tài khoản này.', 'I accept the terms and confirm this purchase for this account.')}</label>
            <button className="button primary" disabled={busy || !agree} onClick={() => void run(async () => {
              const result = await api<Order>('billing/orders', lang, { ...chosenPlan, consent: agree })
              setSelected(result.id)
              setAgree(false)
              if (result.checkout && result.amount === chosenPlan.amount && result.days === chosenPlan.days &&
                result.quota === chosenPlan.quota) window.location.assign(result.checkout)
              else await loadAccount()
            })}>{account?.premium ? tr('Gia hạn Premium', 'Renew Premium') : tr('Mua Premium', 'Buy Premium')}</button>
          </> : <button className="button primary" onClick={signIn}>{tr('Đăng nhập để mua', 'Sign in to buy')}</button>}
        </> : plans && <small>{tr('Thanh toán trực tuyến chưa mở.', 'Online checkout is currently unavailable.')}</small>}
      </section>
    </div>
    {account && <>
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
    </>}
  </div>
}
