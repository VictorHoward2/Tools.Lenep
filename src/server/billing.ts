import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import nodemailer from 'nodemailer'
import { InputError } from '../core/docs.ts'
import type { auth } from './auth.ts'
import { auditAdmin, checkAdmin } from './admin-access.ts'
import type { AdminIdentity } from './admin-access.ts'
import { row, tx } from './db.ts'
import type { Database, Query } from './db.ts'
import { uuid } from './documents.ts'
import { grantPeriod, subscription } from './entitlements.ts'
import { paymentProvider } from './payos.ts'
import type { PaymentLink, PaymentProvider } from './payos.ts'
import { premiumPilotOpen, webOrigin } from './settings.ts'

type State = 'creating' | 'pending' | 'paid' | 'cancelled' | 'expired' | 'review' | 'refunded'
export type Order = {
  id: string; user_id: string; order_code: number; amount: number; term_days: number; quota: number; state: State
  provider_id: string | null; checkout_url: string | null; expires_at: Date; paid_at: Date | null; sent_at: Date | null; created_at: Date
}
const select = 'SELECT * FROM billing_orders'
const mailer = process.env.SMTP_URL && process.env.SMTP_FROM ? nodemailer.createTransport(process.env.SMTP_URL) : undefined

export type PlanOption = { amount: number; days: number; quota: number; currency: 'VND' }

function validPlan(amount: number, days: number, quota: number): PlanOption | null {
  if (!Number.isInteger(amount) || amount < 1 || amount > 2_000_000_000 ||
    !Number.isInteger(days) || days < 1 || days > 366 || !Number.isInteger(quota) || quota < 1 || quota > 1_000_000) return null
  return { amount, days, quota, currency: 'VND' }
}

export function parsePlanOptions(rawPlans = process.env.LENEP_PREMIUM_PLANS,
  single: { amount?: string; days?: string; quota?: string } = {
    amount: process.env.LENEP_PREMIUM_PRICE_VND,
    days: process.env.LENEP_PREMIUM_TERM_DAYS,
    quota: process.env.LENEP_PREMIUM_QUOTA,
  }): PlanOption[] {
  const list: PlanOption[] = []
  const seen = new Set<string>()
  for (const part of (rawPlans ?? '').split(/[\n,;]+/).map(s => s.trim()).filter(Boolean)) {
    const [a, d, q] = part.split(':').map(Number)
    const option = validPlan(a, d, q)
    if (option) {
      const key = `${option.amount}:${option.days}:${option.quota}`
      if (!seen.has(key)) { seen.add(key); list.push(option) }
    }
  }
  if (list.length) return list
  const fallback = validPlan(Number(single.amount), Number(single.days), Number(single.quota))
  return fallback ? [fallback] : []
}

function price() {
  return parsePlanOptions()[0] ?? null
}

function policies() {
  function url(name: string) {
    try {
      const value = new URL(process.env[name] ?? '')
      return value.protocol === 'https:' && !value.username && !value.password ? value.href : ''
    } catch { return '' }
  }
  return { terms: url('LENEP_TERMS_URL'), privacy: url('LENEP_PRIVACY_URL'), refund: url('LENEP_REFUND_URL'),
    seller: process.env.LENEP_SELLER_NAME?.trim() ?? '', support: process.env.LENEP_SUPPORT_EMAIL?.trim() ?? '' }
}

function checkoutEnabled(provider?: PaymentProvider) {
  return !premiumPilotOpen() && !!provider && process.env.LENEP_CHECKOUT_ENABLED === '1' && Object.values(policies()).every(Boolean)
}

function safeLink(raw?: string) {
  try {
    const link = new URL(raw ?? '')
    if (link.origin === 'https://pay.payos.vn' && link.pathname.startsWith('/web/') && !link.username && !link.password) return link.href
  } catch { /* Invalid links are omitted. */ }
  return null
}

