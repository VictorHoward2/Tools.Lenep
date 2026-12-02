import { database, row } from '../src/server/db.ts'
import { formatOpsAlert, hasOpsAlert, inspectOpsHealth } from '../src/server/ops.ts'
import { databaseUrl } from '../src/server/settings.ts'

if (!databaseUrl) throw new Error('Thiếu DATABASE_URL.')
const db = database(databaseUrl)
try {
  const [health, counts, admins] = await Promise.all([
    inspectOpsHealth(db),
    row<{ migrations: number; users: number; sessions: number; documents: number; batches: number }>(
      db,
      `SELECT
        (SELECT count(*)::int FROM lenep_migrations) AS migrations,
        (SELECT count(*)::int FROM app_users) AS users,
        (SELECT count(*)::int FROM website_sessions WHERE expires_at > now()) AS sessions,
        (SELECT count(*)::int FROM documents WHERE NOT removed) AS documents,
        (SELECT count(*)::int FROM document_batches) AS batches`,
      [],
    ),
    db.query<{ role: string; count: number }>(
      'SELECT role, count(*)::int AS count FROM admin_roles GROUP BY role ORDER BY role',
    ),
  ])
  const alert = hasOpsAlert(health) ? formatOpsAlert(health) : null
  console.log(JSON.stringify({
    ok: !alert,
    counts,
    adminRoles: admins.rows,
    alertEmailConfigured: !!(process.env.LENEP_ALERT_EMAIL?.trim() && process.env.SMTP_URL && process.env.SMTP_FROM),
    alertWebhookConfigured: !!process.env.LENEP_ALERT_WEBHOOK_URL?.trim(),
    health,
    alertSubject: alert?.subject ?? null,
  }, null, 2))
  if (process.argv.includes('--strict') && alert) process.exitCode = 1
} finally {
  await db.end()
}
