import { auditAdmin, roleOf } from '../src/server/admin-access.ts'
import { idFormat } from '../src/core/fields.ts'
import { manualPaymentReview } from '../src/server/billing.ts'
import { database, row, tx } from '../src/server/db.ts'
import { grantPeriod, subscription } from '../src/server/entitlements.ts'
import { databaseUrl } from '../src/server/settings.ts'

const [action, key, ...args] = process.argv.slice(2)
if (!databaseUrl) throw new Error('Thiếu DATABASE_URL.')
const db = database(databaseUrl)
const operator = process.env.LENEP_BILLING_OPERATOR?.trim()
function auditNote(args: string[]) {
  const reason = args.join(' ').trim()
  return operator && reason ? operator + ' · ' + reason : ''
}

try {
  if (action === 'set-role') {
    const [role, ...reason] = args
    const note = auditNote(reason)
    if (!idFormat.test(key) || !['owner','finance','support','none'].includes(role) || !note) {
      throw new Error('Đặt LENEP_BILLING_OPERATOR, rồi dùng set-role ID_TÀI_KHOẢN owner|finance|support|none LÝ_DO.')
    }
    await tx(db, async client => {
      await client.query('SELECT pg_advisory_xact_lock(314159)')
      const previous = await roleOf(client, key)
      if (previous === 'owner' && role !== 'owner') {
        const owners = await row<{ count: number }>(client, "SELECT count(*)::int AS count FROM admin_roles WHERE role='owner'", [])
        if (owners?.count === 1) throw new Error('Cần giữ ít nhất một chủ hệ thống.')
      }
      if (role === 'none') await client.query('DELETE FROM admin_roles WHERE user_id=$1', [key])
      else await client.query(`INSERT INTO admin_roles(user_id,role) VALUES($1,$2)
        ON CONFLICT(user_id) DO UPDATE SET role=EXCLUDED.role,assigned_at=now()`, [key, role])
      await auditAdmin(client, { user: key, kind: 'role', key, action: 'operator_role', detail: note,
        before: { role: previous ?? 'none' }, after: { role } })
    })
  } else if (action === 'grant') {
    const [term, limit, ...reason] = args
    const days = Number(term), quota = Number(limit), note = auditNote(reason)
    if (!idFormat.test(key) || !Number.isInteger(days) || days < 1 || days > 366 ||
      !Number.isInteger(quota) || quota < 1 || quota > 1_000_000 || !note) throw new Error('Đặt LENEP_BILLING_OPERATOR rồi dùng grant ID_TÀI_KHOẢN SỐ_NGÀY HẠN_MỨC LÝ_DO.')
    await tx(db, async client => {
      const period = await grantPeriod(client, key, days, quota)
      await auditAdmin(client, { user: key, kind: 'account', key, action: 'operator_grant', detail: note, after: { period } })
      console.log(period)
    })
  } else if (action === 'accept' || action === 'record-refund') {
    const code = Number(key), note = auditNote(args)
    if (!Number.isInteger(code) || code < 1 || code > 2_147_483_647 || !note) throw new Error('Cần LENEP_BILLING_OPERATOR, mã đơn và lý do có bằng chứng đối soát.')
    await manualPaymentReview(db, code, action === 'accept' ? 'accept' : 'refund', note)
    console.log('Đã cập nhật đơn', code)
  } else if (action === 'order') {
    const code = Number(key)
    if (!Number.isInteger(code) || code < 1 || code > 2_147_483_647) throw new Error('Cần mã đơn hợp lệ.')
    const order = await row(db, `SELECT id,user_id,order_code,amount,term_days,quota,state,expires_at,paid_at,provider_id
      FROM billing_orders WHERE order_code=$1`, [code])
    if (!order) throw new Error('Không tìm thấy đơn.')
    const audit = await db.query('SELECT action,detail,created_at FROM billing_audit WHERE order_id=$1 ORDER BY id', [order.id])
    console.log(JSON.stringify({ order, audit: audit.rows }, null, 2))
  } else if (action === 'account' && idFormat.test(key)) {
    console.log(JSON.stringify(await subscription(db, key), null, 2))
  } else if (action === 'batch' && idFormat.test(key)) {
    const result = await db.query(`SELECT s.phase,s.outcome,count(*)::int AS count FROM save_operations s
      WHERE s.batch_id=$1 GROUP BY s.phase,s.outcome ORDER BY s.phase`, [key])
    console.log(JSON.stringify(result.rows, null, 2))
  } else if (action === 'status') {
    const orders = await db.query('SELECT state,count(*)::int AS count FROM billing_orders GROUP BY state ORDER BY state')
    const queue = await db.query(`SELECT phase,count(*)::int AS count,min(created_at) AS oldest
      FROM save_operations WHERE phase NOT IN ('done','void','conflict') GROUP BY phase ORDER BY phase`)
    console.log(JSON.stringify({ orders: orders.rows, queue: queue.rows }, null, 2))
  } else throw new Error('Dùng status, order, account, batch, set-role, grant, accept hoặc record-refund.')
} finally { await db.end() }
