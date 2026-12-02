import { existsSync, readdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export function resolveBackupDir(): string {
  const configured = process.env.LENEP_BACKUP_DIR?.trim()
  const dir = path.resolve(configured || path.join(os.homedir(), 'lenep-backups'))
  const repoRoot = path.resolve(process.cwd())
  if (dir === repoRoot || dir.startsWith(repoRoot + path.sep)) {
    throw new Error('Thư mục sao lưu phải nằm ngoài kho Git: ' + dir)
  }
  return dir
}

export function findPgTool(tool: 'pg_dump' | 'pg_restore'): string {
  const exe = process.platform === 'win32' ? tool + '.exe' : tool
  const configured = process.env.PG_BIN_DIR?.trim()
  if (configured) {
    const candidate = path.join(configured, exe)
    if (existsSync(candidate)) return candidate
  }
  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\PostgreSQL'
    if (existsSync(base)) {
      const versions = readdirSync(base).sort().reverse()
      for (const ver of versions) {
        const candidate = path.join(base, ver, 'bin', exe)
        if (existsSync(candidate)) return candidate
      }
    }
  }
  return exe
}

export function pgConnectionArgs(connectionString: string) {
  const url = new URL(connectionString)
  const dbName = url.pathname.replace(/^\//, '')
  if (!dbName) throw new Error('DATABASE_URL thiếu tên database.')
  return {
    host: url.hostname || '127.0.0.1',
    port: url.port || '5432',
    user: decodeURIComponent(url.username || 'postgres'),
    password: decodeURIComponent(url.password || ''),
    dbName,
  }
}
