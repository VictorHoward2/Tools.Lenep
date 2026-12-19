import { createHash } from 'node:crypto'
import { docsMime, importMime, maxImportBytes, textMime } from '../core/document-formats.ts'
import { InputError } from '../core/docs.ts'
import { driveAccess } from './auth.ts'
import { row } from './db.ts'
import type { Database } from './db.ts'
import { fileId } from './document-service.ts'
import type { DriveAccessFn } from './document-service.ts'
import { GoogleError } from './google.ts'
import { seal, unseal } from './secret-box.ts'

const sampleName = 'LENEP · Hợp đồng dịch vụ mẫu'
const sampleContent = Buffer.from([
  'HỢP ĐỒNG DỊCH VỤ MẪU',
  'Tài liệu dùng thử LENEP. Tên và giá trị dưới đây là dữ liệu giả.',
  '',
  'Số hợp đồng: DV-001',
  'Bên cung cấp: Công ty Mẫu Bình Minh',
  'Khách hàng: Nguyễn Minh An',
  '',
  'Điều 1. Phạm vi dịch vụ',
  'Bên cung cấp chuẩn bị và bàn giao bộ tài liệu hướng dẫn cho khách hàng.',
  '',
  'Điều 2. Phí dịch vụ',
  'Phí trọn gói: 3.750.000 đồng.',
  '',
  'Điều 3. Bàn giao',
  'Hai bên xác nhận kết quả sau khi đối chiếu danh mục tài liệu.',
  '',
].join('\n'))

export async function importDocument(db: Database, userId: string, url: unknown, access: DriveAccessFn = driveAccess) {
  const sourceId = fileId(url)
  const { gateway, subject } = await access(db, userId)
  const source = await gateway.file(sourceId)
  const mimeType = importMime(source)
  if (source.trashed || !mimeType) throw new InputError('Hãy chọn tệp .txt hoặc .docx đang hoạt động trong Drive.', 'Choose an active .txt or .docx file in Drive.')
  if (source.capabilities?.canDownload === false) throw new GoogleError(403, 'drive_import_download_disabled')
  if (Number(source.size) > maxImportBytes) throw new GoogleError(413, 'drive_import_too_large')
  const version = source.version ?? source.md5Checksum
  if (!version) throw new GoogleError(502, 'unexpected_response')

  const name = source.name.replace(/\.(txt|docx)$/i, '').trim() || source.name
  return uploadDocument(db, userId, gateway, {
    identity: ['document-import', subject, sourceId, version],
    name,
    mimeType,
    retryReason: 'drive_import_retry',
    content: async () => {
      const downloaded = await gateway.downloadForImport(sourceId)
      const current = await gateway.file(sourceId)
      if (current.trashed || (current.version ?? current.md5Checksum) !== version) {
        throw new InputError('Tệp nguồn đã thay đổi. Hãy mở lại rồi chuyển đổi.', 'The source file changed. Reopen it and try the conversion again.')
      }
      if (downloaded.length) return downloaded
      if (mimeType === textMime) return Buffer.from('\n')
      throw new InputError('Tệp .docx rỗng. Hãy chọn một tài liệu Word hợp lệ.', 'This .docx file is empty. Choose a valid Word document.')
    },
  })
}

export async function openSampleDocument(db: Database, userId: string, access: DriveAccessFn = driveAccess) {
  const { gateway, subject } = await access(db, userId)
  return uploadDocument(db, userId, gateway, {
    identity: ['service-contract-sample', subject],
    name: sampleName,
    mimeType: textMime,
    retryReason: 'drive_sample_retry',
    content: async () => sampleContent,
  })
}

async function uploadDocument(db: Database, userId: string, gateway: Awaited<ReturnType<DriveAccessFn>>['gateway'], options: {
  identity: [string, ...string[]]
  name: string
  mimeType: string
  retryReason: string
  content: () => Promise<Buffer>
}) {
  const [operation, ...identity] = options.identity
  const key = createHash('sha256').update(JSON.stringify([operation, userId, ...identity])).digest('hex')
  const client = await db.connect()
  let locked = false
  try {
    locked = !!(await row<{ locked: boolean }>(client, 'SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS locked', [key]))?.locked
    if (!locked) throw new GoogleError(409, options.retryReason)
    const saved = await row<{ upload_secret: string | null; target_id: string | null }>(client,
      'SELECT upload_secret,target_id FROM document_imports WHERE operation_key=$1 AND user_id=$2', [key, userId])
    const remember = async (id: string) => {
      await client.query(`UPDATE document_imports SET upload_secret=NULL,target_id=$2 WHERE operation_key=$1`, [key, id])
      return { id }
    }
    if (saved?.target_id) {
      const target = await gateway.file(saved.target_id).catch(error => {
        if (error instanceof GoogleError && error.status === 404) return undefined
        throw error
      })
      if (target && !target.trashed && target.mimeType === docsMime) return { id: target.id }
    }

    let upload = saved?.upload_secret ? unseal<string>(key, saved.upload_secret) : undefined
    let offset = 0
    if (upload) {
      const status = await gateway.documentImportStatus(upload)
      if (status && 'id' in status) return await remember(status.id)
      if (status) offset = status.offset
      else {
        const result = await gateway.findCopies(key)
        if (result.incomplete || result.files.length > 1) throw new GoogleError(409, options.retryReason)
        if (result.files[0]?.mimeType === docsMime) return await remember(result.files[0].id)
        upload = undefined
      }
    }

    const content = await options.content()
    if (offset >= content.length) throw new GoogleError(503, options.retryReason)

    if (!upload) {
      upload = await gateway.startDocumentImport(options.name, options.mimeType, content.length, key)
      await client.query(`INSERT INTO document_imports(operation_key,user_id,upload_secret) VALUES ($1,$2,$3)
        ON CONFLICT(operation_key) DO UPDATE SET upload_secret=EXCLUDED.upload_secret,target_id=NULL`, [key, userId, seal(key, upload)])
    }
    const result = await gateway.finishDocumentImport(upload, content, offset, options.mimeType)
    if (!result || !('id' in result)) throw new GoogleError(503, options.retryReason)
    return await remember(result.id)
  } finally {
    let discardConnection = false
    if (locked) {
      try { await client.query('SELECT pg_advisory_unlock(hashtextextended($1, 0))', [key]) }
      catch { discardConnection = true }
    }
    client.release(discardConnection)
  }
}
