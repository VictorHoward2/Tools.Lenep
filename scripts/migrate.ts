import { database, migrate } from '../src/server/db.ts'

if (!process.env.DATABASE_URL) throw new Error('Thiếu DATABASE_URL.')
const db = database(process.env.DATABASE_URL)
try {
  await migrate(db)
  console.log('LENEP: đã áp dụng migration PostgreSQL.')
} finally { await db.end() }
