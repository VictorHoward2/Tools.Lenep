import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = fileURLToPath(new URL('../../', import.meta.url))
const envPath = resolve(rootDir, '.env')
if (!process.env.DATABASE_URL && existsSync(envPath)) {
  process.loadEnvFile(envPath)
}
if (process.env.LENEP_USE_TEST_CONFIG === '1' && process.cwd() !== rootDir) {
  process.chdir(rootDir)
}

const [{ StdioServerTransport }, { database }, { databaseUrl }, { createLenepMcpServer }] = await Promise.all([
  import('@modelcontextprotocol/sdk/server/stdio.js'),
  import('../server/db.ts'),
  import('../server/settings.ts'),
  import('./server.ts'),
])

if (!databaseUrl) {
  console.error('LENEP MCP: Thiếu DATABASE_URL. Hãy cấu hình .env hoặc env trong mcp_config.json.')
  process.exit(1)
}

const db = database(databaseUrl)
await db.query('SELECT 1 FROM lenep_migrations LIMIT 1')

const { server } = createLenepMcpServer({
  db,
  defaultExportDir: resolve(rootDir, '.lenep', 'exports'),
})

const transport = new StdioServerTransport()
await server.connect(transport)

let closing = false
async function shutdown() {
  if (closing) return
  closing = true
  await server.close().catch(() => undefined)
  await db.end().catch(() => undefined)
}

process.once('SIGINT', () => { void shutdown().then(() => process.exit(0)) })
process.once('SIGTERM', () => { void shutdown().then(() => process.exit(0)) })
process.stdin.once('close', () => { void shutdown() })
