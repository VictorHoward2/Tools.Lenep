import Fastify from 'fastify'
import webFiles from '@fastify/static'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { InputError } from '../core/docs.ts'
import { adminRoutes } from './admin.ts'
import { AdminError } from './admin-access.ts'
import { matchPublicPath, PUBLIC_SPA_PATHS } from '../web/public-routes.ts'
import { auth, AuthError } from './auth.ts'
import { batchRoutes } from './batches.ts'
import { billingRoutes, publicPlans, startBillingWorker } from './billing.ts'
import { database } from './db.ts'
import { documentRoutes } from './documents.ts'
import { GoogleError } from './google.ts'
import { logServerError, startOpsMonitor } from './ops.ts'
import { startWorker } from './save-queue.ts'
import { buildLlmsFullTxt, buildLlmsTxt, buildRobotsTxt, buildSitemapXml, renderSeoHtml } from './seo.ts'
import { databaseUrl, webOrigin } from './settings.ts'

if (!databaseUrl) throw new Error('Thiếu DATABASE_URL. Xem README.md để cấu hình và chạy migration.')
const db = database(databaseUrl)
await db.query('SELECT 1 FROM lenep_migrations LIMIT 1')
const app = Fastify({
  logger: false,
  bodyLimit: 384 * 1024,
  trustProxy: process.env.RENDER === 'true' || process.env.LENEP_TRUST_PROXY === '1'
    ? (_address, hop) => hop === 0
    : false,
})
const localAlias = webOrigin === 'http://localhost:5173' ? 'http://127.0.0.1:5173' : webOrigin
const canonicalOrigin = new URL(webOrigin)
const serveWeb = process.argv.includes('--serve-web')

app.addHook('onRequest', async (request, reply) => {
  reply.header('Cache-Control', 'no-store')
  reply.header('Referrer-Policy', 'strict-origin-when-cross-origin')
  reply.header('X-Content-Type-Options', 'nosniff')
  const pathOnly = request.url.split('?')[0]
  if (pathOnly.startsWith('/api/') || pathOnly.startsWith('/auth/') || pathOnly === '/admin' || pathOnly === '/dang-nhap') {
    reply.header('X-Robots-Tag', 'noindex, nofollow')
  }
  if (serveWeb && (request.method === 'GET' || request.method === 'HEAD') &&
      pathOnly !== '/healthz' && !pathOnly.startsWith('/api/') && !pathOnly.startsWith('/auth/')) {
    const reqHost = (request.headers.host || '').split(':')[0].toLowerCase()
    const cleanPath = pathOnly.length > 1 ? pathOnly.replace(/\/+$/, '') : '/'
    const search = request.url.includes('?') ? request.url.slice(request.url.indexOf('?')) : ''
    const wrongHost = !!reqHost && !['127.0.0.1', 'localhost'].includes(reqHost) && reqHost !== canonicalOrigin.hostname.toLowerCase()
    const trailingSlash = pathOnly.length > 1 && pathOnly.endsWith('/') && (matchPublicPath(pathOnly) !== null || cleanPath === '/admin')
    if (wrongHost || trailingSlash) {
      return reply.redirect(webOrigin + cleanPath + search, 301)
    }
  }
  if (request.method === 'POST' && request.headers.origin &&
      ![webOrigin, localAlias].includes(request.headers.origin)) {
    return reply.code(403).send({ error: 'Origin không được phép.', errorEn: 'Origin is not allowed.' })
  }
})

