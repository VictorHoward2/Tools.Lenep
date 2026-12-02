import assert from 'node:assert/strict'
import test from 'node:test'
import { formatOpsAlert, hasOpsAlert } from '../src/server/ops.ts'
import type { OpsHealth } from '../src/server/ops.ts'

test('Ops alert formatting summarizes stuck jobs, paused batches, and review orders without PII', () => {
  const empty: OpsHealth = {
    checkedAt: '2026-12-02T03:00:00.000Z',
    stuckMinutes: 15,
    stuckOperations: [],
    pausedBatches: [],
    reviewOrders: [],
  }
  assert.equal(hasOpsAlert(empty), false)

  const alertHealth: OpsHealth = {
    ...empty,
    stuckOperations: [{
      id: '11111111-1111-4111-8111-111111111111',
      phase: 'copy_sent',
      outcome: 'connection_uncertain',
      batch_id: null,
      updated_at: new Date('2026-12-02T02:30:00.000Z'),
    }],
    pausedBatches: [{ id: '22222222-2222-4222-8222-222222222222', updated_at: new Date('2026-12-02T02:40:00.000Z') }],
    reviewOrders: [{ order_code: 900123, created_at: new Date('2026-12-02T02:45:00.000Z') }],
  }
  assert.equal(hasOpsAlert(alertHealth), true)
  const formatted = formatOpsAlert(alertHealth, 'https://lenep.svg-2m.com')
  assert.match(formatted.subject, /1 thao tác kẹt, 1 lô tạm dừng, 1 đơn đối soát/)
  assert.match(formatted.text, /operation=11111111-1111-4111-8111-111111111111/)
  assert.match(formatted.text, /batch=22222222-2222-4222-8222-222222222222/)
  assert.match(formatted.text, /order=900123/)
  assert.match(formatted.text, /https:\/\/lenep\.svg-2m\.com\/admin/)
  assert.ok(!formatted.text.includes('@'))
})
