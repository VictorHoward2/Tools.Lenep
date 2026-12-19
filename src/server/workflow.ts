import { randomUUID } from 'node:crypto'
import { allTabs, createConfiguration, InputError, ordered, replacementPlan, resolve } from '../core/docs.ts'
import type { Occurrence, Range, Selection, Snapshot } from '../core/docs.ts'
import { GoogleError } from './google.ts'
import type { Google } from './google.ts'
import { copyFingerprint, fingerprint, frameFingerprint } from './integrity.ts'
import { maskPageWrites, pageWrites, verifyPageWrites } from './page-setup.ts'
import type { PageChange, PageWrite } from './page-setup.ts'

export function revision(doc: Snapshot) {
  if (!doc.revisionId) throw new InputError('Tài khoản hiện tại không có revision để ghi tài liệu.', "The current account has no editable revision for this document.")
  return doc.revisionId
}

export async function mark(gateway: Google, doc: Snapshot, selections: Selection[], previous: Occurrence[] = []) {
  const revisionId = revision(doc)
  const { requests, occurrences } = selections.length ? createConfiguration(doc, selections, randomUUID) : { requests: [], occurrences: [] }
  const old = new Set(previous.map(item => 'lenep_' + item.id))
  const remove = allTabs(doc.tabs).flatMap(({tab}) => Object.keys(tab.documentTab.namedRanges ?? {})
    .filter(name => old.has(name))
    .map(name => ({ deleteNamedRange: { name, tabsCriteria: { tabIds: [tab.tabProperties.tabId] } } })))
  const changes = [...remove, ...requests]
  if (!changes.length) return { marked: doc, occurrences }
  await gateway.batch(doc.documentId, revisionId, changes)
  const marked = await gateway.get(doc.documentId)
  if (allTabs(marked.tabs).some(({ tab }) => Object.keys(tab.documentTab.namedRanges ?? {}).some(name => old.has(name)))) {
    throw new InputError('Google Docs vẫn còn vị trí đánh dấu đã xóa.', 'Google Docs still contains a removed marked range.')
  }
  occurrences.forEach(occurrence => resolve(marked, occurrence))
  return { marked, occurrences }
}

export function buildPreview(doc: Snapshot, occurrences: Occurrence[], values: Map<string, string>, sourceFingerprint = fingerprint(doc)) {
  const plan = replacementPlan(doc, occurrences, values)
  return { ...plan, source: doc, fingerprint: sourceFingerprint, occurrences, values }
}

export type Preview = ReturnType<typeof buildPreview>

export function assertSource(current: Snapshot, preview: { source: Pick<Snapshot, 'revisionId'>; fingerprint: string }) {
  if (current.revisionId !== preview.source.revisionId || fingerprint(current) !== preview.fingerprint) {
    throw new InputError('Tài liệu nguồn đã thay đổi. Hãy mở lại và tạo bản xem trước mới.', "The source changed. Reopen it and create a new preview.")
  }
}

export type WriteProof = {
  before: string
  frame: string
  expected: Array<[string, Range]>
  styles: Array<[string, Record<string, unknown>]>
  inheritTextStyles?: boolean
  next: Occurrence[]
  pageWrites?: PageWrite[]
}

export function prepareWrite(target: Snapshot, occurrences: Occurrence[], values: Map<string, string>, pages: PageChange[] = []) {
  const plan = replacementPlan(target, occurrences, values)
  const updates = pageWrites(target, pages)
  const pageProof = updates.map(update => update.proof)
  const frameTarget = pageProof.length ? maskPageWrites(target, pageProof) : target
  const proof: WriteProof = {
    before: fingerprint(target), frame: frameFingerprint(frameTarget, plan.oldRanges, true),
    expected: [...plan.expected], styles: [...plan.styles], next: plan.next, inheritTextStyles: true,
    ...(pageProof.length ? { pageWrites: pageProof } : {}),
  }
  return { ...plan, requests: [...plan.requests, ...updates.map(update => update.request)], proof }
}

