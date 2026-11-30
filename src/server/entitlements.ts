import { randomUUID } from 'node:crypto'
import { InputError } from '../core/docs.ts'
import { row } from './db.ts'
import type { Query } from './db.ts'
import { premiumEnabled } from './settings.ts'

type Period = { id: string; starts_at: Date; ends_at: Date; quota: number }
type Usage = { used: number; reserved: number }

async function activePeriod(db: Query, user: string) {
  return row<Period>(db, `SELECT id,starts_at,ends_at,quota FROM premium_periods
    WHERE user_id=$1 AND revoked_at IS NULL AND starts_at<=now() AND ends_at>now()
    ORDER BY starts_at DESC LIMIT 1`, [user])
}

export async function hasPremium(db: Query, user: string) {
  return premiumEnabled({ id: user }) || !!await activePeriod(db, user)
}

export async function requirePremium(db: Query, user: string) {
  if (!await hasPremium(db, user)) throw new InputError('Tính năng này cần quyền LENEP Premium.', 'This feature requires LENEP Premium.')
}

export async function grantPeriod(db: Query, user: string, termDays: number, quota: number, order?: string) {
  const id = randomUUID()
  await db.query('SELECT id FROM app_users WHERE id=$1 FOR UPDATE', [user])
  await db.query(`INSERT INTO premium_periods(id,user_id,order_id,starts_at,ends_at,quota)
    SELECT $1,$2,$3,start,start + $4 * interval '24 hours',$5 FROM (
      SELECT greatest(now(),max(ends_at)) AS start FROM premium_periods WHERE user_id=$2 AND revoked_at IS NULL
    ) p`, [id, user, order ?? null, termDays, quota])
  return id
}

async function usage(db: Query, period: string) {
  return (await row<Usage>(db, `SELECT count(*) FILTER (WHERE state='used')::int AS used,
    count(*) FILTER (WHERE state='reserved')::int AS reserved FROM premium_usage WHERE period_id=$1`, [period]))!
}

export async function subscription(db: Query, user: string) {
  const active = await activePeriod(db, user)
  const future = await row<{ expires: Date | null }>(db,
    'SELECT max(ends_at) AS expires FROM premium_periods WHERE user_id=$1 AND revoked_at IS NULL', [user])
  return { premium: !!active || premiumEnabled({ id: user }), current: active ? {
    starts: active.starts_at, ends: active.ends_at, quota: active.quota, ...await usage(db, active.id),
  } : null, expires: future?.expires ?? null, pilot: premiumEnabled({ id: user }) }
}

export async function quotaForBatch(db: Query, user: string, count: number) {
  if (premiumEnabled({ id: user })) return undefined
  await db.query('SELECT id FROM app_users WHERE id=$1 FOR UPDATE', [user])
  const period = await activePeriod(db, user)
  if (!period) throw new InputError('Gói Premium đã hết hạn hoặc chưa được cấp.', 'Premium has expired or is not active.')
  const { used, reserved } = await usage(db, period.id)
  if (used + reserved + count > period.quota) throw new InputError(
    `Lô cần ${count} lượt, còn ${period.quota - used - reserved} lượt. Bỏ chọn bớt dòng hoặc chờ kỳ mới.`,
    `This batch needs ${count} credits and ${period.quota - used - reserved} remain. Deselect rows or wait for the next term.`)
  return period.id
}
