import Fastify from 'fastify'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { allTabs, blocksFor, InputError, ordered, resolve } from '../core/docs.ts'
import type { Occurrence, Selection, Snapshot } from '../core/docs.ts'
import { driveScope, exchange, google, GoogleError } from './google.ts'
import { buildPreview, mark, savePreview } from './workflow.ts'
import type { Preview } from './workflow.ts'

const app = Fastify({ logger: false, bodyLimit: 128 * 1024 })
const dataDir = '.lenep'
const testMode = process.env.LENEP_USE_TEST_CONFIG === '1'
const settings = testMode ? readFileSync('_/thongso.md', 'utf8') : ''
function setting(key: string, label: string) {
  return process.env[key] || settings.match(new RegExp('^[ \\t]*' + label + ':[ \\t]*(\\S+)', 'm'))?.[1] || ''
}
const clientId = setting('GOOGLE_CLIENT_ID', 'Client ID')
const clientSecret = setting('GOOGLE_CLIENT_SECRET', 'Client secret')
const project = setting('GOOGLE_PROJECT_NUMBER', 'Project number')
const pickerKey = process.env.GOOGLE_PICKER_KEY ||
  settings.match(/^\s*API key for Google Picker API:[ \t]*(\S+)/m)?.[1] || ''
const webOrigin = process.env.WEB_ORIGIN || 'http://localhost:5173'
const redirect = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:8000/auth/google/callback'
const idPattern = /^[a-zA-Z0-9_-]{5,160}$/
const opPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/

type Account = { sub: string; email?: string; access: string; refresh?: string; expires: number }
type Session = { oauthState?: string; account?: Account; previews: Map<string, Preview> }
type Operation = { input: string; target?: string; state: 'pending' | 'done' | 'blocked'; message?: string }
type Store = { templates: Record<string, Occurrence[]>; operations: Record<string, Operation> }
const sessions = new Map<string, Session>()

function session(request: FastifyRequest, reply: FastifyReply) {
  const current = request.headers.cookie?.match(/(?:^|;\s*)lenep=([a-f0-9-]+)/)?.[1]
  const existing = current && sessions.get(current)
  if (existing) return existing
  const id = randomUUID()
  const next: Session = { previews: new Map() }
  sessions.set(id, next)
  reply.header('Set-Cookie', 'lenep=' + id + '; Path=/; HttpOnly; SameSite=Lax')
  return next
}

async function account(state: Session) {
  if (!state.account) throw new InputError('Hãy kết nối Google trước khi mở tài liệu.')
  const current = state.account
  if (current.expires > Date.now() + 45_000) return current
  if (!current.refresh) throw new InputError('Phiên Google hết hạn. Hãy kết nối lại.')
  try {
    const token = await exchange({
      grant_type: 'refresh_token', client_id: clientId, client_secret: clientSecret, refresh_token: current.refresh,
    })
    current.access = token.access_token
    current.expires = Date.now() + token.expires_in * 1000
    current.refresh = token.refresh_token || current.refresh
    return current
  } catch (error) {
    if (error instanceof GoogleError && error.reason === 'invalid_grant') {
      state.account = undefined
      throw new InputError('Google đã thu hồi quyền. Hãy kết nối lại.')
    }
    throw error
  }
}

function storeFor(sub: string) {
  const path = dataDir + '/' + createHash('sha256').update(sub).digest('hex') + '.json'
  function read(): Store {
    return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { templates: {}, operations: {} }
  }
  function update(edit: (store: Store) => void) {
    const value = read()
    edit(value)
    mkdirSync(dataDir, { recursive: true, mode: 0o700 })
    writeFileSync(path + '.tmp', JSON.stringify(value), { mode: 0o600 })
    renameSync(path + '.tmp', path)
  }
  return { read, update }
}

function docId(value: unknown) {
  if (typeof value !== 'string') throw new InputError('Hãy nhập liên kết Google Docs.')
  if (idPattern.test(value)) return value
  let url: URL
  try { url = new URL(value) } catch { throw new InputError('Liên kết Google Docs không hợp lệ.') }
  const match = url.hostname === 'docs.google.com' && url.protocol === 'https:' &&
    url.pathname.match(/^\/document\/d\/([A-Za-z0-9_-]+)(?:\/|$)/)
  if (!match || !idPattern.test(match[1])) throw new InputError('Liên kết Google Docs không hợp lệ.')
  return match[1]
}

