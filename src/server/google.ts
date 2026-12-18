import type { Request, Snapshot } from '../core/docs.ts'
import { docsMime, maxImportBytes } from '../core/document-formats.ts'

const docs = 'https://docs.googleapis.com/v1/documents'
const drive = 'https://www.googleapis.com/drive/v3/files'
const uploadDrive = 'https://www.googleapis.com/upload/drive/v3/files'
const fileFields = 'id,name,mimeType,webViewLink,trashed,appProperties,version,md5Checksum,size,capabilities(canEdit,canCopy,canAddChildren,canTrash,canDownload)'
export const driveScope = 'https://www.googleapis.com/auth/drive.file'

export type FileInfo = {
  id: string; name: string; mimeType?: string; webViewLink?: string; trashed?: boolean
  version?: string; md5Checksum?: string; size?: string
  appProperties?: Record<string, string>
  capabilities?: { canEdit?: boolean; canCopy?: boolean; canAddChildren?: boolean; canTrash?: boolean; canDownload?: boolean }
}

export class GoogleError extends Error {
  status: number
  reason: string
  detail?: string

  constructor(status: number, reason: string, detail?: string) {
    super('Google API: ' + status + ' (' + reason + ')')
    this.status = status
    this.reason = reason
    this.detail = detail
  }
}

async function parseGoogleError(response: Response): Promise<never> {
  const data = await response.json().catch(() => null)
  const details = data?.error?.details
  const info = Array.isArray(details) ? details.find((item: { [key: string]: unknown }) =>
    item?.['@type'] === 'type.googleapis.com/google.rpc.ErrorInfo' && typeof item.reason === 'string') : undefined
  const reason = typeof data?.error === 'string' ? data.error :
    data?.error?.errors?.[0]?.reason ?? info?.reason ?? data?.error?.status ?? 'unexpected_response'
  throw new GoogleError(response.ok ? 502 : response.status, reason, data?.error?.message)
}

async function googleFetch(url: string, init?: RequestInit, timeout = 20_000) {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) })
  } catch {
    throw new GoogleError(503, 'connection_uncertain')
  }
}

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await googleFetch(url, init)
  if (!response.ok) return parseGoogleError(response)
  const data = await response.json().catch(() => null)
  if (!data) throw new GoogleError(502, 'unexpected_response')
  return data as T
}

function checkedUploadUrl(value: string | null) {
  const url = value && URL.canParse(value) ? new URL(value) : undefined
  if (!url || url.origin !== 'https://www.googleapis.com' || url.username || url.password ||
      url.pathname !== '/upload/drive/v3/files' || !url.searchParams.get('upload_id')) {
    throw new GoogleError(502, 'unexpected_response')
  }
  return url.href
}

export type Spreadsheet = {
  properties: { title: string }
  sheets: { properties: { sheetId: number; title: string; gridProperties?: { rowCount: number; columnCount: number } }
    data?: { rowData?: { values?: { formattedValue?: string; effectiveValue?: { numberValue?: number; errorValue?: unknown }
      effectiveFormat?: { numberFormat?: { type?: string } } }[] }[] }[] }[]
}

export type OAuthToken = { access_token: string; refresh_token?: string; scope?: string; expires_in: number; id_token?: string }
export function exchange(parameters: Record<string, string>) {
  return json<OAuthToken>('https://oauth2.googleapis.com/token', {
    method: 'POST', body: new URLSearchParams(parameters),
  })
}