function display(order: Order) {
  return { id: order.id, code: order.order_code, amount: order.amount, days: order.term_days, quota: order.quota, state: order.state,
    checkout: order.state === 'pending' && order.expires_at > new Date() ? order.checkout_url : null,
    created: order.created_at, paid: order.paid_at, expires: order.expires_at }
}

async function audit(db: Query, order: Order, action: string, detail: string) {
  await db.query('INSERT INTO billing_audit(user_id,order_id,action,detail) VALUES($1,$2,$3,$4)',
    [order.user_id, order.id, action, detail])
}

type Operator = { actor?: AdminIdentity; note: string; expected?: string }
export async function reconcilePayment(db: Database, orderId: string, link: PaymentLink, acceptLate = false, operator?: Operator) {
  return tx(db, async client => {
    if (operator?.actor) await checkAdmin(client, operator.actor, ['owner', 'finance'], true, true)
    const owner = await row<{ user_id: string }>(client, 'SELECT user_id FROM billing_orders WHERE id=$1', [orderId])
    if (!owner) return undefined
    await client.query('SELECT id FROM app_users WHERE id=$1 FOR UPDATE', [owner.user_id])
    const order = await row<Order>(client, select + ' WHERE id=$1 FOR UPDATE', [orderId])
    if (!order || order.state === 'paid' || order.state === 'refunded') return order
    if (operator?.expected && order.state !== operator.expected) {
      throw new InputError('Đơn đã đổi. Mở lại trước khi xác nhận.', 'The order changed. Reopen it first.')
    }
    const matching = link.orderCode === order.order_code && link.amount === order.amount &&
      (!link.currency || link.currency === 'VND') && typeof link.id === 'string' && !!link.id &&
      (!order.provider_id || order.provider_id === link.id)
    const full = link.status === 'PAID' && link.amountPaid === order.amount && link.amountRemaining === 0
    const late = order.state === 'cancelled' ||
      (link.settledAt ? link.settledAt > order.expires_at : order.state === 'expired' || order.expires_at <= new Date())
    let state: State = order.state
    let period: string | undefined
    if (!matching || link.status === 'PAID' && (!full || !acceptLate && (late || order.state === 'review'))) state = 'review'
    else if (full) {
      period = await grantPeriod(client, order.user_id, order.term_days, order.quota, order.id)
      state = 'paid'
    } else if (order.state !== 'review') {
      if (link.amountPaid > 0) state = 'review'
      else if (link.status === 'CANCELLED') state = 'cancelled'
      else if (late || link.status === 'EXPIRED') state = 'expired'
      else if (link.status === 'PENDING') state = 'pending'
    }
    if (operator && state === 'paid') await auditAdmin(client, {
      user: order.user_id, actor: operator.actor?.id, order: order.id, kind: 'order', key: String(order.order_code),
      action: 'operator_accepted', detail: operator.note, before: { state: order.state }, after: { state, period },
    })
    if (state !== order.state && !operator) await audit(client, order, state, matching ? 'payos:' + link.status : 'payos:order_mismatch')
    return row<Order>(client, `UPDATE billing_orders SET state=$2,provider_id=COALESCE(provider_id,$3),
      checkout_url=COALESCE($4,checkout_url),paid_at=CASE WHEN $2='paid' THEN now() ELSE paid_at END,
      updated_at=now(),check_after=now()+interval '3 minutes' WHERE id=$1 RETURNING *`,
      [order.id, state, matching ? link.id : null, matching ? safeLink(link.url) : null])
  })
}

