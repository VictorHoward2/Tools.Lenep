import assert from 'node:assert/strict'
import test from 'node:test'
import { blocksFor, createConfiguration, documentLayoutFor, inspectRange, pageTextFor, replacementPlan, resolve } from '../src/core/docs.ts'
import type { Range, Snapshot, Tab } from '../src/core/docs.ts'
import { computeListMarkers, docFontFamily, groupDocItems, paragraphCss, runTextStyle } from '../src/web/doc-layout.ts'
import { copyFingerprint, fingerprint } from '../src/server/integrity.ts'
import { buildPreview, prepareWrite, savePreview, verifyWrite } from '../src/server/workflow.ts'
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

test('Đọc đầu và chân trang chung của bản Word đã chuyển với chỉ số bắt đầu bị lược bỏ', () => {
  const source = tab('tab', 'Mẫu', 'Nội dung hợp đồng\n')
  const segment = (content: string) => ({
    content: [{ endIndex: content.length, paragraph: {
      elements: [{ endIndex: content.length, textRun: { content } }],
    } }],
  })
  source.documentTab.documentStyle = {
    documentFormat: { documentMode: 'PAGES' },
    defaultHeaderId: 'header',
    defaultFooterId: 'footer',
    marginHeader: { magnitude: 30, unit: 'PT' },
  }
  source.documentTab.headers = { header: segment('Hợp đồng mẫu\n') }
  source.documentTab.footers = { footer: segment('Dữ liệu thử\n') }
  const { header, footer } = pageTextFor(source)
  assert.equal(header?.blocks[0].runs[0].text, 'Hợp đồng mẫu\n')
  assert.equal(header?.blocks[0].selectable, false)
  assert.equal(footer?.blocks[0].runs[0].text, 'Dữ liệu thử\n')
  assert.equal(header?.offsetPt, 30)
  assert.equal(footer?.offsetPt, 36)
  assert.equal(blocksFor(source).length, 1)
  source.documentTab.documentStyle.useEvenPageHeaderFooter = true
  assert.deepEqual(pageTextFor(source), {})
})

test('Đối soát chấp nhận kiểu mặc định được kế thừa sau ghi và vẫn phát hiện đổi kiểu chữ', () => {
  const original = tab('tab', 'Mẫu', 'Mã: DV-001\n')
  const normal = { bold: false, fontSize: { magnitude: 11, unit: 'PT' } }
  original.documentTab.namedStyles = { styles: [{ namedStyleType: 'NORMAL_TEXT', textStyle: normal }] }
  const before = original.documentTab.body.content[0].paragraph!
  before.elements[0].textRun!.textStyle = normal
  const source = doc(original)
  const selected = range(5, 11)
  const { occurrences } = createConfiguration(source, [{ field: 'Mã hợp đồng', range: selected }], () => 'code')
  original.documentTab.namedRanges = { lenep_code: { namedRanges: [{ namedRangeId: 'code', ranges: [selected] }] } }
  const { proof } = prepareWrite(source, occurrences, new Map([['Mã hợp đồng', 'DV-002']]))

  const after = structuredClone(source)
  const paragraph = after.tabs[0].documentTab.body.content[0].paragraph!
  paragraph.elements = [
    { startIndex: 1, endIndex: 5, textRun: { content: 'Mã: ', textStyle: normal } },
    { startIndex: 5, endIndex: 11, textRun: { content: 'DV-002', textStyle: {} } },
    { startIndex: 11, endIndex: 12, textRun: { content: '\n', textStyle: {} } },
  ]
  assert.doesNotThrow(() => verifyWrite(after, proof))
  paragraph.elements[1].textRun!.textStyle = { bold: true }
  assert.throws(() => verifyWrite(after, proof), /kiểu chữ/)
  paragraph.elements[1].textRun!.textStyle = {}
  paragraph.elements[0].textRun!.textStyle = { bold: true }
  assert.throws(() => verifyWrite(after, proof), /Phần khung/)
})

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

