import nodemailer from 'nodemailer'
import type { Database } from './db.ts'
import { webOrigin } from './settings.ts'

export type StuckOperation = {
  id: string
  phase: string
  outcome: string | null
  batch_id: string | null
  updated_at: Date
}

export type PausedBatch = {
  id: string
  updated_at: Date
}

export type ReviewOrder = {
  order_code: number
  created_at: Date
}

export type OpsHealth = {
  checkedAt: string
  stuckMinutes: number
  stuckOperations: StuckOperation[]
  pausedBatches: PausedBatch[]
  reviewOrders: ReviewOrder[]
}

const mailer = process.env.SMTP_URL && process.env.SMTP_FROM
  ? nodemailer.createTransport(process.env.SMTP_URL)
  : undefined

export async function inspectOpsHealth(db: Database, stuckMinutes = Number(process.env.LENEP_STUCK_MINUTES) || 15): Promise<OpsHealth> {
  const minutes = Math.max(1, Math.min(1440, Math.floor(stuckMinutes)))
  const [stuck, paused, review] = await Promise.all([
    db.query<StuckOperation>(
      `SELECT id,phase,outcome,batch_id,updated_at FROM save_operations
       WHERE phase IN ('queued','copy_sent','copy_ready','write_sent','verify_manual')
         AND updated_at <= now() - ($1 * interval '1 minute')
       ORDER BY updated_at ASC LIMIT 20`,
      [minutes],
    ),
    db.query<PausedBatch>(
      'SELECT id,updated_at FROM document_batches WHERE paused ORDER BY updated_at ASC LIMIT 20',
      [],
    ),
    db.query<ReviewOrder>(
      "SELECT order_code,created_at FROM billing_orders WHERE state='review' ORDER BY created_at ASC LIMIT 20",
      [],
    ),
  ])
  return {
    checkedAt: new Date().toISOString(),
    stuckMinutes: minutes,
    stuckOperations: stuck.rows,
    pausedBatches: paused.rows,
    reviewOrders: review.rows,
  }
}

export function hasOpsAlert(health: OpsHealth): boolean {
  return health.stuckOperations.length > 0 || health.pausedBatches.length > 0 || health.reviewOrders.length > 0
}

export function formatOpsAlert(health: OpsHealth, origin = webOrigin): { subject: string; text: string; signature: string } {
  const signature = [
    health.stuckOperations.map(item => `${item.id}:${item.phase}`).join(','),
    health.pausedBatches.map(item => item.id).join(','),
    health.reviewOrders.map(item => item.order_code).join(','),
  ].join('|')
  const parts: string[] = []
  if (health.stuckOperations.length) parts.push(`${health.stuckOperations.length} thao tác kẹt`)
  if (health.pausedBatches.length) parts.push(`${health.pausedBatches.length} lô tạm dừng`)
  if (health.reviewOrders.length) parts.push(`${health.reviewOrders.length} đơn đối soát`)
  const lines = [
    `Cảnh báo vận hành LENEP (${origin}) lúc ${health.checkedAt}:`,
    `- Thao tác quá ${health.stuckMinutes} phút: ${health.stuckOperations.length}`,
    ...health.stuckOperations.map(op => `  • operation=${op.id} phase=${op.phase} outcome=${op.outcome ?? '-'} batch=${op.batch_id ?? '-'}`),
    `- Lô đang tạm dừng: ${health.pausedBatches.length}`,
    ...health.pausedBatches.map(batch => `  • batch=${batch.id}`),
    `- Đơn hàng cần đối soát: ${health.reviewOrders.length}`,
    ...health.reviewOrders.map(order => `  • order=${order.order_code}`),
    `Kiểm tra tại: ${new URL('/admin', origin).href}`,
  ]
  return {
    subject: `LENEP · Cảnh báo vận hành (${parts.join(', ')})`,
    text: lines.join('\n'),
    signature,
  }
}

export function logServerError(context: string, error: unknown, meta: Record<string, string | number> = {}) {
  const err = error as { code?: string; name?: string } | null
  console.error(JSON.stringify({
    ts: new Date().toISOString(),
    event: context,
    error: err?.code || err?.name || 'Error',
    ...meta,
  }))
}

export function startOpsMonitor(db: Database) {
  let pending: Promise<void> | undefined
  let lastSignature = ''
  let lastAlertAt = 0
  const cooldownMs = 60 * 60_000

  async function tick() {
    const health = await inspectOpsHealth(db)
    if (!hasOpsAlert(health)) {
      lastSignature = ''
      return
    }
    const alert = formatOpsAlert(health)
    const now = Date.now()
    if (alert.signature === lastSignature && now - lastAlertAt < cooldownMs) return
    lastSignature = alert.signature
    lastAlertAt = now
    console.warn(JSON.stringify({
      ts: health.checkedAt,
      event: 'ops_alert',
      stuckOperations: health.stuckOperations.length,
      pausedBatches: health.pausedBatches.length,
      reviewOrders: health.reviewOrders.length,
    }))
    const to = process.env.LENEP_ALERT_EMAIL?.trim()
    if (to && mailer && process.env.SMTP_FROM) {
      await mailer.sendMail({ from: process.env.SMTP_FROM, to, subject: alert.subject, text: alert.text })
    }
    const webhook = process.env.LENEP_ALERT_WEBHOOK_URL?.trim()
    if (webhook) {
      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: alert.text, health }),
        signal: AbortSignal.timeout(10_000),
      })
    }
  }

  const timer = setInterval(() => {
    if (pending) return
    pending = tick().catch(error => logServerError('ops_monitor_failed', error)).finally(() => { pending = undefined })
  }, 5 * 60_000)
  timer.unref()
  return async () => { clearInterval(timer); await pending }
}
