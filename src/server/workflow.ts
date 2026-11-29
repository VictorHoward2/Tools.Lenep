import { randomUUID } from 'node:crypto'
import { createConfiguration, InputError, replacementPlan, resolve } from '../core/docs.ts'
import type { Occurrence, Selection, Snapshot } from '../core/docs.ts'
import { GoogleError } from './google.ts'
import type { Google } from './google.ts'
import { fingerprint } from './integrity.ts'

export function revision(doc: Snapshot) {
  if (!doc.revisionId) throw new InputError('Tài khoản hiện tại không có revision để ghi tài liệu.')
  return doc.revisionId
}

export async function mark(gateway: Google, doc: Snapshot, selections: Selection[]) {
  const { requests, occurrences } = createConfiguration(doc, selections, randomUUID)
  await gateway.batch(doc.documentId, revision(doc), requests)
  const marked = await gateway.get(doc.documentId)
  occurrences.forEach(occurrence => resolve(marked, occurrence))
  return { marked, occurrences }
}

export function buildPreview(doc: Snapshot, occurrences: Occurrence[], values: Map<string, string>) {
  const plan = replacementPlan(doc, occurrences, values)
  return { ...plan, source: doc, fingerprint: fingerprint(doc), occurrences, values }
}

export type Preview = ReturnType<typeof buildPreview>

function assertSource(current: Snapshot, preview: Preview) {
  if (current.revisionId !== preview.source.revisionId || fingerprint(current) !== preview.fingerprint) {
    throw new InputError('Tài liệu nguồn đã thay đổi. Hãy mở lại và tạo bản xem trước mới.')
  }
}

export async function savePreview(gateway: Google, preview: Preview, options: {
  mode: 'copy' | 'existing'; key: string; title: string; folder?: string
  onCopy?: (id: string) => void; onCopyIntent?: () => void; onWriteIntent?: (id: string) => void
}) {
  const sourceId = preview.source.documentId
  const current = await gateway.get(sourceId)
  assertSource(current, preview)
  let target = current
  if (options.mode === 'copy') {
    const file = await gateway.file(sourceId)
    if (file.capabilities?.canCopy !== true) throw new InputError('Tài khoản không thể sao chép tệp nguồn.')
    if (options.folder) {
      const folder = await gateway.file(options.folder)
      if (folder.mimeType !== 'application/vnd.google-apps.folder' || folder.capabilities?.canAddChildren !== true) {
        throw new InputError('Tài khoản không thể tạo tệp trong thư mục đích.')
      }
    }
    assertSource(await gateway.get(sourceId), preview)
    options.onCopyIntent?.()
    let targetId: string
    try {
      targetId = (await gateway.copy(sourceId, options.title, options.key, options.folder)).id
    } catch (error) {
      if (!(error instanceof GoogleError) || error.status < 500) throw error
      const search = await gateway.findCopies(options.key)
      if (search.incomplete || search.files.length !== 1) {
        throw new InputError('Đang xác minh kết quả tạo bản sao. Không gửi lại yêu cầu lưu.')
      }
      targetId = search.files[0].id
    }
    options.onCopy?.(targetId)
    target = await gateway.get(targetId)
    assertSource(await gateway.get(sourceId), preview)
    if (fingerprint(target) !== preview.fingerprint) {
      throw new InputError('Bản sao khác bản đã xem trước. LENEP giữ bản sao để bạn kiểm tra.')
    }
  }

  const plan = replacementPlan(target, preview.occurrences, preview.values)
  if (plan.requests.length) {
    options.onWriteIntent?.(target.documentId)
    await gateway.batch(target.documentId, revision(target), plan.requests)
  }
  const result = await gateway.get(target.documentId)
  for (const occurrence of plan.next) {
    const { range } = resolve(result, occurrence)
    const expected = plan.expected.get(occurrence.id)!
    if (range.startIndex !== expected.startIndex || range.endIndex !== expected.endIndex) {
      throw new InputError('Neo sau cập nhật lệch khỏi vị trí đã duyệt.')
    }
  }
  return { result, occurrences: plan.next, copyFingerprint: fingerprint(target) }
}