function publicDoc(doc: Snapshot, occurrences: Occurrence[], editable = true) {
  let anchorError = ''
  const fields = occurrences.flatMap(occurrence => {
    try {
      return [{ ...occurrence, range: resolve(doc, occurrence).range }]
    } catch (error) {
      if (error instanceof InputError) anchorError = error.message
      return []
    }
  })
  return {
    id: doc.documentId, title: doc.title, revisionId: doc.revisionId, editable,
    tabs: allTabs(doc.tabs).map(({ tab, path }) => ({
      id: tab.tabProperties.tabId, title: tab.tabProperties.title, path, blocks: blocksFor(tab),
    })),
    fields, anchorError,
  }
}

async function connected(request: FastifyRequest, reply: FastifyReply) {
  const state = session(request, reply)
  const user = await account(state)
  return { state, user, gateway: google(user.access), store: storeFor(user.sub) }
}

app.addHook('onRequest', async (request, reply) => {
  reply.header('Cache-Control', 'no-store')
  if (request.method === 'POST' && request.headers.origin &&
      !new Set([webOrigin, 'http://127.0.0.1:5173']).has(request.headers.origin)) {
    return reply.code(403).send({ error: 'Origin không được phép.' })
  }
})

app.setErrorHandler((error, _request, reply) => {
  if (error instanceof InputError) return reply.code(409).send({ error: error.message })
  if (error instanceof GoogleError) {
    let message = 'Google không hoàn tất yêu cầu. Hãy kiểm tra lại trạng thái và quyền.'
    if (error.reason === 'appNotAuthorizedToFile') message = 'LENEP chưa được cấp quyền cho tệp. Hãy chọn đúng tệp trong Picker.'
    else if (error.status === 404) message = 'Google chưa đọc được tệp này. Hãy thử Picker bằng đúng tài khoản, rồi kiểm tra URL hoặc xin quyền đọc.'
    return reply.code(error.status).send({ error: message, reason: error.reason })
  }
  return reply.code(500).send({ error: 'Có lỗi khi xử lý tài liệu.' })
})

app.get('/api/session', async (request, reply) => {
  const state = session(request, reply)
  return { account: state.account?.email ?? (state.account ? 'Google' : ''), configured: !!(clientId && clientSecret), testMode }
})

app.post('/api/connect/test', async (request, reply) => {
  if (!testMode) return reply.code(404).send()
  const refresh = setting('GOOGLE_REFRESH_TOKEN', 'Refresh token')
  if (!refresh) throw new InputError('Thiếu refresh token thử.')
  const next = await exchange({
    grant_type: 'refresh_token', client_id: clientId, client_secret: clientSecret, refresh_token: refresh,
  })
  const identity = await google(next.access_token).profile()
  const state = session(request, reply)
  state.previews.clear()
  state.account = { ...identity, access: next.access_token, refresh, expires: Date.now() + next.expires_in * 1000 }
  return { account: identity.email ?? 'Google' }
})

app.get('/api/connect/google', async (request, reply) => {
  if (!clientId || !clientSecret) throw new InputError('Hãy cấu hình OAuth Google trong môi trường cục bộ.')
  const state = session(request, reply)
  state.oauthState = randomUUID()
  const params = new URLSearchParams({
    client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: 'openid email ' + driveScope,
    access_type: 'offline', prompt: 'consent select_account', state: state.oauthState,
  })
  return reply.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + params)
})

app.get<{ Querystring: { code?: string; state?: string } }>('/auth/google/callback', async (request, reply) => {
  const state = session(request, reply)
  const expected = state.oauthState
  state.oauthState = undefined
  if (!expected || request.query.state !== expected || !request.query.code) {
    return reply.redirect(webOrigin + '/?oauth=failed')
  }
  try {
    const next = await exchange({
      grant_type: 'authorization_code', client_id: clientId, client_secret: clientSecret,
      redirect_uri: redirect, code: request.query.code,
    })
    if (!next.scope?.split(' ').includes(driveScope)) return reply.redirect(webOrigin + '/?oauth=failed')
    const identity = await google(next.access_token).profile()
    const refresh = next.refresh_token ?? (state.account?.sub === identity.sub ? state.account.refresh : undefined)
    state.previews.clear()
    state.account = { ...identity, access: next.access_token, refresh, expires: Date.now() + next.expires_in * 1000 }
    return reply.redirect(webOrigin)
  } catch {
    return reply.redirect(webOrigin + '/?oauth=failed')
  }
})

app.post('/api/disconnect', async (request, reply) => {
  const state = session(request, reply)
  state.account = undefined
  state.previews.clear()
  return { account: '' }
})

app.post('/api/picker', async (request, reply) => {
  const { user } = await connected(request, reply)
  if (!project || !pickerKey) throw new InputError('Hãy cấu hình App ID và API key của Google Picker.')
  return { accessToken: user.access, project, pickerKey }
})

