import assert from 'node:assert/strict'
import test from 'node:test'
import { parsePlanOptions } from '../src/server/billing.ts'

test('parsePlanOptions supports multiple Premium packages and single-package fallback', () => {
  const multi = parsePlanOptions('29000:30:100, 139000:180:600, 229000:365:1500')
  assert.deepEqual(multi, [
    { amount: 29000, days: 30, quota: 100, currency: 'VND' },
    { amount: 139000, days: 180, quota: 600, currency: 'VND' },
    { amount: 229000, days: 365, quota: 1500, currency: 'VND' },
  ])

  const fallback = parsePlanOptions('', { amount: '5000', days: '30', quota: '1' })
  assert.deepEqual(fallback, [{ amount: 5000, days: 30, quota: 1, currency: 'VND' }])

  const invalid = parsePlanOptions('0:30:10, 29000:400:10, 29000:30:0', {})
  assert.deepEqual(invalid, [])
})
