import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { allTabs, blocksFor, ordered, resolve } from '../src/core/docs.ts'
import type { Occurrence, Selection, Snapshot } from '../src/core/docs.ts'
import { driveScope, exchange, google, GoogleError } from '../src/server/google.ts'
import type { Google } from '../src/server/google.ts'
import { canonicalDocument, fingerprint } from '../src/server/integrity.ts'
import { buildPreview, mark, revision, savePreview } from '../src/server/workflow.ts'

const evidencePath = '.lenep/google-evidence.json'
const evidence: Record<string, unknown> = { startedAt: new Date().toISOString() }
let stage = 'OAuth'

async function record() {
  await mkdir('.lenep', { recursive: true })
  await writeFile(evidencePath, JSON.stringify(evidence, null, 2) + '\n', { mode: 0o600 })
}

async function config() {
  const source = process.argv.includes('--from-test-config') ?
    await readFile('_/thongso.md', 'utf8') : ''
  function read(env: string, label: string) {
    return process.env[env] || source.match(new RegExp('^[ \\t]*' + label + ':[ \\t]*(\\S+)', 'm'))?.[1]
  }
  const clientId = read('GOOGLE_CLIENT_ID', 'Client ID')
  const secret = read('GOOGLE_CLIENT_SECRET', 'Client secret')
  const refresh = read('GOOGLE_REFRESH_TOKEN', 'Refresh token')
  if (!clientId || !secret || !refresh) throw new Error('Thiếu cấu hình OAuth cho phép thử.')
  return { clientId, secret, refresh, folder: read('TEST_FOLDER_ID', 'TEST_FOLDER_ID') }
}

const fixtureLines = [
  'HỢP ĐỒNG THỬ LENEP',
  'Số hợp đồng: 125 | Mã đối chiếu: 125',
  'Khách hàng: An',
  'Đại diện: An',
  'Unicode: 📄 Việt Nam',
  'Định dạng: ĐậmThường',
  'Hai ô liền nhau: XY',
  'Mã một ký tự: Q',
  'Danh sách: Gói A',
  'Điều khoản cố định.',
]
const fixtureText = fixtureLines.join('\n')
const folderMime = 'application/vnd.google-apps.folder'
const docMime = 'application/vnd.google-apps.document'

async function seed(gateway: Google, id: string) {
  const blank = await gateway.get(id)
  const first = blank.tabs[0].tabProperties.tabId
  await gateway.batch(id, revision(blank), [
    { updateDocumentTabProperties: { tabProperties: { tabId: first, title: 'Hợp đồng' }, fields: 'title' } },
    { addDocumentTab: { tabProperties: { title: 'Phụ lục', index: 1 } } },
    { addDocumentTab: { tabProperties: { title: 'Ghi chú', parentTabId: first, index: 0 } } },
    { insertText: { location: { tabId: first, index: 1 }, text: fixtureText } },
    { updateTextStyle: {
      range: { tabId: first, startIndex: fixtureText.indexOf('ĐậmThường') + 1,
        endIndex: fixtureText.indexOf('ĐậmThường') + 4 },
      textStyle: { bold: true }, fields: 'bold',
    } },
    { createParagraphBullets: {
      range: { tabId: first, startIndex: fixtureText.indexOf('Danh sách:') + 1,
        endIndex: fixtureText.indexOf('Điều khoản') },
      bulletPreset: 'NUMBERED_DECIMAL_ALPHA_ROMAN',
    } },
    { insertTable: { rows: 1, columns: 2, endOfSegmentLocation: { tabId: first } } },
  ])
  const structure = await gateway.get(id)
  const tabs = allTabs(structure.tabs)
  const appendix = tabs.find(({tab}) => tab.tabProperties.title === 'Phụ lục')!.tab.tabProperties.tabId
  const child = tabs.find(({tab}) => tab.tabProperties.title === 'Ghi chú')!.tab.tabProperties.tabId
  const cells = blocksFor(structure.tabs[0]).filter(block => block.kind === 'cell')
  assert.equal(cells.length, 2)
  await gateway.batch(id, revision(structure), [
    { insertText: { location: { tabId: first, index: cells[1].start }, text: 'Ô cố định' } },
    { insertText: { location: { tabId: first, index: cells[0].start }, text: 'Ô mẫu: B' } },
    { insertText: { location: { tabId: appendix, index: 1 }, text: 'Phụ lục cố định · 125' } },
    { insertText: { location: { tabId: child, index: 1 }, text: 'Ghi chú trong tab con.' } },
  ])
  if (process.argv.includes('--extended-structure')) {
    const firstRead = await gateway.get(id)
    await gateway.batch(id, revision(firstRead), [
      { createHeader: { type: 'DEFAULT' } },
      { createFooter: { type: 'DEFAULT' } },
      { insertInlineImage: { location: { tabId: appendix, index: 1 },
        uri: 'https://www.google.com/images/branding/googlelogo/2x/googlelogo_color_92x30dp.png' } },
      { insertTable: { rows: 2, columns: 2, endOfSegmentLocation: { tabId: appendix } } },
    ])
    const extended = await gateway.get(id)
    const header = Object.keys(extended.tabs[0].documentTab.headers ?? {})[0]
    const footer = Object.keys(extended.tabs[0].documentTab.footers ?? {})[0]
    const appendixTable = extended.tabs.find(tab => tab.tabProperties.tabId === appendix)!
      .documentTab.body.content.find(element => !!element.table)
    assert(header && footer && appendixTable?.startIndex)
    await gateway.batch(id, revision(extended), [
      { insertText: { endOfSegmentLocation: { tabId: first, segmentId: header }, text: 'Đầu trang LENEP' } },
      { insertText: { endOfSegmentLocation: { tabId: first, segmentId: footer }, text: 'Chân trang LENEP' } },
      { mergeTableCells: { tableRange: { tableCellLocation: {
        tableStartLocation: { index: appendixTable.startIndex, tabId: appendix }, rowIndex: 0, columnIndex: 0,
      }, rowSpan: 1, columnSpan: 2 } } },
    ])
  }
  return gateway.get(id)
}

