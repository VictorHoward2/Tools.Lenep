import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { canUnsealDriveSecret } from '../src/server/auth.ts'
import { database, row } from '../src/server/db.ts'
import { findPgTool, pgConnectionArgs, resolveBackupDir } from './db-tools.ts'

const drillUrl = process.env.LENEP_RESTORE_DRILL_URL?.trim()
if (!drillUrl) {
  throw new Error('Thiếu LENEP_RESTORE_DRILL_URL trỏ tới database diễn tập riêng (không dùng DB thật).')
}
const prodUrl = process.env.DATABASE_URL?.trim()
if (prodUrl && pgConnectionArgs(prodUrl).dbName === pgConnectionArgs(drillUrl).dbName &&
  pgConnectionArgs(prodUrl).host === pgConnectionArgs(drillUrl).host) {
  throw new Error('Từ chối diễn tập trực tiếp lên database chính.')
}

const argDump = process.argv[2]
let dumpPath = argDump ? path.resolve(argDump) : ''
if (!dumpPath) {
  const backupDir = resolveBackupDir()
  const dumps = readdirSync(backupDir).filter(name => name.endsWith('.dump')).sort().reverse()
  if (!dumps.length) throw new Error('Không tìm thấy tệp .dump trong ' + backupDir)
  dumpPath = path.join(backupDir, dumps[0])
}
if (!existsSync(dumpPath)) throw new Error('Không tồn tại tệp sao lưu: ' + dumpPath)

const drillDb = database(drillUrl)
const pgRestore = findPgTool('pg_restore')
const conn = pgConnectionArgs(drillUrl)

try {
  await drillDb.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;')
  const restored = spawnSync(
    pgRestore,
    ['-h', conn.host, '-p', conn.port, '-U', conn.user, '-d', conn.dbName, '--no-owner', '--no-acl', '--exit-on-error', dumpPath],
    { env: { ...process.env, PGPASSWORD: conn.password }, encoding: 'utf8' },
  )
  if (restored.status !== 0) {
    throw new Error(`pg_restore thất bại (${restored.status}): ${restored.stderr || restored.stdout || 'unknown error'}`)
  }

  const counts = await row<{
    migrations: number; users: number; sessions: number; drive_connections: number
    documents: number; save_operations: number; document_batches: number; billing_orders: number
  }>(
    drillDb,
    `SELECT
      (SELECT count(*)::int FROM lenep_migrations) AS migrations,
      (SELECT count(*)::int FROM app_users) AS users,
      (SELECT count(*)::int FROM website_sessions) AS sessions,
      (SELECT count(*)::int FROM drive_connections) AS drive_connections,
      (SELECT count(*)::int FROM documents) AS documents,
      (SELECT count(*)::int FROM save_operations) AS save_operations,
      (SELECT count(*)::int FROM document_batches) AS document_batches,
      (SELECT count(*)::int FROM billing_orders) AS billing_orders`,
    [],
  )

  const secrets = await drillDb.query<{ user_id: string; secret: string }>(
    'SELECT user_id, secret FROM drive_connections WHERE NOT revoked',
  )
  let decrypted = 0
  let failed = 0
  for (const item of secrets.rows) {
    if (canUnsealDriveSecret(item.user_id, item.secret)) decrypted++
    else failed++
  }
  if (failed > 0) {
    throw new Error(`Không giải mã được ${failed} kết nối Drive bằng TOKEN_ENCRYPTION_KEY hiện tại.`)
  }

  console.log(JSON.stringify({
    ok: true,
    dumpFile: path.basename(dumpPath),
    counts,
    driveSecretsVerified: decrypted,
    driveSecretsFailed: failed,
  }, null, 2))
} finally {
  await drillDb.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;').catch(() => {})
  await drillDb.end()
}