app.setErrorHandler((error, request, reply) => {
  if (error instanceof AdminError) return reply.code(error.status).send({ error: error.message, errorEn: error.messageEn })
  if (error instanceof AuthError) return reply.code(401).send({
    error: error.message, errorEn: error.messageEn ?? 'Sign in again or reconnect the correct Google Drive account.',
  })
  if (error instanceof InputError) return reply.code(409).send({
    error: error.message, errorEn: error.messageEn ?? 'Please review the document or the field settings.', fieldId: error.fieldId,
  })
  if (error instanceof GoogleError) {
    const messages: Record<string, [string, string]> = {
      picker_required: ['Hãy chọn đúng tệp đã dán trong Google Picker để cấp quyền theo tệp.',
        'Select the same file in Google Picker to grant file access.'],
      picker_grant_missing: ['Google chưa cấp quyền đọc tệp cho LENEP sau khi chọn. Hãy thử cấp quyền lại bằng tài khoản Drive có thể mở tệp.',
        'Google has not granted LENEP access after selection. Try granting access again with a Drive account that can open the file.'],
      google_read_unavailable: ['Google chưa cho tài khoản này đọc tệp hoặc tệp không tồn tại. Hãy đổi tài khoản, xin quyền hoặc kiểm tra URL.',
        'This Google account cannot read the file, or it no longer exists. Switch accounts, ask for access, or check the URL.'],
      google_open_retry: ['Google tạm thời chưa phản hồi. Hãy thử mở tài liệu lại sau ít giây.',
        'Google is temporarily unavailable. Try opening the document again in a few seconds.'],
      drive_import_supported: ['Chuyển tệp thành Google Docs để đánh dấu và chỉnh sửa.', 'Convert the file to Google Docs to mark and edit it.'],
      drive_import_download_disabled: ['Google Drive đang chặn tải xuống tệp này. Hãy xin chủ tệp cho phép tải xuống để chuyển đổi.',
        'Google Drive blocks downloads for this file. Ask the owner to allow downloads so it can be converted.'],
      drive_import_too_large: ['Tệp vượt giới hạn chuyển đổi 50 MB của Google Docs.', 'The file exceeds the 50 MB Google Docs conversion limit.'],
      drive_import_retry: ['Chưa xác nhận được kết quả chuyển đổi. Bấm Chuyển thành Google Docs để kiểm tra và tiếp tục.',
        'The conversion result is still unconfirmed. Select Convert to Google Docs to check and continue.'],
      drive_sample_retry: ['Mẫu đang được tạo hoặc chờ xác minh. Hãy bấm lại để mở hợp đồng mẫu.',
        'The sample is being created or verified. Try the sample button again to open it.'],
    }
    const [vi, en] = messages[error.reason] ?? ['Google không hoàn tất yêu cầu. Hãy kiểm tra trạng thái và quyền.',
      'Google could not complete the request. Check the connection and permissions.']
    return reply.code(error.status).send({ error: vi, errorEn: en, reason: error.reason })
  }
  logServerError('http_error', error, { method: request.method, path: request.url.split('?')[0], status: 500 })
  return reply.code(500).send({ error: 'Có lỗi khi xử lý yêu cầu.', errorEn: 'The request could not be completed.' })
})

const { requireUser } = auth(db, app)
documentRoutes(db, app, requireUser)
batchRoutes(db, app, requireUser)
billingRoutes(db, app, requireUser)
adminRoutes(db, app, requireUser)
app.get('/healthz', async (_request, reply) => {
  try {
    await db.query('SELECT 1')
    return { status: 'ok' }
  } catch {
    return reply.code(503).send({ status: 'unavailable' })
  }
})
app.get('/robots.txt', async (_request, reply) => {
  reply.header('Cache-Control', 'public, max-age=3600')
  return reply.type('text/plain; charset=utf-8').send(buildRobotsTxt(webOrigin))
})
app.get('/sitemap.xml', async (_request, reply) => {
  reply.header('Cache-Control', 'public, max-age=3600')
  return reply.type('application/xml; charset=utf-8').send(buildSitemapXml(webOrigin))
})
app.get('/llms.txt', async (_request, reply) => {
  reply.header('Cache-Control', 'public, max-age=3600')
  return reply.type('text/markdown; charset=utf-8').send(buildLlmsTxt(webOrigin, publicPlans()))
})
app.get('/llms-full.txt', async (_request, reply) => {
  reply.header('Cache-Control', 'public, max-age=3600')
  return reply.type('text/markdown; charset=utf-8').send(buildLlmsFullTxt(webOrigin, publicPlans()))
})
if (serveWeb) {
  const webRoot = fileURLToPath(new URL('../../dist/web/', import.meta.url))
  const templateHtml = await readFile(new URL('../../dist/web/index.html', import.meta.url), 'utf8')
  await app.register(webFiles, { root: webRoot, index: false })
  for (const routePath of ['/', ...PUBLIC_SPA_PATHS, '/admin'] as const) {
    app.get(routePath, async (_request, reply) => {
      return reply.type('text/html; charset=utf-8').send(renderSeoHtml(templateHtml, routePath, webOrigin, publicPlans()))
    })
  }
}
const stop = startWorker(db)
const stopBilling = startBillingWorker(db)
const stopOps = startOpsMonitor(db)
app.addHook('onClose', async () => { await Promise.all([stop(), stopBilling(), stopOps()]); await db.end() })
const port = Number(process.env.LENEP_PORT || process.env.PORT || 8000)
const host = process.env.LENEP_HOST || '127.0.0.1'
await app.listen({ port, host })
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void app.close())
console.log('LENEP API · http://localhost:' + port)
