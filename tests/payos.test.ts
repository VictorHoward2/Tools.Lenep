import assert from 'node:assert/strict'
import test from 'node:test'
import { paymentProvider } from '../src/server/payos.ts'

test('paymentProvider.lookup returns undefined when payOS returns code 101 or HTTP 404', async () => {
  const prevEnv = {
    client: process.env.PAYOS_CLIENT_ID,
    api: process.env.PAYOS_API_KEY,
    checksum: process.env.PAYOS_CHECKSUM_KEY,
  }
  const prevFetch = globalThis.fetch
  process.env.PAYOS_CLIENT_ID = 'test-client'
  process.env.PAYOS_API_KEY = 'test-api-key'
  process.env.PAYOS_CHECKSUM_KEY = 'test-checksum'
  try {
    const provider = paymentProvider()
    assert.ok(provider)

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ code: '101', desc: 'Mã thanh toán không tồn tại', data: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch
    assert.equal(await provider.lookup(123), undefined)

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ code: '404', desc: 'Not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch
    assert.equal(await provider.lookup(123), undefined)
  } finally {
    globalThis.fetch = prevFetch
    if (prevEnv.client === undefined) delete process.env.PAYOS_CLIENT_ID
    else process.env.PAYOS_CLIENT_ID = prevEnv.client
    if (prevEnv.api === undefined) delete process.env.PAYOS_API_KEY
    else process.env.PAYOS_API_KEY = prevEnv.api
    if (prevEnv.checksum === undefined) delete process.env.PAYOS_CHECKSUM_KEY
    else process.env.PAYOS_CHECKSUM_KEY = prevEnv.checksum
  }
})