async function advanceOrder(db: Database, order: Order, provider: PaymentProvider, create = false) {
  if (order.state === 'paid' || order.state === 'refunded') return order
  if (create && order.state === 'creating' && order.expires_at > new Date()) {
    const claim = await db.query("UPDATE billing_orders SET sent_at=now(),check_after=now()+interval '30 seconds' WHERE id=$1 AND state='creating' AND sent_at IS NULL", [order.id])
    if (claim.rowCount) {
      const link = await provider.create({ orderCode: order.order_code, amount: order.amount, expires: order.expires_at, orderId: order.id })
      return (await reconcilePayment(db, order.id, link))!
    }
  }
  const link = await provider.lookup(order.order_code)
  if (link) return (await reconcilePayment(db, order.id, link))!
  // An uncertain create is looked up by the original order code. A second create is never sent for that order.
  return (await row<Order>(db, `UPDATE billing_orders SET state=CASE WHEN state IN ('creating','pending') AND expires_at<=now() THEN 'expired' ELSE state END,
    check_after=now()+interval '3 minutes' WHERE id=$1 RETURNING *`, [order.id]))!
}

export function paymentEvidence(order: Order, link?: PaymentLink) {
  const eligible = !!link && link.status === 'PAID' && link.amountPaid === order.amount && link.amountRemaining === 0 &&
    link.orderCode === order.order_code && link.amount === order.amount && (!link.currency || link.currency === 'VND') &&
    !!link.id && (!order.provider_id || order.provider_id === link.id)
  return { eligible, status: link?.status ?? null, amountPaid: link?.amountPaid ?? null,
    providerId: link?.id ?? null, settledAt: link?.settledAt ?? null }
}

export async function manualPaymentReview(db: Database, code: number, action: 'accept' | 'refund', note: string,
  options: { provider?: PaymentProvider; actor?: AdminIdentity; reference?: string; expected?: string } = {}) {
  const order = await row<Order>(db, select + ' WHERE order_code=$1', [code])
  if (!order) throw new InputError('Không tìm thấy đơn hàng.', 'Order not found.')
  if (action === 'accept') {
    if (order.state === 'paid') return
    if (options.expected && order.state !== options.expected) throw new InputError('Đơn đã đổi. Mở lại trước khi xác nhận.', 'The order changed. Reopen it first.')
    const link = await (options.provider ?? paymentProvider())?.lookup(code)
    if (!link || !paymentEvidence(order, link).eligible) throw new InputError(
      'Cổng thanh toán chưa xác nhận đủ tiền và đúng đơn.', 'The gateway has not confirmed the matching order and full amount.')
    const result = await reconcilePayment(db, order.id, link, true, { actor: options.actor, note, expected: options.expected })
    if (result?.state !== 'paid') throw new InputError('Đơn không thể cấp quyền.', 'The order cannot grant access.')
  } else {
    await tx(db, async client => {
      if (options.actor) await checkAdmin(client, options.actor, ['owner', 'finance'], true, true)
      await client.query('SELECT id FROM app_users WHERE id=$1 FOR UPDATE', [order.user_id])
      const current = await row<Order>(client, select + ' WHERE id=$1 FOR UPDATE', [order.id])
      if (current?.state === 'refunded') return
      if (!current || !['paid', 'review'].includes(current.state) || options.expected && current.state !== options.expected) {
        throw new InputError('Đơn đã đổi hoặc chưa thể ghi nhận hoàn tiền.', 'The order changed or cannot be marked as refunded.')
      }
      const period = await row<{ id: string }>(client, 'UPDATE premium_periods SET revoked_at=now() WHERE order_id=$1 AND revoked_at IS NULL RETURNING id', [current.id])
      await client.query("UPDATE billing_orders SET state='refunded',updated_at=now() WHERE id=$1", [current.id])
      await auditAdmin(client, { user: current.user_id, actor: options.actor?.id, order: current.id, kind: 'order', key: String(code),
        action: 'operator_refunded', detail: note, before: { state: current.state },
        after: { state: 'refunded', period: period?.id, reference: options.reference } })
    })
  }
}

export function publicPlans(provider = paymentProvider()) {
  const packages = parsePlanOptions()
  return {
    premium: packages[0] ?? null,
    packages,
    pilot: premiumPilotOpen(),
    checkout: checkoutEnabled(provider),
    policies: policies(),
  }
}

