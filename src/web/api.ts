import type { Language } from '../core/words.ts'

export class ApiError extends Error {
  reason?: string
  fieldId?: string
}

function errorMessage(data: { error?: string; errorEn?: string; reason?: string; fieldId?: string }, language: Language) {
  const message = language === 'en' ? (data.errorEn || 'The request could not be completed.') :
    (data.error || 'Chưa thể hoàn tất yêu cầu.')
  return Object.assign(new ApiError(message), { reason: data.reason, fieldId: data.fieldId })
}

export async function api<T>(path: string, language: Language, body?: unknown): Promise<T> {
  const response = await fetch('/api/' + path, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw errorMessage(data, language)
  return data as T
}

function dispositionName(header: string | null, fallback: string) {
  if (!header) return fallback
  const utf8 = header.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  if (utf8) {
    try { return decodeURIComponent(utf8) } catch { /* Ignore malformed filename*. */ }
  }
  return header.match(/filename="([^"]+)"/i)?.[1] || fallback
}

export async function fetchFile(path: string, language: Language, signal?: AbortSignal) {
  const response = await fetch('/api/' + path, { signal })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw errorMessage(data, language)
  }
  return response
}

export async function download(path: string, language: Language, fallbackName: string): Promise<void> {
  const response = await fetchFile(path, language)
  const blob = await response.blob()
  const filename = dispositionName(response.headers.get('Content-Disposition'), fallbackName)
  downloadBlob(blob, filename)
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