export function google(token: string) {
  const auth = { Authorization: 'Bearer ' + token }
  async function uploadStatus(session: string, range: string, media?: Buffer, mimeType?: string): Promise<{ id: string } | { offset: number } | undefined> {
    const response = await googleFetch(checkedUploadUrl(session), {
      method: 'PUT', redirect: 'manual',
      headers: { ...auth, 'Content-Range': range, 'Content-Length': String(media?.length ?? 0), ...(mimeType ? { 'Content-Type': mimeType } : {}) },
      body: media && new Uint8Array(media),
    }, 60_000)
    if (response.status === 404 || response.status === 410) return undefined
    if (response.status === 308) {
      const end = response.headers.get('range')?.match(/^bytes=0-(\d+)$/)?.[1]
      return { offset: end === undefined ? 0 : Number(end) + 1 }
    }
    if (!response.ok) return parseGoogleError(response)
    const result = await response.json().catch(() => null) as FileInfo | null
    if (!result?.id || result.mimeType !== docsMime) throw new GoogleError(502, 'unexpected_response')
    return { id: result.id }
  }

  function request<T>(url: string, method = 'GET', body?: unknown) {
    return json<T>(url, {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  }
  return {
    spreadsheet: (id: string, range?: string) => request<Spreadsheet>(
      'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id) + '?' + new URLSearchParams({
        fields: range ? 'properties(title),sheets(properties(sheetId,title),data(rowData(values(formattedValue,effectiveValue,effectiveFormat(numberFormat)))))'
          : 'properties(title),sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)))',
        ...(range ? { ranges: range } : {}),
      })),
    profile: () => request<{ sub: string; email?: string }>('https://openidconnect.googleapis.com/v1/userinfo'),
    get: (id: string, readOnly = false) => request<Snapshot>(docs + '/' + encodeURIComponent(id) +
      '?includeTabsContent=true&suggestionsViewMode=' + (readOnly ? 'PREVIEW_WITHOUT_SUGGESTIONS' : 'SUGGESTIONS_INLINE')),
    batch: (id: string, revision: string, requests: Request[]) =>
      request(docs + '/' + encodeURIComponent(id) + ':batchUpdate', 'POST', {
        writeControl: { requiredRevisionId: revision }, requests,
      }),
    file: (id: string) => request<FileInfo>(drive + '/' + encodeURIComponent(id) +
      '?supportsAllDrives=true&fields=' + fileFields),
    downloadForImport: async (id: string) => {
      const response = await googleFetch(drive + '/' + encodeURIComponent(id) + '?alt=media&supportsAllDrives=true', { headers: auth }, 60_000)
      if (!response.ok) return parseGoogleError(response)
      const reader = response.body?.getReader()
      if (!reader) return Buffer.alloc(0)
      const chunks: Uint8Array[] = []
      let size = 0
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          size += value.byteLength
          if (size > maxImportBytes) {
            await reader.cancel().catch(() => {})
            throw new GoogleError(413, 'drive_import_too_large')
          }
          chunks.push(value)
        }
      } catch (error) {
        if (error instanceof GoogleError) throw error
        throw new GoogleError(503, 'connection_uncertain')
      } finally { reader.releaseLock() }
      return Buffer.concat(chunks, size)
    },
    startDocumentImport: async (name: string, mimeType: string, size: number, marker: string) => {
      const response = await googleFetch(uploadDrive + '?' + new URLSearchParams({ uploadType: 'resumable', fields: 'id,mimeType' }), {
        method: 'POST', headers: { ...auth, 'Content-Type': 'application/json', 'X-Upload-Content-Type': mimeType,
          'X-Upload-Content-Length': String(size) },
        body: JSON.stringify({ name, mimeType: docsMime, appProperties: { lenepOperation: marker } }),
      })
      if (!response.ok) return parseGoogleError(response)
      return checkedUploadUrl(response.headers.get('location'))
    },
    documentImportStatus: (session: string) => uploadStatus(session, 'bytes */*'),
    finishDocumentImport: (session: string, media: Buffer, offset: number, mimeType: string) =>
      uploadStatus(session, `bytes ${offset}-${media.length - 1}/${media.length}`, media.subarray(offset), mimeType),
    create: (name: string, mimeType: string, parent?: string) =>
      request<FileInfo>(drive + '?fields=' + fileFields, 'POST', {
        name, mimeType, ...(parent ? { parents: [parent] } : {}),
      }),
    copy: (id: string, name: string, key: string, parent?: string, operationKey?: string) =>
      request<FileInfo>(drive + '/' + encodeURIComponent(id) + '/copy?supportsAllDrives=true&fields=' +
        fileFields, 'POST', {
          name, appProperties: { lenepOperation: key, ...(operationKey ? { lenepOperationKey: operationKey } : {}) },
          parents: [parent || 'root'],
        }),
    findCopies: async (key: string) => {
      const files: FileInfo[] = []
      let incomplete = false
      let page = ''
      do {
        const params = new URLSearchParams({
          q: "trashed = false and appProperties has { key='lenepOperation' and value='" + key + "' }",
          fields: 'nextPageToken,incompleteSearch,files(' + fileFields + ')',
          corpora: 'user', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true',
          ...(page ? { pageToken: page } : {}),
        })
        const result = await request<{ files: FileInfo[]; nextPageToken?: string; incompleteSearch?: boolean }>(
          drive + '?' + params)
        files.push(...result.files)
        incomplete ||= !!result.incompleteSearch
        page = result.nextPageToken ?? ''
      } while (page && files.length < 2)
      return { files, incomplete }
    },
    exportPdf: async (id: string): Promise<Buffer> => {
      let response: Response
      try {
        response = await fetch(
          drive + '/' + encodeURIComponent(id) + '/export?' + new URLSearchParams({ mimeType: 'application/pdf' }),
          { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(30_000) },
        )
      } catch {
        throw new GoogleError(503, 'connection_uncertain')
      }
      if (!response.ok) return parseGoogleError(response)
      return Buffer.from(await response.arrayBuffer())
    },
  }
}

export type Google = ReturnType<typeof google>