export function billingRoutes(db: Database, app: FastifyInstance, requireUser: ReturnType<typeof auth>['requireUser'],
  provider = paymentProvider()) {
  app.get('/api/billing/plans', async () => publicPlans(provider))
  app.get('/api/billing', async request => {
    const user = await requireUser(request)
    const orders = await db.query<Order>(select + ' WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50', [user.id])
    return { ...await subscription(db, user.id), orders: orders.rows.map(display), account: user.email,
      support: process.env.LENEP_SUPPORT_EMAIL || '' }
  })
  app.post<{ Body: { amount?: number; days?: number; quota?: number; consent?: boolean } }>('/api/billing/orders', async request => {
    const user = await requireUser(request), plans = parsePlanOptions()
    if (!plans.length || !provider || !checkoutEnabled(provider)) throw new InputError(
      'Chưa mở thanh toán trực tuyến.', 'Online checkout is currently unavailable.')
    const quoted = request.body
    const plan = plans.find(item => item.amount === quoted?.amount && item.days === quoted?.days && item.quota === quoted?.quota)
    if (quoted?.consent !== true || !plan) {
      throw new InputError('Hãy tải lại và xác nhận giá cùng điều khoản hiện hành.', 'Reload and confirm the current price and terms.')
    }
    const order = await tx(db, async client => {
      await client.query('SELECT id FROM app_users WHERE id=$1 FOR UPDATE', [user.id])
      await client.query("UPDATE billing_orders SET state='expired' WHERE user_id=$1 AND state IN ('creating','pending') AND expires_at<=now()", [user.id])
      const existing = await row<Order>(client, select + " WHERE user_id=$1 AND state IN ('creating','pending')", [user.id])
      if (existing) return existing
      return (await row<Order>(client, `INSERT INTO billing_orders(id,user_id,plan,amount,term_days,quota,state,expires_at,consent_terms)
        VALUES($1,$2,'premium',$3,$4,$5,'creating',now()+interval '30 minutes',$6) RETURNING *`,
        [randomUUID(), user.id, plan.amount, plan.days, plan.quota, policies().terms]))!
    })
    if (order.state === 'pending') return display(order)
    try { return display(await advanceOrder(db, order, provider, true)) }
    catch { return display((await row<Order>(db, select + ' WHERE id=$1', [order.id]))!) }
  })
  app.post<{ Params: { id: string } }>('/api/billing/orders/:id/check', async request => {
    const user = await requireUser(request)
    const order = await row<Order>(db, select + ' WHERE id=$1 AND user_id=$2', [uuid(request.params.id), user.id])
    if (!order) throw new InputError('Không tìm thấy đơn của tài khoản này.', 'This order was not found for your account.')
    if (!provider) return display(order)
    const throttle = await db.query(`UPDATE billing_orders SET updated_at=now() WHERE id=$1 AND updated_at<now()-interval '5 seconds'`, [order.id])
    if (!throttle.rowCount) return display(order)
    try { return display(await advanceOrder(db, order, provider)) }
    catch { return display(order) }
  })
  app.post<{ Body: { data?: { orderCode?: number; currency?: string; paymentLinkId?: string }; signature?: string } }>(
    '/api/billing/payos/webhook', { bodyLimit: 32 * 1024 }, async (request, reply) => {
      const body = request.body
      if (!provider || !body?.data || !provider.validWebhook(body.data, body.signature)) return reply.code(401).send({ ok: false })
      const { orderCode, currency, paymentLinkId } = body.data
      if (!Number.isInteger(orderCode) || orderCode! <= 0 || orderCode! > 2_147_483_647 || currency !== 'VND' || typeof paymentLinkId !== 'string') {
        return { ok: true }
      }
      // The provider's signed sample and unknown orders are acknowledged but never trigger an order update.
      const order = await row<Order>(db, select + ' WHERE order_code=$1', [orderCode])
      if (!order || order.state === 'paid' || order.state === 'refunded' || order.provider_id && order.provider_id !== paymentLinkId) return { ok: true }
      try {
        const link = await provider.lookup(order.order_code)
        if (!link || link.id !== paymentLinkId) return reply.code(503).send({ ok: false })
        await reconcilePayment(db, order.id, link)
        return { ok: true }
      } catch { return reply.code(503).send({ ok: false }) }
    })
}