function selections(doc: Snapshot): Selection[] {
  const tab = doc.tabs[0]
  const blocks = blocksFor(tab)
  return [
    ['Số hợp đồng', 'Số hợp đồng:', '125'],
    ['Khách hàng', 'Khách hàng:', 'An'],
    ['Khách hàng', 'Đại diện:', 'An'],
    ['Unicode', 'Unicode:', '📄 Việt'],
    ['Định dạng', 'Định dạng:', 'ĐậmThường'],
    ['Kề trái', 'Hai ô liền nhau:', 'X'],
    ['Kề phải', 'Hai ô liền nhau:', 'Y'],
    ['Một ký tự', 'Mã một ký tự:', 'Q'],
    ['Danh sách', 'Danh sách:', 'Gói A'],
    ['Ô bảng', 'Ô mẫu:', 'B'],
  ].map(([field, prefix, text]) => {
    const block = blocks.find(item => item.runs.map(run => run.text).join('').startsWith(prefix))!
    const start = block.start + block.runs.map(run => run.text).join('').indexOf(text)
    return { field, range: { tabId: block.tabId, startIndex: start, endIndex: start + text.length } }
  })
}

function frame(doc: Snapshot, occurrences: Occurrence[]) {
  const ranged = occurrences.map(occurrence => resolve(doc, occurrence).range)
  return blocksFor(doc.tabs[0]).map(block => ({
    kind: block.kind,
    characters: block.runs.flatMap(run => run.text.split('').flatMap((char, index) =>
      ranged.some(range => range.startIndex <= run.start + index && range.endIndex > run.start + index) ?
        [] : [[char, run.style]])),
  }))
}

function structure(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.filter(item => !item || typeof item !== 'object' || !('textRun' in item)).map(structure)
  }
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !['namedRanges', 'startIndex', 'endIndex'].includes(key))
    .map(([key, item]) => [key, structure(item)]))
}

function verify(original: Snapshot, updated: Snapshot, from: Occurrence[], to: Occurrence[]) {
  assert.ok(ordered(frame(updated, to)) === ordered(frame(original, from)), 'Phần chữ ngoài vùng cập nhật thay đổi')
  assert.ok(ordered(structure(canonicalDocument(updated)[0])) === ordered(structure(canonicalDocument(original)[0])),
    'Cấu trúc, danh sách hoặc bảng của tab chính thay đổi')
  assert.ok(ordered(canonicalDocument(updated).slice(1)) === ordered(canonicalDocument(original).slice(1)),
    'Phụ lục hoặc tab con thay đổi')
  const marked = to.map(occurrence => ({
    field: occurrence.field, ...resolve(updated, occurrence),
  }))
  assert.equal(marked.find(item => item.field === 'Định dạng')?.style.bold, true)
  assert.equal(marked.find(item => item.field === 'Định dạng')?.mixedStyle, false)
  const left = marked.find(item => item.field === 'Kề trái')!
  const right = marked.find(item => item.field === 'Kề phải')!
  assert.equal(left.range.endIndex, right.range.startIndex)
  return marked.map(({ field, text, range, style }) => ({
    field, text, startIndex: range.startIndex, endIndex: range.endIndex, bold: style.bold ?? false,
  }))
}

