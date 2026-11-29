import type { Language } from '../core/words.ts'

export class ApiError extends Error {
  reason?: string
  fieldId?: string
}

export async function api<T>(path: string, language: Language, body?: unknown): Promise<T> {
  const response = await fetch('/api/' + path, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = language === 'en' ? (data.errorEn || 'The request could not be completed.') :
      (data.error || 'Chưa thể hoàn tất yêu cầu.')
    throw Object.assign(new ApiError(message), { reason: data.reason, fieldId: data.fieldId })
  }
  return data as T
}