export function verifyWrite(result: Snapshot, proof: WriteProof) {
  const expected = new Map(proof.expected)
  const styles = new Map(proof.styles)
  for (const occurrence of proof.next) {
    if (occurrence.needsMark) {
      const name = 'lenep_' + occurrence.id
      if (allTabs(result.tabs).some(({ tab }) => !!tab.documentTab.namedRanges?.[name]?.namedRanges.length)) {
        throw new InputError('Neo của trường xuất trống vẫn còn tồn tại.', "A named range remains where a blank value was approved.")
      }
      continue
    }
    const { range, style, mixedStyle, block } = resolve(result, occurrence)
    const target = expected.get(occurrence.id)!
    const expectedStyle = styles.get(occurrence.id)
    // Docs can omit overrides that match the paragraph's inherited text style.
    const styleChanged = expectedStyle && (proof.inheritTextStyles
      ? block.runs.some(run => run.start < range.endIndex && run.end > range.startIndex &&
        ordered({ ...block.defaultTextStyle, ...run.style }) !== ordered({ ...block.defaultTextStyle, ...expectedStyle }))
      : mixedStyle || ordered(style) !== ordered(expectedStyle))
    if (range.tabId !== target.tabId || range.startIndex !== target.startIndex || range.endIndex !== target.endIndex ||
        styleChanged) {
      throw new InputError('Vị trí hoặc kiểu chữ sau cập nhật khác bản đã duyệt.', "The written position or formatting differs from the approved preview.")
    }
  }
  const pageProof = proof.pageWrites
  if (pageProof) verifyPageWrites(result, pageProof)
  const frameResult = pageProof ? maskPageWrites(result, pageProof) : result
  if (frameFingerprint(frameResult, [...expected.values()], proof.inheritTextStyles) !== proof.frame) {
    throw new InputError('Phần khung sau khi ghi khác bản đã duyệt. Cần đối soát kết quả.', "Content outside the approved ranges changed. The result requires verification.")
  }
}

export async function savePreview(gateway: Google, preview: Preview, options: {
  mode: 'copy' | 'existing'; key: string; title: string; folder?: string
  onCopy?: (id: string) => void; onCopyIntent?: () => void; onWriteIntent?: (id: string) => void
}) {
  if (options.mode === 'existing' && preview.next.some(item => item.needsMark)) {
    throw new InputError('Xuất giá trị trống làm mất neo. Hãy chọn giữ nội dung hoặc lưu bản sao mới.', "A blank value would remove the named range. Keep the value or save a copy.")
  }
  const sourceId = preview.source.documentId
  const current = await gateway.get(sourceId)
  assertSource(current, preview)
  let target = current
  if (options.mode === 'copy') {
    const file = await gateway.file(sourceId)
    if (file.capabilities?.canCopy !== true) throw new InputError('Tài khoản không thể sao chép tệp nguồn.', "The connected account cannot copy the source file.")
    if (options.folder) {
      const folder = await gateway.file(options.folder)
      if (folder.mimeType !== 'application/vnd.google-apps.folder' || folder.capabilities?.canAddChildren !== true) {
        throw new InputError('Tài khoản không thể tạo tệp trong thư mục đích.', "The connected account cannot create files in the destination folder.")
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
        throw new InputError('Đang xác minh kết quả tạo bản sao. Không gửi lại yêu cầu lưu.', "The copy is being verified. Do not resubmit the operation.")
      }
      targetId = search.files[0].id
    }
    options.onCopy?.(targetId)
    target = await gateway.get(targetId)
    const source = await gateway.get(sourceId)
    assertSource(source, preview)
    if (copyFingerprint(target) !== copyFingerprint(source)) {
      throw new InputError('Bản sao khác bản đã xem trước. LENEP giữ bản sao để bạn kiểm tra.', "The copy differs from the preview. LENEP kept it for review.")
    }
  }

  const plan = prepareWrite(target, preview.occurrences, preview.values)
  if (plan.requests.length) {
    options.onWriteIntent?.(target.documentId)
    await gateway.batch(target.documentId, revision(target), plan.requests)
  }
  const result = await gateway.get(target.documentId)
  verifyWrite(result, plan.proof)
  return { result, occurrences: plan.next, copyFingerprint: fingerprint(target) }
}
