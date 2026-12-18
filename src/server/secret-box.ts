import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { InputError } from '../core/docs.ts'
import { encryptionKey } from './settings.ts'

function key() {
  const bytes = Buffer.from(encryptionKey, 'base64url')
  if (bytes.length !== 32) throw new InputError('Cần cấu hình TOKEN_ENCRYPTION_KEY 32 byte dạng Base64URL.', 'Configure TOKEN_ENCRYPTION_KEY with 32 Base64URL-encoded bytes.')
  return bytes
}

export function seal(scope: string, secret: unknown) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  cipher.setAAD(Buffer.from(scope))
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(secret), 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url')
}

export function unseal<T>(scope: string, value: string): T {
  const stored = Buffer.from(value, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', key(), stored.subarray(0, 12))
  decipher.setAAD(Buffer.from(scope))
  decipher.setAuthTag(stored.subarray(12, 28))
  return JSON.parse(Buffer.concat([decipher.update(stored.subarray(28)), decipher.final()]).toString('utf8'))
}