async function main() {
  const { clientId, secret, refresh, folder } = await config()
  const token = await exchange({
    client_id: clientId, client_secret: secret, refresh_token: refresh, grant_type: 'refresh_token',
  })
  assert(token.scope?.split(' ').includes(driveScope), 'Token thiếu phạm vi drive.file')
  const gateway = google(token.access_token)
  const previous = process.argv.includes('--reuse-folder') ?
    JSON.parse(await readFile(evidencePath, 'utf8')) : null
  let parent = previous?.folder?.split('/').at(-1) || folder
  stage = 'thư mục thử'
  if (parent) {
    try {
      const metadata = await gateway.file(parent)
      if (!metadata.capabilities?.canAddChildren) parent = undefined
    } catch (error) {
      if (!(error instanceof GoogleError) || ![403, 404].includes(error.status)) throw error
      parent = undefined
    }
  }
  if (!parent) parent = (await gateway.create('LENEP · Kiểm chứng mốc 2', folderMime)).id
  evidence.folder = 'https://drive.google.com/drive/folders/' + parent
  stage = 'tạo fixture'
  const fixture = await gateway.create('LENEP · Hợp đồng mẫu kiểm chứng', docMime, parent)
  evidence.source = 'https://docs.google.com/document/d/' + fixture.id + '/edit'
  await record()
  const source = await seed(gateway, fixture.id)
  stage = 'lưu và đọc lại neo'
  const { marked, occurrences } = await mark(gateway, source, selections(source))
  evidence.before = { fingerprint: fingerprint(marked), count: occurrences.length }
  stage = 'tạo bản sao và cập nhật lần 1'
  const first = await savePreview(gateway, buildPreview(marked, occurrences, new Map([
    ['Số hợp đồng', '126'], ['Khách hàng', 'Công ty Ánh Dương'], ['Unicode', '📄 Việt mở rộng'],
    ['Định dạng', 'Văn bản đậm dài hơn'], ['Kề trái', 'Trái'], ['Kề phải', 'Phải'],
    ['Một ký tự', 'QQ'], ['Danh sách', 'Gói mở rộng'], ['Ô bảng', 'BB'],
  ])), {
    mode: 'copy', key: randomUUID(), title: 'LENEP · Kết quả cập nhật hai lần', folder: parent,
    onCopy: id => { evidence.output = 'https://docs.google.com/document/d/' + id + '/edit' },
  })
  evidence.first = {
    copyFingerprint: first.copyFingerprint,
    checked: verify(marked, first.result, occurrences, first.occurrences),
  }
  await record()
  stage = 'mở bản sao và cập nhật lần 2'
  const reopened = await gateway.get(first.result.documentId)
  const second = await savePreview(gateway, buildPreview(reopened, first.occurrences, new Map([
    ['Số hợp đồng', '127'], ['Khách hàng', 'Bình Minh'], ['Unicode', '📄 Tiếng Việt'],
    ['Định dạng', 'Đậm'], ['Kề trái', 'L'],
    ['Một ký tự', 'Z'], ['Danh sách', 'Gói B'], ['Ô bảng', 'C'],
  ])), { mode: 'existing', key: randomUUID(), title: first.result.title })
  const bodyText = blocksFor(second.result.tabs[0]).flatMap(block => block.runs.map(run => run.text)).join('')
  assert.match(bodyText, /Số hợp đồng: 127 \| Mã đối chiếu: 125/)
  assert.match(bodyText, /Khách hàng: Bình Minh/)
  assert.match(bodyText, /Đại diện: Bình Minh/)
  evidence.second = { checked: verify(marked, second.result, occurrences, second.occurrences) }
  const assertions = [
    '125 ngoài vùng giữ nguyên', 'Giá trị khách hàng đồng nhất ở 2 vị trí',
    'Văn bản và kiểu chữ ngoài vùng không đổi', 'Danh sách và bảng không đổi cấu trúc',
    'Phụ lục và tab con trùng snapshot', 'Vùng kề không ghi giữ nguyên neo ở lần 2',
  ]
  if (process.argv.includes('--extended-structure')) assertions.push('Đầu/chân trang, ảnh nội tuyến và bảng gộp ô khớp cấu trúc API')
  evidence.assertions = assertions
  evidence.status = 'passed'
  await record()
  console.log('Đã xác minh hai lần cập nhật trên Google Docs. Bằng chứng:', evidencePath)
}

try {
  await main()
} catch (error) {
  evidence.status = 'failed'
  evidence.stage = stage
  evidence.error = error instanceof GoogleError ? error.message :
    error instanceof assert.AssertionError ? error.message : error instanceof Error ? error.message : 'unknown'
  await record()
  console.error(stage, evidence.error)
  if (error instanceof GoogleError && stage === 'tạo fixture') console.error(error.detail)
  process.exitCode = 1
}
