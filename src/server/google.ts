import type { Request, Snapshot } from '../core/docs.ts'

const docs = 'https://docs.googleapis.com/v1/documents'
const drive = 'https://www.googleapis.com/drive/v3/files'
const fileFields = 'id,name,mimeType,webViewLink,trashed,appProperties,capabilities(canEdit,canCopy,canAddChildren,canTrash)'
export const driveScope = 'https://www.googleapis.com/auth/drive.file'

export type FileInfo = {
  id: string; name: string; mimeType?: string; webViewLink?: string; trashed?: boolean
  appProperties?: Record<string, string>
  capabilities?: { canEdit?: boolean; canCopy?: boolean; canAddChildren?: boolean; canTrash?: boolean }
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

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) })
  } catch {
    throw new GoogleError(503, 'connection_uncertain')
  }
  if (!response.ok) return parseGoogleError(response)
  const data = await response.json().catch(() => null)
  if (!data) throw new GoogleError(502, 'unexpected_response')
  return data as T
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
