import assert from 'node:assert/strict'
import test from 'node:test'
import { createConfiguration, inspectRange, replacementPlan, resolve } from '../src/core/docs.ts'
import type { Range, Snapshot, Tab } from '../src/core/docs.ts'
import { fingerprint } from '../src/server/integrity.ts'
import { buildPreview, savePreview } from '../src/server/workflow.ts'
import type { Google } from '../src/server/google.ts'
import { GoogleError } from '../src/server/google.ts'

function tab(id: string, title: string, ...segments: string[]): Tab {
  let offset = 1
  const elements = segments.map((content, index) => {
    const startIndex = offset
    offset += content.length
    return { startIndex, endIndex: offset, textRun: { content, textStyle: index === 0 ? {} : { bold: true } } }
  })
  return {
    tabProperties: { tabId: id, title },
    documentTab: { body: { content: [{ startIndex: 1, endIndex: offset, paragraph: { elements } }] } },
  }
}

function doc(...tabs: Tab[]): Snapshot {
  return { documentId: 'document', title: 'Mẫu', revisionId: 'revision-1', tabs }
}

const range = (startIndex: number, endIndex: number): Range => ({ tabId: 'tab', startIndex, endIndex })

function marked() {
  const snapshot = doc(tab('tab', 'Hợp đồng', 'XY 125 125\n'))
  const { occurrences } = createConfiguration(snapshot, [
    { field: 'trái', range: range(1, 2) },
    { field: 'phải', range: range(2, 3) },
  ], (() => { let n = 0; return () => String(++n) })())
  snapshot.tabs[0].documentTab.namedRanges = {
    lenep_1: { namedRanges: [{ namedRangeId: 'google-left', ranges: [range(1, 2)] }] },
    lenep_2: { namedRanges: [{ namedRangeId: 'google-right', ranges: [range(2, 3)] }] },
  }
  return { snapshot, occurrences }
}

test('UTF-16 vùng qua hai TextRun, bỏ xuống dòng và chặn tách ký tự', () => {
  const snapshot = doc(tab('tab', 'Hợp đồng', '📄 ', 'ệt\n'))
  assert.throws(() => inspectRange(snapshot, range(2, 3)), /cắt giữa/)
  assert.throws(() => inspectRange(snapshot, range(4, 5)), /cắt giữa/)
  const inspected = inspectRange(snapshot, range(1, 9))
  assert.equal(inspected.text, '📄 ệt')
  assert.equal(inspected.range.endIndex, 8)
  assert(inspected.mixedStyle)
})

test('Chặn chồng lấn và neo có ngữ cảnh đổi', () => {
  const { snapshot, occurrences } = marked()
  assert.throws(() => createConfiguration(snapshot, [
    { field: 'a', range: range(1, 3) }, { field: 'b', range: range(2, 4) },
  ], () => 'id'), /chồng lấn/)
  const text = snapshot.tabs[0].documentTab.body.content[0].paragraph!.elements[0].textRun!
  text.content = text.content.replace('125 125', '126 125')
  assert.throws(() => resolve(snapshot, occurrences[0]), /ngữ cảnh/)
})

test('Vùng liền kề giữ nguyên không sinh lệnh ghi', () => {
  const { snapshot, occurrences } = marked()
  const plan = replacementPlan(snapshot, occurrences, new Map([['trái', 'Tiếp']]))
  assert.deepEqual(plan.requests.map(request => Object.keys(request)[0]),
    ['deleteNamedRange', 'deleteContentRange', 'insertText', 'updateTextStyle', 'createNamedRange'])
  assert.equal(plan.next[1].text, 'Y')
  assert.deepEqual(plan.expected.get('2'), range(5, 6))
  assert.equal(plan.next[1].context.before, 'Tiếp')
  assert.equal(replacementPlan(snapshot, occurrences, new Map()).requests.length, 0)
})

test('Dấu vân tay bỏ ID sao chép nhưng phát hiện thay đổi ở tab phụ', () => {
  const { snapshot } = marked()
  snapshot.tabs.push(tab('tab-2', 'Phụ lục', 'Điều khoản\n'))
  const copy = structuredClone(snapshot)
  copy.documentId = 'copy'
  copy.revisionId = 'different-revision'
  copy.tabs[0].tabProperties.tabId = 'copy-tab'
  for (const [name, anchors] of Object.entries(copy.tabs[0].documentTab.namedRanges!)) {
    for (const anchor of anchors.namedRanges) {
      anchor.namedRangeId = 'copy-' + name
      anchor.ranges[0].tabId = 'copy-tab'
    }
  }
  assert.equal(fingerprint(copy), fingerprint(snapshot))
  copy.tabs[1] = tab('tab-2', 'Phụ lục', 'Điều khoản khác\n')
  assert.notEqual(fingerprint(copy), fingerprint(snapshot))
})

test('Dừng trước khi gọi Google ghi nếu bản xem trước đã cũ', async () => {
  const { snapshot, occurrences } = marked()
  let writes = 0
  const gateway = {
    get: async () => ({ ...snapshot, revisionId: 'new-revision' }),
    copy: async () => { writes++ }, batch: async () => { writes++ },
  } as unknown as Google
  const preview = buildPreview(snapshot, occurrences, new Map([['trái', 'Tiếp']]))
  await assert.rejects(savePreview(gateway, preview, { mode: 'copy', key: 'key', title: 'Bản sao' }), /thay đổi/)
  assert.equal(writes, 0)
})

test('Mất phản hồi tạo bản sao, kết quả tìm chưa đầy đủ giữ yêu cầu ở trạng thái đối soát', async () => {
  const { snapshot, occurrences } = marked()
  let copies = 0
  let writes = 0
  const gateway = {
    get: async () => snapshot,
    file: async () => ({ capabilities: { canCopy: true } }),
    copy: async () => { copies++; throw new GoogleError(503, 'connection_uncertain') },
    findCopies: async () => ({ files: [], incomplete: true }),
    batch: async () => { writes++ },
  } as unknown as Google
  const preview = buildPreview(snapshot, occurrences, new Map([['trái', 'Tiếp']]))
  await assert.rejects(savePreview(gateway, preview, { mode: 'copy', key: 'key', title: 'Bản sao' }), /Đang xác minh/)
  assert.equal(copies, 1)
  assert.equal(writes, 0)
})
