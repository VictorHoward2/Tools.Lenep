import pg from 'pg'
import type { PoolClient, QueryResultRow } from 'pg'
import { readdir, readFile } from 'node:fs/promises'

export type Query = Pick<PoolClient, 'query'>
export function database(url: string) {
  const pool = new pg.Pool({ connectionString: url, max: 12 })
  pool.on('error', () => console.error('LENEP DB connection interrupted'))
  return pool
}

export type Database = ReturnType<typeof database>

export async function tx<T>(db: Database, run: (client: PoolClient) => Promise<T>) {
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const result = await run(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally { client.release() }
}

export async function row<T extends QueryResultRow>(db: Query, sql: string, values: unknown[]) {
  return (await db.query<T>(sql, values)).rows[0] as T | undefined
}

export async function migrate(db: Database) {
  const directory = new URL('../../db/', import.meta.url)
  const files = (await readdir(directory)).filter(file => /^\d+_.+\.sql$/.test(file)).sort()
  await tx(db, async client => {
    await client.query('SELECT pg_advisory_xact_lock(314151)')
    await client.query('CREATE TABLE IF NOT EXISTS lenep_migrations (name text PRIMARY KEY)')
    for (const name of files) {
      if (await row(client, 'SELECT name FROM lenep_migrations WHERE name=$1', [name])) continue
      await client.query(await readFile(new URL(name, directory), 'utf8'))
      await client.query('INSERT INTO lenep_migrations(name) VALUES ($1)', [name])
    }
  })
}
