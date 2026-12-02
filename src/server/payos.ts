import { createHmac, timingSafeEqual } from 'node:crypto'
import { webOrigin } from './settings.ts'

type ProviderLink = {
  id: string; orderCode: number; amount: number; amountPaid: number; amountRemaining: number
  status: string; currency?: string; transactions?: { transactionDateTime?: string }[]
}
export type PaymentLink = ProviderLink & { url?: string; settledAt?: Date }
type LinkRequest = { orderCode: number; amount: number; expires: Date; orderId: string }

function sorted(data: object) {
  return Object.fromEntries(Object.entries(data).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
}

export function payosSignature(data: object, key: string) {
  const message = Object.entries(sorted(data)).filter(([, value]) => value !== undefined).map(([field, value]) => {
    const text = Array.isArray(value) ? JSON.stringify(value.map(item => item && typeof item === 'object' ? sorted(item) : item)) :
      value === null || value === 'null' || value === 'undefined' ? '' : String(value)
    return field + '=' + text
  }).join('&')
  return createHmac('sha256', key).update(message).digest('hex')
}

export function verifiedSignature(data: object, signature: unknown, key: string) {
  return typeof signature === 'string' && /^[a-f0-9]{64}$/i.test(signature) &&
    timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(payosSignature(data, key), 'hex'))
}

const endpoint = 'https://api-merchant.payos.vn/v2/payment-requests'
export function paymentProvider() {
  const client = process.env.PAYOS_CLIENT_ID, apiKey = process.env.PAYOS_API_KEY, checksum = process.env.PAYOS_CHECKSUM_KEY
  if (!client || !apiKey || !checksum) return undefined
  async function call<T>(method: string, path = '', payload?: object) {
    const response = await fetch(endpoint + path, {
      method, headers: { 'x-client-id': client!, 'x-api-key': apiKey!, 'Content-Type': 'application/json' },
      body: payload === undefined ? undefined : JSON.stringify(payload), signal: AbortSignal.timeout(8000),
    })
    const result = await response.json()
    if (method === 'GET' && (response.status === 404 || result?.code === '101')) return undefined
    if (!response.ok || result?.code !== '00' || !result.data) throw new Error('payOS request failed')
    return result.data as T
  }
  return {
    async create(order: LinkRequest): Promise<PaymentLink> {
      const url = new URL('/', webOrigin)
      url.searchParams.set('billing', order.orderId)
      const data = {
        amount: order.amount, orderCode: order.orderCode, description: 'LENEP',
        returnUrl: url.href, cancelUrl: url.href,
      }
      const result = await call<{ paymentLinkId: string; checkoutUrl: string; orderCode: number; amount: number; currency: string }>('POST', '', {
        ...data, expiredAt: Math.floor(order.expires.getTime() / 1000), signature: payosSignature(data, checksum),
      })
      if (!result || result.orderCode !== order.orderCode || result.amount !== order.amount || result.currency !== 'VND') throw new Error('payOS order mismatch')
      return { id: result.paymentLinkId, orderCode: result.orderCode, amount: result.amount, currency: result.currency,
        amountPaid: 0, amountRemaining: result.amount, status: 'PENDING', url: result.checkoutUrl }
    },
    async lookup(code: number): Promise<PaymentLink | undefined> {
      const result = await call<ProviderLink>('GET', '/' + code)
      if (!result) return undefined
      const dates = Array.isArray(result.transactions) ? result.transactions.flatMap(transaction => {
        const text = transaction.transactionDateTime
        if (typeof text !== 'string') return []
        const value = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text) ?
          text.replace(' ', 'T') + '+07:00' : text)
        return Number.isNaN(value.getTime()) ? [] : [value.getTime()]
      }) : []
      return { ...result, url: 'https://pay.payos.vn/web/' + encodeURIComponent(result.id),
        ...(dates.length ? { settledAt: new Date(Math.max(...dates)) } : {}) }
    },
    validWebhook(data: object, signature: unknown) { return verifiedSignature(data, signature, checksum) },
  }
}
export type PaymentProvider = NonNullable<ReturnType<typeof paymentProvider>>