test('Đối chiếu bản sao bỏ danh sách không dùng và vẫn xác minh danh sách ở đầu trang', () => {
  const snapshot = doc(tab('tab', 'Hợp đồng', 'Văn bản\n'))
  const source = snapshot.tabs[0].documentTab
  source.lists = { unused: { listProperties: { nestingLevels: [{ glyphType: 'ALPHA' }] } } }
  const copy = structuredClone(snapshot)
  const target = copy.tabs[0].documentTab
  delete target.lists
  assert.notEqual(fingerprint(copy), fingerprint(snapshot))
  assert.equal(copyFingerprint(copy), copyFingerprint(snapshot))

  const style = { listProperties: { nestingLevels: [{ glyphType: 'DECIMAL' }] } }
  source.headers = { header: { content: tab('header', 'Header', 'Mục\n').documentTab.body.content } }
  source.headers.header.content[0].paragraph!.bullet = { listId: 'used', nestingLevel: 0 }
  source.lists.used = style
  target.headers = structuredClone(source.headers)
  target.headers.header.content[0].paragraph!.bullet!.listId = 'copied'
  target.lists = { copied: structuredClone(style) }
  assert.equal(copyFingerprint(copy), copyFingerprint(snapshot))
  target.lists.copied.listProperties!.nestingLevels![0].glyphType = 'ROMAN'
  assert.notEqual(copyFingerprint(copy), copyFingerprint(snapshot))
  delete target.lists
  assert.notEqual(copyFingerprint(copy), copyFingerprint(snapshot))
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

test('blocksFor và documentLayoutFor trích xuất đúng bố cục, style kế thừa và bảng mà không đổi run.style gốc', () => {
  const styledTab: Tab = {
    tabProperties: { tabId: 'tab-styled', title: 'Hợp đồng' },
    documentTab: {
      documentStyle: {
        pageSize: { width: { magnitude: 595.28, unit: 'PT' } },
        marginTop: { magnitude: 54, unit: 'PT' },
        marginLeft: { magnitude: 72, unit: 'PT' },
      },
      namedStyles: {
        styles: [
          {
            namedStyleType: 'NORMAL_TEXT',
            textStyle: { weightedFontFamily: { fontFamily: 'Times New Roman' }, fontSize: { magnitude: 13, unit: 'PT' } },
            paragraphStyle: { lineSpacing: 115, indentStart: { magnitude: 0, unit: 'PT' } },
          },
          {
            namedStyleType: 'HEADING_1',
            textStyle: { bold: true, fontSize: { magnitude: 15, unit: 'PT' } },
            paragraphStyle: { alignment: 'CENTER', spaceBelow: { magnitude: 6, unit: 'PT' } },
          },
        ],
      },
      lists: {
        'list-1': {
          listProperties: {
            nestingLevels: [{ glyphType: 'DECIMAL', glyphFormat: '%0.\t', bulletAlignment: 'END',
              indentStart: { magnitude: 36, unit: 'PT' }, indentFirstLine: { magnitude: 18, unit: 'PT' } }],
          },
        },
      },
      body: {
        content: [
          {
            startIndex: 1,
            endIndex: 11,
            paragraph: {
              paragraphStyle: { namedStyleType: 'HEADING_1' },
              elements: [{ startIndex: 1, endIndex: 11, textRun: { content: 'HỢP ĐỒNG\n', textStyle: {} } }],
            },
          },
          {
            startIndex: 11,
            endIndex: 18,
            paragraph: {
              bullet: { listId: 'list-1', nestingLevel: 0 },
              elements: [{ startIndex: 11, endIndex: 18, textRun: { content: 'Điều 1\n', textStyle: { italic: true } } }],
            },
          },
          {
            startIndex: 20,
            table: {
              tableStyle: { tableColumnProperties: [{ width: { magnitude: 200, unit: 'PT' } }, { width: { magnitude: 250, unit: 'PT' } }] },
              tableRows: [{
                tableCells: [
                  {
                    tableCellStyle: { borderTop: { width: { magnitude: 0, unit: 'PT' } }, backgroundColor: { color: { rgbColor: { red: 1, green: 1, blue: 1 } } } },
                    content: [{ startIndex: 21, endIndex: 28, paragraph: { elements: [{ startIndex: 21, endIndex: 28, textRun: { content: 'Bên A\n', textStyle: {} } }] } }],
                  },
                  {
                    tableCellStyle: { borderTop: { width: { magnitude: 1, unit: 'PT' } } },
                    content: [{ startIndex: 28, endIndex: 35, paragraph: { elements: [{ startIndex: 28, endIndex: 35, textRun: { content: 'Bên B\n', textStyle: {} } }] } }],
                  },
                ],
              }],
            },
          },
        ],
      },
    },
  }

  const page = documentLayoutFor(styledTab)
  assert.equal(page?.widthPt, 595.28)
  assert.equal(page?.marginLeftPt, 72)

  const blocks = blocksFor(styledTab)
  assert.equal(blocks.length, 4)
  assert.equal(blocks[0].paragraphStyle?.alignment, 'CENTER')
  assert.equal(blocks[0].paragraphStyle?.spaceBelow, 6)
  assert.equal((blocks[0].defaultTextStyle?.fontSize as { magnitude?: number })?.magnitude, 15)
  assert.deepEqual(blocks[0].runs[0].style, {})

  const markers = computeListMarkers(blocks)
  assert.equal(markers.get(blocks[1].id), '1.')
  assert.equal(blocks[1].paragraphStyle?.indentFirstLine, 18)
  assert.equal(blocks[1].bullet?.alignment, 'END')
  assert.equal(paragraphCss(blocks[1]).paddingInlineStart, '36pt')
  assert.equal(paragraphCss(blocks[1]).textIndent, undefined)
  assert.equal(inspectRange(doc(styledTab), { tabId: 'tab-styled', startIndex: 11, endIndex: 15 }).text, 'Điều')

  const grouped = groupDocItems(blocks)
  assert.equal(grouped.length, 3)
  assert.equal(grouped[2].kind, 'table')
  if (grouped[2].kind === 'table') {
    assert.deepEqual(grouped[2].columnWidths, [200, 250])
    assert.equal(grouped[2].cells.get('0:0')?.cellStyle?.borderTop?.width, 0)
  }

  assert.match(docFontFamily('Times New Roman') ?? '', /"Times New Roman".*"Tinos"/)
  assert.equal(runTextStyle({ foregroundColor: { color: { rgbColor: { red: 1 } } }, strikethrough: true }, false).color, 'rgb(255, 0, 0)')
})
