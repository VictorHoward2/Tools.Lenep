import { createHash } from 'node:crypto'
import type { PoolClient } from 'pg'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { InputError } from '../core/docs.ts'
import { idFormat } from '../core/fields.ts'
import type { auth } from './auth.ts'
import { AdminError, auditAdmin, checkAdmin, previousAction, roleOf } from './admin-access.ts'
import type { AdminIdentity, AdminRole, AuditEntry } from './admin-access.ts'
import { manualPaymentReview, paymentEvidence } from './billing.ts'
import type { Order } from './billing.ts'
import { row, tx } from './db.ts'
import type { Database } from './db.ts'
import { uuid } from './documents.ts'
import { grantPeriod, subscription } from './entitlements.ts'
import { paymentProvider } from './payos.ts'

type Filters = { q?: string; state?: string; from?: string; to?: string; page?: string; actor?: string }
type User = { id: string; email: string | null; created_at: Date }
type Period = { id: string; order_id: string | null; starts_at: Date; ends_at: Date; quota: number; revoked_at: Date | null }
const pageSize = 25
const financial = ['owner', 'finance'] as const
const roles = ['owner', 'finance', 'support'] as const
const states = ['creating','pending','paid','cancelled','expired','review','refunded']
const emailMask = `CASE WHEN u.email IS NULL THEN NULL ELSE left(u.email,1) || '…@' || split_part(u.email,'@',2) END AS email`
const orderFields = `o.id,o.order_code,o.user_id,o.amount,o.term_days,o.quota,o.state,o.expires_at,o.paid_at,
  o.created_at,o.updated_at,o.provider_id`
const batchFields = `b.id,b.user_id,b.paused,b.updated_at,b.jobs IS NOT NULL AS started,
  (SELECT count(*)::int FROM save_operations s WHERE s.batch_id=b.id) AS total,
  (SELECT count(*)::int FROM save_operations s WHERE s.batch_id=b.id AND s.phase='done') AS done,
  (SELECT count(*)::int FROM save_operations s WHERE s.batch_id=b.id AND s.phase IN ('conflict','verify_manual','void')) AS attention`

function notFound() { return new InputError('Không tìm thấy kết quả.', 'No matching record was found.') }
function invalid() { return new InputError('Kiểm tra dữ liệu và xác nhận thao tác.', 'Review the information and confirm the action.') }
function text(value: unknown, limit: number) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) throw invalid()
  return value.trim()
}

function filters(query: Filters = {}) {
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 160) : ''
  const page = Math.max(1, Math.min(10000, Number(query.page) || 1))
  if (!Number.isInteger(page)) throw invalid()
  function day(value?: string) {
    if (!value) return null
    const date = new Date(value + 'T00:00:00+07:00')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) ||
      new Date(date.getTime() + 7 * 3_600_000).toISOString().slice(0, 10) !== value) throw invalid()
    return date
  }
  const from = day(query.from), until = day(query.to)
  if (until) until.setUTCDate(until.getUTCDate() + 1)
  if (from && until && from >= until) throw invalid()
  return { q, page, offset: (page - 1) * pageSize, from, until }
}
function paginated<T>(rows: T[], page: number) {
  return { items: rows.slice(0, pageSize), page, more: rows.length > pageSize }
}

async function adminMutation<T extends object>(db: Database, actor: AdminIdentity, allowed: readonly AdminRole[],
  request: string, kind: AuditEntry['kind'], key: string, action: string, intent: unknown[],
  act: (client: PoolClient) => Promise<{ user: string; detail: string; before?: object; after: T }>) {
  return tx(db, async client => {
    // Serialize role changes before validating that the author is still allowed to make them.
    if (kind === 'role') await client.query('SELECT pg_advisory_xact_lock(314159)')
    await checkAdmin(client, actor, allowed, true, true)
    const requestFingerprint = createHash('sha256').update(JSON.stringify(intent)).digest('hex')
    const previous = await previousAction(client, actor.id, request, kind, key, action, requestFingerprint)
    if (previous) return previous
    const entry = await act(client)
    await auditAdmin(client, { ...entry, actor: actor.id, kind, key, action, requestKey: request, requestFingerprint })
    return entry.after
  })
}

