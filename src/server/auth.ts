import {
  createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID, scrypt, timingSafeEqual,
} from 'node:crypto'
import { promisify } from 'node:util'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { OAuth2Client } from 'google-auth-library'
import nodemailer from 'nodemailer'
import { InputError } from '../core/docs.ts'
import { row, tx } from './db.ts'
import type { Database, Query } from './db.ts'
import { roleOf } from './admin-access.ts'
import { hasPremium } from './entitlements.ts'
import { driveScope, exchange, google, GoogleError } from './google.ts'
import type { OAuthToken } from './google.ts'
import { clientId, clientSecret, encryptionKey, pickerKey, project, redirect, refreshTest, testMode, webOrigin } from './settings.ts'

const scryptAsync = promisify(scrypt)
const issuer = 'https://accounts.google.com'
const oauth = new OAuth2Client(clientId)
const opaque = () => randomBytes(32).toString('base64url')
const digest = (value: string) => createHash('sha256').update(value).digest('base64url')
const cookieFlags = '; Path=/; HttpOnly; SameSite=Lax' + (webOrigin.startsWith('https:') ? '; Secure' : '')
const mailer = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : undefined
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const fallbackPassword = 'demo-fallback:' + randomBytes(64).toString('hex')
type Credentials = { email: string; password: string }
type GoogleIdentity = { sub: string; email?: string }
type User = { id: string; email: string | null; local: boolean; google: boolean; authenticated_at: Date }
type Connection = { subject: string; email: string | null; secret: string; expires_at: Date; revoked: boolean }
type Flow = { user_id: string | null; intent: 'login' | 'drive' | 'link'; verifier: string }
type Secret = { access: string; refresh?: string }

export class AuthError extends InputError {}

function cookie(request: FastifyRequest, name: string) {
  return request.headers.cookie?.match(new RegExp('(?:^|;\\s*)' + name + '=([a-zA-Z0-9_-]+)'))?.[1] ?? ''
}

function passwordValid(password: unknown): password is string {
  return typeof password === 'string' && password.length >= 12 && password.length <= 256
}

function normalizeEmail(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > 254 || !emailPattern.test(raw.trim())) throw new InputError('Email không hợp lệ.', "Enter a valid email address.")
  return raw.trim().toLowerCase()
}

async function hashPassword(password: string) {
  const salt = randomBytes(24).toString('hex')
  const hash = await scryptAsync(password, salt, 64) as Buffer
  return salt + ':' + hash.toString('hex')
}

async function matchesPassword(password: string, entry?: string) {
  const [salt, hash] = (entry ?? fallbackPassword).split(':')
  const computed = await scryptAsync(password, salt, 64) as Buffer
  return timingSafeEqual(computed, Buffer.from(hash, 'hex')) && !!entry
}

function key() {
  const bytes = Buffer.from(encryptionKey, 'base64url')
  if (bytes.length !== 32) throw new InputError('Cần cấu hình TOKEN_ENCRYPTION_KEY 32 byte dạng Base64URL.', "Configure TOKEN_ENCRYPTION_KEY with 32 Base64URL-encoded bytes.")
  return bytes
}

function seal(userId: string, secret: Secret) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  cipher.setAAD(Buffer.from(userId))
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(secret), 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url')
}

