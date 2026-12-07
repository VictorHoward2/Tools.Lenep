import { InputError } from '../core/docs.ts'
import { idFormat } from '../core/fields.ts'
import { roleOf } from '../server/admin-access.ts'
import { connection } from '../server/auth.ts'
import { row } from '../server/db.ts'
import type { Query } from '../server/db.ts'
import { subscription } from '../server/entitlements.ts'

export type McpUserRecord = {
  id: string
  email: string | null
  local: boolean
  google: boolean
}

/**
 * Resolves which LENEP account the local Stdio MCP server acts as.
 * Checks LENEP_MCP_USER_ID, then LENEP_MCP_USER_EMAIL, then falls back when only one user exists.
 */
export async function resolveMcpUserId(db: Query, env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const explicitId = env.LENEP_MCP_USER_ID?.trim()
  if (explicitId) {
    if (!idFormat.test(explicitId)) {
      throw new InputError('LENEP_MCP_USER_ID phải là UUID hợp lệ.', 'LENEP_MCP_USER_ID must be a valid UUID.')
    }
    const found = await row<{ id: string }>(db, 'SELECT id FROM app_users WHERE id=$1', [explicitId])
    if (!found) {
      throw new InputError('Không tìm thấy tài khoản LENEP khớp với LENEP_MCP_USER_ID.', 'No LENEP account matches LENEP_MCP_USER_ID.')
    }
    return found.id
  }

  const explicitEmail = env.LENEP_MCP_USER_EMAIL?.trim().toLowerCase()
  if (explicitEmail) {
    const matches = await db.query<{ id: string }>('SELECT id FROM app_users WHERE lower(email)=$1 ORDER BY created_at ASC', [explicitEmail])
    if (!matches.rows.length) {
      throw new InputError('Không tìm thấy tài khoản LENEP khớp với LENEP_MCP_USER_EMAIL.', 'No LENEP account matches LENEP_MCP_USER_EMAIL.')
    }
    if (matches.rows.length > 1) {
      throw new InputError(
        'Có nhiều tài khoản LENEP dùng cùng email này. Hãy đặt LENEP_MCP_USER_ID để chọn chính xác.',
        'Multiple LENEP accounts share this email. Set LENEP_MCP_USER_ID to select one.',
      )
    }
    return matches.rows[0].id
  }

  const users = await db.query<{ id: string }>('SELECT id FROM app_users ORDER BY created_at ASC LIMIT 2')
  if (users.rows.length === 1) return users.rows[0].id
  if (users.rows.length === 0) {
    throw new InputError(
      'Chưa có tài khoản LENEP nào trong cơ sở dữ liệu. Hãy đăng nhập LENEP trên web trước rồi cấu hình MCP.',
      'No LENEP account exists in the database yet. Sign in to LENEP on the web first.',
    )
  }
  throw new InputError(
    'Cơ sở dữ liệu có nhiều tài khoản LENEP. Hãy đặt biến môi trường LENEP_MCP_USER_ID hoặc LENEP_MCP_USER_EMAIL trong mcp_config.json.',
    'Multiple LENEP accounts exist. Set LENEP_MCP_USER_ID or LENEP_MCP_USER_EMAIL in mcp_config.json.',
  )
}

/**
 * Returns non-secret account, Google Drive connection, and Premium quota status for the active MCP user.
 */
export async function getMcpAccountStatus(db: Query, userId: string) {
  const user = await row<McpUserRecord>(
    db,
    `SELECT u.id, u.email, u.password_hash IS NOT NULL AS local,
       EXISTS(SELECT 1 FROM google_identities g WHERE g.user_id=u.id) AS google
     FROM app_users u WHERE u.id=$1`,
    [userId],
  )
  if (!user) throw new InputError('Không tìm thấy tài khoản LENEP.', 'LENEP account not found.')
  const [drive, premium, adminRole] = await Promise.all([
    connection(db, userId),
    subscription(db, userId),
    roleOf(db, userId),
  ])
  return {
    user,
    drive: {
      state: drive?.revoked ? 'revoked' : drive ? 'connected' : 'disconnected',
      account: drive && !drive.revoked ? (drive.email ?? 'Google') : null,
    },
    premium,
    adminRole,
  }
}