export function adminRoutes(db: Database, app: FastifyInstance, requireUser: ReturnType<typeof auth>['requireUser'],
  provider = paymentProvider()) {
  const admin = async (request: FastifyRequest, allowed: readonly AdminRole[] = roles, write = false) =>
    checkAdmin(db, await requireUser(request), allowed, write)
  async function order(code: string) {
    if (!/^\d{1,10}$/.test(code) || Number(code) > 2_147_483_647) throw notFound()
    const result = await row<Order & { email: string | null; updated_at: Date }>(db,
      `SELECT ${orderFields},u.email FROM billing_orders o JOIN app_users u ON u.id=o.user_id WHERE o.order_code=$1`, [Number(code)])
    if (!result) throw notFound()
    return result
  }
  async function account(id: string) {
    const user = await row<User>(db, 'SELECT id,email,created_at FROM app_users WHERE id=$1', [uuid(id)])
    if (!user) throw notFound()
    return user
  }

  app.get<{ Querystring: { days?: string } }>('/api/admin/overview', async request => {
    const { role, authenticated_at } = await admin(request)
    const days = ['1','7','30'].includes(request.query?.days ?? '') ? Number(request.query.days) : 7
    const [counts, orders, batches] = await Promise.all([
      row(db, `SELECT
        (SELECT count(*)::int FROM billing_orders WHERE paid_at>=(date_trunc('day',now() AT TIME ZONE 'Asia/Ho_Chi_Minh') -
          ($1 - 1) * interval '1 day') AT TIME ZONE 'Asia/Ho_Chi_Minh' AND state='paid') AS paid,
        to_char(date_trunc('day',now() AT TIME ZONE 'Asia/Ho_Chi_Minh') - ($1 - 1) * interval '1 day','YYYY-MM-DD') AS from_day,
        (SELECT count(*)::int FROM billing_orders WHERE state='review') AS review,
        (SELECT count(*)::int FROM document_batches WHERE paused) AS paused,
        (SELECT min(created_at) FROM save_operations WHERE phase IN ('queued','copy_sent','copy_ready','write_sent','verify_manual')) AS oldest`, [days]),
      db.query(`SELECT order_code AS code,state,created_at AS since FROM billing_orders
        WHERE state='review' OR state IN ('creating','pending') AND created_at<now()-interval '5 minutes'
        ORDER BY state='review' DESC,created_at LIMIT 12`),
      db.query("SELECT id,updated_at AS since FROM document_batches WHERE paused ORDER BY updated_at LIMIT 12"),
    ])
    return { role, recent: Date.now() - authenticated_at.getTime() <= 10 * 60_000, counts, orders: orders.rows, batches: batches.rows }
  })
  app.get<{ Querystring: Filters }>('/api/admin/orders', async request => {
    await admin(request)
    const { q, page, offset, from, until } = filters(request.query)
    const state = request.query.state
    if (state && !states.includes(state)) throw invalid()
    const data = await db.query(`SELECT ${orderFields},${emailMask} FROM billing_orders o JOIN app_users u ON u.id=o.user_id
      WHERE ($1='' OR o.order_code::text=$1 OR lower(u.email)=lower($1))
        AND ($2::text IS NULL OR o.state=$2) AND ($3::timestamptz IS NULL OR (CASE WHEN $2='paid' THEN o.paid_at ELSE o.created_at END)>=$3)
        AND ($4::timestamptz IS NULL OR (CASE WHEN $2='paid' THEN o.paid_at ELSE o.created_at END)<$4)
      ORDER BY o.created_at DESC,o.id LIMIT $5 OFFSET $6`, [q, state || null, from, until, pageSize + 1, offset])
    return paginated(data.rows, page)
  })
  app.get<{ Params: { code: string } }>('/api/admin/orders/:code', async request => {
    const actor = await admin(request)
    const selected = await order(request.params.code)
    const [period, other, events] = await Promise.all([
      row<Period>(db, 'SELECT id,order_id,starts_at,ends_at,quota,revoked_at FROM premium_periods WHERE order_id=$1', [selected.id]),
      db.query('SELECT id,starts_at,ends_at FROM premium_periods WHERE user_id=$1 AND order_id IS DISTINCT FROM $2 AND revoked_at IS NULL AND ends_at>now() ORDER BY starts_at LIMIT 20',
        [selected.user_id, selected.id]),
      db.query(`SELECT a.id::text,a.action,a.created_at,
        CASE WHEN $2='support' THEN '' ELSE a.detail END AS detail,
        CASE WHEN $2='support' THEN NULL ELSE a.before_state END AS before_state,
        CASE WHEN $2='support' THEN NULL ELSE a.after_state END AS after_state,${emailMask}
        FROM billing_audit a LEFT JOIN app_users u ON u.id=a.actor_id
        WHERE a.order_id=$1 ORDER BY a.id DESC LIMIT 30`, [selected.id, actor.role]),
    ])
    return { order: selected, period, other: other.rows, events: events.rows, gateway: !!provider }
  })
  app.post<{ Params: { code: string } }>('/api/admin/orders/:code/check', async request => {
    await admin(request, financial)
    const selected = await order(request.params.code)
    if (!provider) throw new AdminError('Chưa cấu hình payOS.', 'payOS is not configured.', 409)
    try { return paymentEvidence(selected, await provider.lookup(selected.order_code)) }
    catch { throw new AdminError('Chưa lấy được dữ liệu payOS. Hãy thử lại.', 'Unable to check payOS. Try again.', 409) }
  })
  app.post<{ Params: { code: string }; Body: { action?: string; reason?: string; confirm?: boolean; reference?: string; state?: string } }>(
    '/api/admin/orders/:code/resolve', async request => {
      const actor = await admin(request, financial, true)
      const selected = await order(request.params.code)
      const body = request.body
      if (!body?.confirm || (body.action !== 'accept' && body.action !== 'refund') || !states.includes(body.state ?? '')) throw invalid()
      const reason = text(body.reason, 500), reference = body.action === 'refund' ? text(body.reference, 120) : undefined
      if (body.action === 'accept' && !provider) throw new AdminError('Chưa cấu hình payOS.', 'payOS is not configured.', 409)
      await manualPaymentReview(db, selected.order_code, body.action, reason, { provider, actor, reference, expected: body.state })
      return { order: await order(request.params.code) }
    })

  app.get<{ Querystring: Filters }>('/api/admin/accounts', async request => {
    await admin(request)
    const { q, page, offset } = filters(request.query)
    const data = await db.query(`SELECT u.id,${emailMask},u.created_at,a.role,
      EXISTS(SELECT 1 FROM premium_periods p WHERE p.user_id=u.id AND p.revoked_at IS NULL AND p.starts_at<=now() AND p.ends_at>now()) AS premium
      FROM app_users u LEFT JOIN admin_roles a ON a.user_id=u.id WHERE ($1='' OR u.id::text=$1 OR lower(u.email)=lower($1))
      ORDER BY u.created_at DESC,u.id LIMIT $2 OFFSET $3`, [q, pageSize + 1, offset])
    return paginated(data.rows, page)
  })
  app.get<{ Params: { id: string } }>('/api/admin/accounts/:id', async request => {
    const actor = await admin(request)
    const user = await account(request.params.id)
    const [plan, periods, assigned, orders, batches] = await Promise.all([
      subscription(db, user.id),
      db.query(`SELECT p.id,p.order_id,p.starts_at,p.ends_at,p.quota,p.revoked_at,
        (SELECT count(*)::int FROM premium_usage u WHERE u.period_id=p.id AND u.state='used') AS used,
        (SELECT count(*)::int FROM premium_usage u WHERE u.period_id=p.id AND u.state='reserved') AS reserved
        FROM premium_periods p WHERE user_id=$1 ORDER BY starts_at DESC LIMIT 50`, [user.id]),
      roleOf(db, user.id),
      db.query('SELECT order_code,state FROM billing_orders WHERE user_id=$1 ORDER BY created_at DESC LIMIT 10', [user.id]),
      db.query('SELECT id,paused FROM document_batches WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 10', [user.id]),
    ])
    return { user, plan, periods: periods.rows, role: assigned, self: actor.id === user.id, orders: orders.rows, batches: batches.rows }
  })
  app.post<{ Params: { id: string }; Body: { days?: number; quota?: number; reason?: string; request?: string; confirm?: boolean } }>(
    '/api/admin/accounts/:id/grant', async request => {
      const actor = await admin(request, ['owner'], true), user = await account(request.params.id)
      const { days, quota, reason, request: key } = request.body ?? {}
      if (request.body?.confirm !== true || !Number.isInteger(days) || days! < 1 || days! > 366 || !Number.isInteger(quota) || quota! < 1 || quota! > 1_000_000) throw invalid()
      const note = text(reason, 500)
      return adminMutation(db, actor, ['owner'], uuid(key), 'account', user.id, 'operator_grant', [days, quota, note], async client => {
        const id = await grantPeriod(client, user.id, days!, quota!)
        const period = (await row<Period>(client, 'SELECT id,starts_at,ends_at,quota FROM premium_periods WHERE id=$1', [id]))!
        return { user: user.id, detail: note, after: { period } }
      })
    })
  app.post<{ Params: { id: string; period: string }; Body: { reason?: string; request?: string; confirm?: boolean } }>(
    '/api/admin/accounts/:id/periods/:period/revoke', async request => {
      const actor = await admin(request, ['owner'], true), user = await account(request.params.id)
      if (request.body?.confirm !== true) throw invalid()
      const period = uuid(request.params.period), note = text(request.body?.reason, 500)
      return adminMutation(db, actor, ['owner'], uuid(request.body?.request), 'period', period, 'operator_revoked', [user.id, note], async client => {
        await client.query('SELECT id FROM app_users WHERE id=$1 FOR UPDATE', [user.id])
        const selected = await row<Period>(client, 'SELECT * FROM premium_periods WHERE user_id=$1 AND id=$2 FOR UPDATE', [user.id, period])
        if (!selected || selected.order_id || selected.revoked_at || selected.ends_at <= new Date()) throw new AdminError(
          'Chỉ có thể thu hồi kỳ thủ công còn hiệu lực hoặc đã được đặt trước.', 'Only active or scheduled manual periods can be revoked.', 409)
        await client.query('UPDATE premium_periods SET revoked_at=now() WHERE id=$1', [period])
        return { user: user.id, detail: note, before: { revoked: false }, after: { revoked: true, period } }
      })
    })
  app.post<{ Params: { id: string }; Body: { role?: string; reason?: string; request?: string; confirm?: boolean } }>('/api/admin/accounts/:id/role', async request => {
    const actor = await admin(request, ['owner'], true), user = await account(request.params.id)
    const next = request.body?.role
    if (request.body?.confirm !== true || user.id === actor.id || !next || next !== 'none' && !roles.includes(next as AdminRole)) throw invalid()
    const note = text(request.body?.reason, 500)
    return adminMutation(db, actor, ['owner'], uuid(request.body?.request), 'role', user.id, 'operator_role', [next, note], async client => {
      const previous = await roleOf(client, user.id)
      if (next === 'none') await client.query('DELETE FROM admin_roles WHERE user_id=$1', [user.id])
      else await client.query(`INSERT INTO admin_roles(user_id,role) VALUES($1,$2)
        ON CONFLICT(user_id) DO UPDATE SET role=EXCLUDED.role,assigned_at=now()`, [user.id, next])
      return { user: user.id, detail: note, before: { role: previous ?? 'none' }, after: { role: next } }
    })
  })

  app.get<{ Querystring: Filters }>('/api/admin/batches', async request => {
    await admin(request)
    const { q, page, offset } = filters(request.query)
    const state = request.query.state ?? ''
    if (state && !['paused', 'started', 'draft'].includes(state)) throw invalid()
    const data = await db.query(`SELECT ${batchFields} FROM document_batches b
      WHERE ($1='' OR b.id::text=$1 OR b.user_id::text=$1 OR b.id=(SELECT batch_id FROM save_operations WHERE id=$3))
      AND ($2='' OR $2='paused' AND b.paused OR $2='started' AND b.jobs IS NOT NULL OR $2='draft' AND b.jobs IS NULL)
      ORDER BY b.updated_at DESC,b.id LIMIT $4 OFFSET $5`, [q, state, idFormat.test(q) ? q : null, pageSize + 1, offset])
    return paginated(data.rows, page)
  })
  app.get<{ Params: { id: string } }>('/api/admin/batches/:id', async request => {
    await admin(request)
    const id = uuid(request.params.id)
    const selected = await row(db, `SELECT ${batchFields} FROM document_batches b WHERE b.id=$1`, [id])
    if (!selected) throw notFound()
    const [operations, notes] = await Promise.all([
      db.query(`SELECT s.id,s.phase,s.outcome,s.created_at,s.updated_at,p.state AS credit
        FROM jsonb_array_elements((SELECT jobs FROM document_batches WHERE id=$1)) WITH ORDINALITY AS entry(item,position)
        JOIN save_operations s ON s.id=(entry.item->>'job')::uuid LEFT JOIN premium_usage p ON p.operation_id=s.id
        ORDER BY entry.position`, [id]),
      db.query(`SELECT a.detail,a.created_at,
        CASE WHEN u.id IS NULL THEN NULL ELSE left(u.email,1) || '…@' || split_part(u.email,'@',2) END AS actor
        FROM billing_audit a LEFT JOIN app_users u ON u.id=a.actor_id
        WHERE a.entity_kind='batch' AND a.entity_key=$1 ORDER BY a.id DESC LIMIT 30`, [id]),
    ])
    return { batch: selected, operations: operations.rows, notes: notes.rows }
  })
  app.post<{ Params: { id: string }; Body: { note?: string; request?: string } }>('/api/admin/batches/:id/note', async request => {
    const actor = await admin(request, roles, true)
    const id = uuid(request.params.id), note = text(request.body?.note, 500)
    return adminMutation(db, actor, roles, uuid(request.body?.request), 'batch', id, 'operator_note', [note], async client => {
      const owner = await row<{ user_id: string }>(client, 'SELECT user_id FROM document_batches WHERE id=$1', [id])
      if (!owner) throw notFound()
      return { user: owner.user_id, detail: note, after: { noted: true } }
    })
  })

  app.get<{ Querystring: Filters }>('/api/admin/audit', async request => {
    const actor = await admin(request)
    const { q, page, offset, from, until } = filters(request.query)
    const author = typeof request.query.actor === 'string' ? request.query.actor.trim().slice(0, 160) : ''
    const data = await db.query(`SELECT a.id::text,a.actor_id,${emailMask},a.action,a.detail,a.created_at,a.user_id,
      coalesce(a.entity_kind,CASE WHEN a.order_id IS NOT NULL THEN 'order' ELSE 'account' END) AS entity_kind,
      coalesce(a.entity_key,o.order_code::text,a.user_id::text) AS entity_key,a.before_state,a.after_state
      FROM billing_audit a LEFT JOIN app_users u ON u.id=a.actor_id LEFT JOIN billing_orders o ON o.id=a.order_id
      WHERE ($1='' OR a.entity_key=$1 OR o.order_code::text=$1 OR a.user_id::text=$1)
        AND ($2='' OR a.actor_id::text=$2 OR lower(u.email)=lower($2))
        AND ($3<>'support' OR a.entity_kind='batch') AND ($3<>'finance' OR a.entity_kind IS DISTINCT FROM 'role')
        AND ($4::timestamptz IS NULL OR a.created_at>=$4) AND ($5::timestamptz IS NULL OR a.created_at<$5)
      ORDER BY a.id DESC LIMIT $6 OFFSET $7`, [q, author, actor.role, from, until, pageSize + 1, offset])
    return paginated(data.rows, page)
  })
}
