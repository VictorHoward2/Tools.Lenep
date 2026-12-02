import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { databaseUrl } from '../src/server/settings.ts'
import { findPgTool, pgConnectionArgs, resolveBackupDir } from './db-tools.ts'

if (!databaseUrl) throw new Error('Thiếu DATABASE_URL.')
const backupDir = resolveBackupDir()
mkdirSync(backupDir, { recursive: true })

const conn = pgConnectionArgs(databaseUrl)
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const fileName = `${conn.dbName}-${stamp}.dump`
const dumpPath = path.join(backupDir, fileName)
const pgDump = findPgTool('pg_dump')

const result = spawnSync(
  pgDump,
  ['-h', conn.host, '-p', conn.port, '-U', conn.user, '-d', conn.dbName, '--format=custom', '--no-owner', '--no-acl', '-f', dumpPath],
  { env: { ...process.env, PGPASSWORD: conn.password }, encoding: 'utf8' },
)
if (result.status !== 0) {
  throw new Error(`pg_dump thất bại (${result.status}): ${result.stderr || result.stdout || 'unknown error'}`)
}

const bytes = statSync(dumpPath).size
const sha256 = createHash('sha256').update(readFileSync(dumpPath)).digest('hex')
writeFileSync(
  path.join(backupDir, `${conn.dbName}-latest.json`),
  JSON.stringify({ fileName, dumpPath, bytes, sha256, createdAt: new Date().toISOString() }, null, 2),
)

const retention = Math.max(1, Number(process.env.LENEP_BACKUP_RETENTION) || 14)
const dumps = readdirSync(backupDir)
  .filter(name => name.startsWith(conn.dbName + '-') && name.endsWith('.dump'))
  .sort()
  .reverse()
for (const old of dumps.slice(retention)) {
  unlinkSync(path.join(backupDir, old))
}

console.log(JSON.stringify({ ok: true, dumpPath, bytes, sha256, retained: Math.min(dumps.length, retention) }))