function unseal(userId: string, value: string): Secret {
  const stored = Buffer.from(value, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', key(), stored.subarray(0, 12))
  decipher.setAAD(Buffer.from(userId))
  decipher.setAuthTag(stored.subarray(12, 28))
  return JSON.parse(Buffer.concat([decipher.update(stored.subarray(28)), decipher.final()]).toString('utf8'))
}

export function canUnsealDriveSecret(userId: string, value: string): boolean {
  try {
    const parsed = unseal(userId, value)
    return typeof parsed?.access === 'string' && parsed.access.length > 0
  } catch {
    return false
  }
}

export async function connection(db: Query, userId: string) {
  return row<Connection>(db, 'SELECT subject,email,secret,expires_at,revoked FROM drive_connections WHERE user_id=$1', [userId])
}

export async function upsertDrive(db: Database, userId: string, identity: GoogleIdentity, token: OAuthToken) {
  await tx(db, async client => {
    await client.query('SELECT 1 FROM app_users WHERE id=$1 FOR UPDATE', [userId])
    const current = await connection(client, userId)
    const previous = current?.subject === identity.sub && !current.revoked ? unseal(userId, current.secret).refresh : undefined
    const encrypted = seal(userId, { access: token.access_token, refresh: token.refresh_token ?? previous })
    await client.query(`INSERT INTO drive_connections(user_id,subject,email,secret,expires_at)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT(user_id) DO UPDATE SET subject=EXCLUDED.subject,email=EXCLUDED.email,
      secret=EXCLUDED.secret,expires_at=EXCLUDED.expires_at,revoked=false,updated_at=now()`,
      [userId, identity.sub, identity.email, encrypted, new Date(Date.now() + token.expires_in * 1000)])
  })
}

export async function driveAccess(db: Database, userId: string, expected?: string, refreshToken = exchange) {
  const resolved = await tx(db, async client => {
    const linked = await row<Connection>(client, 'SELECT * FROM drive_connections WHERE user_id=$1 FOR UPDATE', [userId])
    if (!linked || linked.revoked || (expected && expected !== linked.subject)) return null
    const old = unseal(userId, linked.secret)
    if (linked.expires_at.getTime() > Date.now() + 45_000) return { ...linked, access: old.access }
    if (old.refresh) {
      try {
        const token = await refreshToken({
          grant_type: 'refresh_token', client_id: clientId, client_secret: clientSecret, refresh_token: old.refresh,
        })
        const secret = seal(userId, { access: token.access_token, refresh: token.refresh_token ?? old.refresh })
        await client.query('UPDATE drive_connections SET secret=$2,expires_at=$3,updated_at=now() WHERE user_id=$1',
          [userId, secret, new Date(Date.now() + token.expires_in * 1000)])
        return { ...linked, access: token.access_token }
      } catch (error) {
        if (!(error instanceof GoogleError) || error.reason !== 'invalid_grant') throw error
      }
    }
    await client.query('UPDATE drive_connections SET revoked=true WHERE user_id=$1', [userId])
    return null
  })
  if (!resolved) throw new AuthError('Hãy kết nối lại đúng tài khoản Google Drive để tiếp tục.', "Reconnect the correct Google Drive account to continue.")
  return { subject: resolved.subject, email: resolved.email, gateway: google(resolved.access), access: resolved.access }
}

export function auth(db: Database, app: FastifyInstance) {
  async function website(request: FastifyRequest) {
    const token = cookie(request, 'lenep')
    if (!token) return undefined
    return row<User>(db, `SELECT u.id,u.email,u.password_hash IS NOT NULL AS local,s.authenticated_at,
      EXISTS(SELECT 1 FROM google_identities g WHERE g.user_id=u.id) AS google FROM website_sessions s
      JOIN app_users u ON u.id=s.user_id WHERE s.digest=$1 AND s.expires_at>now()`, [digest(token)])
  }

  async function requireUser(request: FastifyRequest) {
    const user = await website(request)
    if (!user) throw new AuthError('Hãy đăng nhập LENEP để tiếp tục.', "Sign in to LENEP to continue.")
    return user
  }

  async function issue(reply: FastifyReply, userId: string) {
    const token = opaque()
    await db.query('INSERT INTO website_sessions(digest,user_id) VALUES ($1,$2)', [digest(token), userId])
    reply.header('Set-Cookie', 'lenep=' + token + '; Max-Age=1209600' + cookieFlags)
  }

  async function googleUser(identity: GoogleIdentity, linkTo?: string) {
    return tx(db, async client => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [issuer + ':' + identity.sub])
      const entry = await row<{ user_id: string }>(client, 'SELECT user_id FROM google_identities WHERE issuer=$1 AND subject=$2',
        [issuer, identity.sub])
      if (entry) {
        if (linkTo && entry.user_id !== linkTo) throw new AuthError('Danh tính Google đã liên kết với tài khoản LENEP khác.', "This Google identity is linked to another LENEP account.")
        return entry.user_id
      }
      const id = linkTo ?? randomUUID()
      if (!linkTo) await client.query('INSERT INTO app_users(id,email) VALUES ($1,$2)', [id, identity.email])
      await client.query('INSERT INTO google_identities(issuer,subject,user_id) VALUES ($1,$2,$3)', [issuer, identity.sub, id])
      return id
    })
  }

  const attempts = new Map<string, { until: number; count: number }>()
  function limit(request: FastifyRequest) {
    const now = Date.now()
    for (const [ip, value] of attempts) if (value.until <= now) attempts.delete(ip)
    const key = request.ip
    const used = attempts.get(key) ?? { until: now + 15 * 60_000, count: 0 }
    if (used.count >= 30) throw new AuthError('Quá nhiều lần thử. Hãy đợi rồi thử lại.', "Too many attempts. Wait before trying again.")
    used.count++
    attempts.set(key, used)
  }

  app.get('/api/session', async request => {
    const user = await website(request)
    const drive = user && await connection(db, user.id)
    return {
      user: user ? { email: user.email, local: user.local, google: user.google } : null,
      account: drive && !drive.revoked ? (drive.email ?? 'Google') : '',
      driveState: drive?.revoked ? 'revoked' : drive ? 'connected' : 'disconnected',
      configured: !!(clientId && clientSecret), testMode, premium: !!user && await hasPremium(db, user.id), adminRole: user ? await roleOf(db, user.id) : null,
    }
  })

  app.post<{ Body: Credentials }>('/api/auth/register', async (request, reply) => {
    limit(request)
    const email = normalizeEmail(request.body?.email)
    const password = request.body?.password
    if (!passwordValid(password)) throw new InputError('Mật khẩu phải có từ 12 đến 256 ký tự.', "Use a password from 12 to 256 characters.")
    const id = randomUUID()
    const created = await db.query('INSERT INTO app_users(id,email,password_hash) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
      [id, email, await hashPassword(password)])
    if (!created.rowCount) throw new AuthError('Email đã có tài khoản mật khẩu. Hãy đăng nhập hoặc khôi phục mật khẩu.', "A password account already uses this email. Sign in or reset your password.")
    await issue(reply, id)
    return { ok: true }
  })

  app.post<{ Body: Credentials }>('/api/auth/login', async (request, reply) => {
    limit(request)
    const email = normalizeEmail(request.body?.email)
    const password = request.body?.password
    if (!passwordValid(password)) throw new AuthError('Email hoặc mật khẩu không đúng.', "The email or password is incorrect.")
    const found = await row<{ id: string; password_hash: string }>(db,
      'SELECT id,password_hash FROM app_users WHERE lower(email)=$1 AND password_hash IS NOT NULL', [email])
    if (!await matchesPassword(password, found?.password_hash) || !found) throw new AuthError('Email hoặc mật khẩu không đúng.', "The email or password is incorrect.")
    await issue(reply, found.id)
    return { ok: true }
  })

  app.post('/api/auth/logout', async (request, reply) => {
    await db.query('DELETE FROM website_sessions WHERE digest=$1', [digest(cookie(request, 'lenep'))])
    reply.header('Set-Cookie', 'lenep=; Max-Age=0' + cookieFlags)
    return { ok: true }
  })

  app.post<{ Body: { email: string } }>('/api/auth/forgot', async request => {
    limit(request)
    if (!mailer || !process.env.SMTP_FROM) throw new InputError('Máy chủ chưa cấu hình email khôi phục.', "Password reset email is not configured.")
    const email = normalizeEmail(request.body?.email)
    const user = await row<{ id: string }>(db, 'SELECT id FROM app_users WHERE lower(email)=$1 AND password_hash IS NOT NULL', [email])
    if (user) {
      const token = opaque()
      await db.query('INSERT INTO password_resets(digest,user_id) VALUES ($1,$2)', [digest(token), user.id])
      void mailer.sendMail({
        from: process.env.SMTP_FROM, to: email, subject: 'LENEP · Đặt lại mật khẩu / Reset password',
        text: 'Mở liên kết để đặt lại mật khẩu trong 30 phút.\nUse this link within 30 minutes to reset your password.\n\n' +
          webOrigin + '/#reset=' + token,
      }).catch(() => console.error('LENEP password-reset delivery failed'))
    }
    return { ok: true }
  })

  app.post<{ Body: { token: string; password: string } }>('/api/auth/reset', async request => {
    limit(request)
    const { token, password } = request.body ?? {}
    if (!passwordValid(password) || typeof token !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(token)) {
      throw new InputError('Liên kết hoặc mật khẩu mới không hợp lệ.', "The reset link or new password is invalid.")
    }
    const passwordHash = await hashPassword(password)
    await tx(db, async client => {
      const lookup = await row<{ user_id: string }>(client,
        'SELECT user_id FROM password_resets WHERE digest=$1 AND expires_at>now()', [digest(token)])
      if (!lookup) throw new AuthError('Liên kết đã dùng hoặc hết hạn.', "The reset link has been used or has expired.")
      await client.query('SELECT id FROM app_users WHERE id=$1 FOR UPDATE', [lookup.user_id])
      const valid = await row<{ user_id: string }>(client,
        'DELETE FROM password_resets WHERE digest=$1 AND expires_at>now() RETURNING user_id', [digest(token)])
      if (!valid) throw new AuthError('Liên kết đã dùng hoặc hết hạn.', "The reset link has been used or has expired.")
      await client.query('UPDATE app_users SET password_hash=$2 WHERE id=$1', [valid.user_id, passwordHash])
      await client.query('DELETE FROM password_resets WHERE user_id=$1', [valid.user_id])
      await client.query('DELETE FROM website_sessions WHERE user_id=$1', [valid.user_id])
    })
    return { ok: true }
  })

  app.post<{ Body: { currentPassword?: string; newPassword?: string } }>('/api/auth/change-password', async (request, reply) => {
    limit(request)
    const user = await requireUser(request)
    const { currentPassword, newPassword } = request.body ?? {}
    if (!passwordValid(newPassword)) {
      throw new InputError('Mật khẩu mới phải có từ 12 đến 256 ký tự.', 'Use a new password from 12 to 256 characters.')
    }
    const found = await row<{ password_hash: string | null }>(db, 'SELECT password_hash FROM app_users WHERE id=$1', [user.id])
    if (!found?.password_hash) {
      throw new InputError('Tài khoản này đăng nhập bằng Google nên chưa dùng mật khẩu riêng.',
        'This account uses Google sign-in and does not have a local password.')
    }
    if (!passwordValid(currentPassword) || !await matchesPassword(currentPassword, found.password_hash)) {
      throw new AuthError('Mật khẩu hiện tại không đúng.', 'The current password is incorrect.')
    }
    if (currentPassword === newPassword) {
      throw new InputError('Mật khẩu mới cần khác mật khẩu hiện tại.', 'Choose a new password different from your current one.')
    }
    const passwordHash = await hashPassword(newPassword)
    const token = opaque()
    await tx(db, async client => {
      await client.query('SELECT id FROM app_users WHERE id=$1 FOR UPDATE', [user.id])
      const locked = await row<{ password_hash: string | null }>(client, 'SELECT password_hash FROM app_users WHERE id=$1', [user.id])
      if (locked?.password_hash !== found.password_hash) {
        throw new AuthError('Phiên đăng nhập vừa thay đổi. Hãy đăng nhập lại rồi thử lại.', 'Sign in again and retry changing your password.')
      }
      await client.query('UPDATE app_users SET password_hash=$2 WHERE id=$1', [user.id, passwordHash])
      await client.query('DELETE FROM password_resets WHERE user_id=$1', [user.id])
      await client.query('DELETE FROM website_sessions WHERE user_id=$1', [user.id])
      await client.query('INSERT INTO website_sessions(digest,user_id) VALUES ($1,$2)', [digest(token), user.id])
    })
    reply.header('Set-Cookie', 'lenep=' + token + '; Max-Age=1209600' + cookieFlags)
    return { ok: true }
  })

  app.get<{ Params: { intent: string } }>('/api/oauth/:intent', async (request, reply) => {
    limit(request)
    const intent = request.params.intent
    if (!clientId || !clientSecret || !['login', 'drive', 'link'].includes(intent)) throw new InputError('OAuth chưa sẵn sàng.', "Google OAuth is not configured.")
    const user = intent === 'login' ? undefined : await requireUser(request)
    if (intent === 'link' && Date.now() - user!.authenticated_at.getTime() > 10 * 60_000) {
      throw new AuthError('Hãy đăng nhập lại LENEP trước khi liên kết danh tính Google.', "Sign in to LENEP again before linking your Google identity.")
    }
    const state = opaque(), browser = opaque(), verifier = opaque()
    await db.query('INSERT INTO oauth_flows(digest,browser_digest,intent,user_id,verifier) VALUES ($1,$2,$3,$4,$5)',
      [digest(state), digest(browser), intent, user?.id, verifier])
    const params = new URLSearchParams({
      client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: 'openid email' + (intent === 'drive' ? ' ' + driveScope : ''),
      prompt: intent === 'drive' ? 'consent select_account' : 'select_account',
      state, nonce: state, code_challenge: digest(verifier), code_challenge_method: 'S256',
    })
    if (intent === 'drive') params.set('access_type', 'offline')
    reply.header('Set-Cookie', 'lenep_flow=' + browser + '; Max-Age=600' + cookieFlags)
    return reply.redirect(issuer + '/o/oauth2/v2/auth?' + params)
  })

  app.get<{ Querystring: { state?: string; code?: string } }>('/auth/google/callback', async (request, reply) => {
    const { state, code } = request.query
    if (!state || !code) return reply.redirect(webOrigin + '/?oauth=failed')
    const flow = await row<Flow>(db, 'DELETE FROM oauth_flows WHERE digest=$1 AND browser_digest=$2 AND expires_at>now() RETURNING *',
      [digest(state), digest(cookie(request, 'lenep_flow'))])
    if (!flow) return reply.redirect(webOrigin + '/?oauth=failed')
    try {
      const user = await website(request)
      if (flow.intent !== 'login' && user?.id !== flow.user_id) throw new AuthError('Phiên đăng nhập đã đổi.', "The sign-in session changed.")
      const token = await exchange({
        grant_type: 'authorization_code', client_id: clientId, client_secret: clientSecret, redirect_uri: redirect,
        code, code_verifier: flow.verifier,
      })
      if (!token.id_token) throw new AuthError('Google thiếu ID token.', "Google did not return an ID token.")
      const verified = (await oauth.verifyIdToken({ idToken: token.id_token, audience: clientId })).getPayload()
      if (!verified?.sub || (verified as { nonce?: string }).nonce !== state) throw new AuthError('Không xác minh được danh tính Google.', "The Google identity could not be verified.")
      const identity = { sub: verified.sub, email: verified.email }
      if (flow.intent === 'drive') {
        if (!token.scope?.split(' ').includes(driveScope)) throw new AuthError('Chưa cấp quyền Drive theo tệp.', "Google Drive per-file access was not granted.")
        await upsertDrive(db, user!.id, identity, token)
      } else {
        const id = await googleUser(identity, flow.intent === 'link' ? user!.id : undefined)
        if (flow.intent === 'login') await issue(reply, id)
      }
      return reply.redirect(webOrigin)
    } catch { return reply.redirect(webOrigin + '/?oauth=failed') }
  })

  app.post('/api/connect/test', async (request, reply) => {
    if (!testMode) return reply.code(404).send()
    limit(request)
    if (!refreshTest) throw new AuthError('Thiếu cấu hình tài khoản thử.', "The test account is not configured.")
    const token = await exchange({ grant_type: 'refresh_token', client_id: clientId, client_secret: clientSecret, refresh_token: refreshTest })
    if (!token.scope?.split(' ').includes(driveScope)) throw new AuthError('Tài khoản thử thiếu quyền Drive theo tệp.', "The test account lacks per-file Drive access.")
    const identity = await google(token.access_token).profile()
    const user = await website(request)
    const id = user?.id ?? await googleUser(identity)
    await upsertDrive(db, id, identity, { ...token, refresh_token: token.refresh_token ?? refreshTest })
    if (!user) await issue(reply, id)
    return { account: identity.email ?? 'Google' }
  })

  app.post('/api/disconnect', async request => {
    const user = await requireUser(request)
    await db.query('DELETE FROM drive_connections WHERE user_id=$1', [user.id])
    return { account: '' }
  })

  app.post('/api/picker', async request => {
    const user = await requireUser(request)
    if (!project || !pickerKey) throw new InputError('Cần cấu hình App ID và API key của Picker.', "Configure the Google Picker app ID and API key.")
    const drive = await driveAccess(db, user.id)
    return { accessToken: drive.access, project, pickerKey }
  })

  return { requireUser }
}
