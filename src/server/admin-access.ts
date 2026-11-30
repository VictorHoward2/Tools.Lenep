import { row } from './db.ts'
import type { Query } from './db.ts'

export type AdminRole = 'owner' | 'finance' | 'support'
export type AdminIdentity = { id: string; role: AdminRole; authenticated_at: Date }

export class AdminError extends Error {
  readonly messageEn: string
  readonly status: 403 | 409

  constructor(message: string, messageEn: string, status: 403 | 409 = 403) {
    super(message)
    this.messageEn = messageEn
    this.status = status
  }
}

export async function roleOf(db: Query, id: string, lock = false) {
  return (await row<{ role: AdminRole }>(db, 'SELECT role FROM admin_roles WHERE user_id=$1' + (lock ? ' FOR SHARE' : ''), [id]))?.role
}

export async function checkAdmin(db: Query, user: { id: string; authenticated_at: Date },
  allowed: readonly AdminRole[] = ['owner', 'finance', 'support'], write = false, lock = false): Promise<AdminIdentity> {
  const role = await roleOf(db, user.id, lock)
  if (!role || !allowed.includes(role)) throw new AdminError('Tài khoản không có quyền thực hiện thao tác này.', 'This account does not have the required permission.')
  if (write && Date.now() - user.authenticated_at.getTime() > 10 * 60_000) throw new AdminError(
    'Hãy đăng nhập lại trước khi thay đổi dữ liệu quản trị.', 'Sign in again before changing admin data.')
  return { ...user, role }
}

export type AuditEntry = {
  user: string; actor?: string; order?: string; kind: 'account' | 'order' | 'period' | 'batch' | 'role'
  key: string; action: string; detail: string; before?: object; after?: object; requestKey?: string; requestFingerprint?: string
}

export async function auditAdmin(db: Query, entry: AuditEntry) {
  await db.query(`INSERT INTO billing_audit(user_id,actor_id,order_id,entity_kind,entity_key,action,detail,before_state,after_state,request_key,request_fingerprint)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [
    entry.user, entry.actor ?? null, entry.order ?? null, entry.kind, entry.key, entry.action, entry.detail,
    entry.before ? JSON.stringify(entry.before) : null, entry.after ? JSON.stringify(entry.after) : null, entry.requestKey ?? null, entry.requestFingerprint ?? null,
  ])
}

export async function previousAction(db: Query, actor: string, request: string, kind: AuditEntry['kind'], key: string, action: string, fingerprint: string) {
  await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['admin:' + actor + ':' + request])
  const previous = await row<{ entity_kind: string; entity_key: string; action: string; after_state: object | null; request_fingerprint: string }>(db,
    'SELECT entity_kind,entity_key,action,after_state,request_fingerprint FROM billing_audit WHERE actor_id=$1 AND request_key=$2', [actor, request])
  if (previous && (previous.entity_kind !== kind || previous.entity_key !== key || previous.action !== action || previous.request_fingerprint !== fingerprint)) {
    throw new AdminError('Mã thao tác đã dùng cho yêu cầu khác.', 'This operation key is already bound to a different request.', 409)
  }
  return previous?.after_state
}
