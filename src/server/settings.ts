import { existsSync, readFileSync } from 'node:fs'

export const testMode = process.env.LENEP_USE_TEST_CONFIG === '1' && process.env.NODE_ENV !== 'production'
const testConfig = testMode && existsSync('_/thongso.md') ? readFileSync('_/thongso.md', 'utf8') : ''
function setting(key: string, label: string) {
  return process.env[key] || testConfig.match(new RegExp('^[ \\t]*' + label + ':[ \\t]*(\\S+)', 'm'))?.[1] || ''
}
export const clientId = setting('GOOGLE_CLIENT_ID', 'Client ID')
export const clientSecret = setting('GOOGLE_CLIENT_SECRET', 'Client secret')
export const project = setting('GOOGLE_PROJECT_NUMBER', 'Project number')
export const pickerKey = setting('GOOGLE_PICKER_KEY', 'API key for Google Picker API')
export const refreshTest = setting('GOOGLE_REFRESH_TOKEN', 'Refresh token')
export const webOrigin = new URL(process.env.WEB_ORIGIN || 'http://localhost:5173').origin
export const redirect = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:8000/auth/google/callback'
export const databaseUrl = process.env.DATABASE_URL || ''
export const encryptionKey = process.env.TOKEN_ENCRYPTION_KEY ||
  testConfig.match(/^TOKEN_ENCRYPTION_KEY\s+(\S+)/m)?.[1] || ''