async function sendBillingMail(db: Database) {
  if (!mailer) return
  const message = await row<{ id: string; kind: 'paid' | 'expiry'; email: string; code: number | null; ends_at: Date }>(db, `
    SELECT p.id,k.kind,u.email,o.order_code AS code,p.ends_at FROM premium_periods p
    JOIN app_users u ON u.id=p.user_id LEFT JOIN billing_orders o ON o.id=p.order_id
    CROSS JOIN (VALUES ('paid'),('expiry')) k(kind)
    LEFT JOIN billing_mail m ON m.period_id=p.id AND m.kind=k.kind
    WHERE u.email IS NOT NULL AND p.revoked_at IS NULL AND (m.state IS NULL OR m.state='sending' AND m.next_at<=now())
      AND (k.kind='paid' AND o.state='paid' OR k.kind='expiry' AND p.ends_at>now() AND p.ends_at<=now()+interval '3 days'
        AND NOT EXISTS (SELECT 1 FROM premium_periods n WHERE n.user_id=p.user_id AND n.revoked_at IS NULL AND n.starts_at=p.ends_at))
    ORDER BY p.ends_at LIMIT 1`, [])
  if (!message) return
  const claim = await db.query(`INSERT INTO billing_mail(period_id,kind,state,next_at)
    VALUES($1,$2,'sending',now()+interval '10 minutes')
    ON CONFLICT(period_id,kind) DO UPDATE SET next_at=excluded.next_at WHERE billing_mail.state='sending' AND billing_mail.next_at<=now()`,
    [message.id, message.kind])
  if (!claim.rowCount) return
  const url = new URL('/?billing=plans', webOrigin).href
  const end = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long', timeZone: 'Asia/Ho_Chi_Minh' }).format(message.ends_at)
  await mailer.sendMail({ from: process.env.SMTP_FROM, to: message.email,
    subject: message.kind === 'paid' ? 'LENEP đã xác nhận thanh toán' : 'Gói LENEP Premium sắp hết hạn',
    text: (message.kind === 'paid' ? 'LENEP đã xác nhận đơn ' + message.code + '. ' : '') +
      'Kỳ Premium kết thúc ngày ' + end + ' theo giờ Việt Nam. Xem thông tin gói tại ' + url })
  await db.query("UPDATE billing_mail SET state='sent' WHERE period_id=$1 AND kind=$2", [message.id, message.kind])
}

export function startBillingWorker(db: Database, provider = paymentProvider()) {
  let pending: Promise<void> | undefined
  const timer = setInterval(() => {
    if (pending || !provider && !mailer) return
    pending = (async () => {
      if (provider) {
        const order = await row<Order>(db, `WITH candidate AS (SELECT id FROM billing_orders WHERE
          state IN ('creating','pending','review','expired','cancelled') AND check_after<=now() AND expires_at>now()-interval '1 day'
          ORDER BY check_after FOR UPDATE SKIP LOCKED LIMIT 1)
          UPDATE billing_orders o SET check_after=now()+interval '3 minutes' FROM candidate WHERE o.id=candidate.id RETURNING o.*`, [])
        if (order) {
          try { await advanceOrder(db, order, provider, order.state === 'creating') }
          catch { console.error('LENEP payment reconciliation pending') }
        }
      }
      await sendBillingMail(db)
    })().catch(() => console.error('LENEP billing worker did not complete')).finally(() => { pending = undefined })
  }, 5000)
  timer.unref()
  return async () => { clearInterval(timer); await pending }
}
