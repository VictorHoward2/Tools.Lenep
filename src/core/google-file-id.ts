export const filePattern = /^[a-zA-Z0-9_-]{5,160}$/

export function googleFileId(value: unknown) {
  if (typeof value !== 'string') return undefined
  const input = value.trim()
  if (filePattern.test(input)) return input
  let url: URL
  try { url = new URL(input) } catch { return undefined }
  if (url.protocol !== 'https:') return undefined

  let id: string | null | undefined
  if (url.hostname === 'docs.google.com') {
    id = url.pathname.match(/^\/document\/d\/([A-Za-z0-9_-]+)(?:\/|$)/)?.[1]
  } else if (url.hostname === 'drive.google.com') {
    id = url.pathname === '/open' ? url.searchParams.get('id') :
      url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/|$)/)?.[1]
  }
  return id && filePattern.test(id) ? id : undefined
}
