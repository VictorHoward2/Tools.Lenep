export const docsMime = 'application/vnd.google-apps.document'
export const textMime = 'text/plain'
export const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
export const maxImportBytes = 50_000_000

export function importMime(file: { mimeType?: string; name: string }) {
  if (file.mimeType === textMime || file.mimeType === docxMime) return file.mimeType
  if (file.mimeType && file.mimeType !== 'application/octet-stream') return undefined
  if (/\.txt$/i.test(file.name)) return textMime
  if (/\.docx$/i.test(file.name)) return docxMime
  return undefined
}