app.get('/api/fixture', async (request, reply) => {
  if (!testMode || !existsSync(dataDir + '/google-evidence.json')) return reply.code(404).send()
  await connected(request, reply)
  const evidence = JSON.parse(readFileSync(dataDir + '/google-evidence.json', 'utf8'))
  return { url: evidence.status === 'passed' ? evidence.output : evidence.source }
})

app.post<{ Body: { url: string } }>('/api/open', async (request, reply) => {
  const { gateway, store } = await connected(request, reply)
  const id = docId(request.body?.url)
  const file = await gateway.file(id)
  if (file.mimeType !== 'application/vnd.google-apps.document' || file.trashed) throw new InputError('Hãy chọn một Google Docs đang hoạt động.')
  return publicDoc(await gateway.get(id), store.read().templates[id] ?? [], !!file.capabilities?.canEdit)
})

app.post<{ Body: { id: string; revisionId: string; selections: Selection[] } }>('/api/mark', async (request, reply) => {
  const { gateway, store } = await connected(request, reply)
  const body = request.body
  const id = docId(body?.id)
  if (!Array.isArray(body?.selections) || body.selections.some(item => !item?.range)) throw new InputError('Vùng chọn không hợp lệ.')
  const doc = await gateway.get(id)
  if (doc.revisionId !== body.revisionId) throw new InputError('Tài liệu đã thay đổi. Hãy mở lại trước khi đánh dấu.')
  const { marked, occurrences } = await mark(gateway, doc, body.selections)
  store.update(data => { data.templates[id] = occurrences })
  return publicDoc(marked, occurrences)
})

app.post<{ Body: { id: string; values: [string, string][] } }>('/api/preview', async (request, reply) => {
  const { state, gateway, store } = await connected(request, reply)
  const id = docId(request.body?.id)
  const occurrences = store.read().templates[id]
  if (!occurrences?.length || !Array.isArray(request.body?.values) ||
    request.body.values.some(pair => !Array.isArray(pair) || pair.length !== 2 ||
      !pair.every(value => typeof value === 'string'))) throw new InputError('Hãy lưu cấu hình và nhập giá trị trước.')
  const preview = buildPreview(await gateway.get(id), occurrences, new Map(request.body.values))
  const key = randomUUID()
  if (state.previews.size >= 30) state.previews.delete(state.previews.keys().next().value!)
  state.previews.set(key, preview)
  return { id: key, rows: preview.rows, operationKey: randomUUID() }
})

type SaveBody = { id: string; key: string; mode: 'copy' | 'existing'; title: string; folder?: string }
app.post<{ Body: SaveBody }>('/api/save', async (request, reply) => {
  const { state, gateway, store } = await connected(request, reply)
  const body = request.body
  if (!opPattern.test(body?.key) || !['copy', 'existing'].includes(body?.mode) ||
      typeof body?.title !== 'string' || !body.title.trim() || body.title.length > 200 ||
      (body.folder && !idPattern.test(body.folder))) throw new InputError('Ý định lưu không hợp lệ.')
  const input = ordered(body)
  const previous = store.read().operations[body.key]
  if (previous) {
    if (previous.input !== input) throw new InputError('Ý định lưu đã được dùng với dữ liệu khác.')
    if (previous.state === 'done') return { id: previous.target }
    return reply.code(409).send({ error: previous.message ?? 'Đang xác minh kết quả. Không gửi lại lệnh ghi.', target: previous.target })
  }
  const preview = state.previews.get(body.id)
  if (!preview) throw new InputError('Hãy tạo bản xem trước mới.')
  const operation: Operation = { state: 'pending', input }
  const persist = () => store.update(data => { data.operations[body.key] = operation })
  persist()
  try {
    const { result, occurrences } = await savePreview(gateway, preview, {
      ...body, onCopy: id => { operation.target = id; persist() },
      onWriteIntent: id => { operation.target = id; persist() },
    })
    operation.target = result.documentId
    operation.state = 'done'
    store.update(data => {
      data.operations[body.key] = operation
      data.templates[result.documentId] = occurrences
    })
    return { id: result.documentId, doc: publicDoc(result, occurrences) }
  } catch (error) {
    operation.state = 'blocked'
    operation.message = error instanceof InputError ? error.message :
      'Chưa xác nhận được lần ghi. Hãy kiểm tra bản Google Docs trước khi thử lại.'
    persist()
    return reply.code(409).send({ error: operation.message, target: operation.target })
  }
})

await app.listen({ port: 8000, host: '127.0.0.1' })
console.log('LENEP API · http://localhost:8000')
