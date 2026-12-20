import assert from 'node:assert/strict'
import test from 'node:test'
import { batchCsvTemplate, batchCsvTemplateColumns, matchingColumn, normalizedInput, parseCsv, sheetDate } from '../src/core/batch.ts'
import type { Block } from '../src/core/docs.ts'
import { google, GoogleError } from '../src/server/google.ts'
import { scanMarks } from '../src/web/auto-mark.ts'

test('Gợi ý giữ biên UTF-16, kiểu định danh, ngữ cảnh và vùng đã có', () => {
  let start = 1
  function block(text: string, table?: Block['table']): Block {
    const end = start + text.length + 1
    const result: Block = { id: String(start), tabId: 'body', start, end, selectable: true,
      kind: table ? 'cell' : 'paragraph', table, runs: [{ start, end, style: {}, text: text + '\n' }] }
    start = end
    return result
  }
  const data = [
    block('Khách hàng: 📄 Việt Nam | MST: 00125'),
    block('Kính gửi {{khach_hang}},'),
    block('Ngày ký: 03/04/2026'),
    block('Số tiền: 1.250,50 USD'),
    block('Điều 2. Thanh toán'),
    block('Tên', { id: 'table', row: 0, column: 0, rows: 2, cells: 2 }),
    block('Vai trò', { id: 'table', row: 0, column: 1, rows: 2, cells: 2 }),
    block('Nguyễn An', { id: 'table', row: 1, column: 0, rows: 2, cells: 2 }),
    block('Đại diện', { id: 'table', row: 1, column: 1, rows: 2, cells: 2 }),
  ]
  const result = scanMarks(data, [], [])
  assert.deepEqual(result.map(item => item.text), [
    '📄 Việt Nam', '00125', '{{khach_hang}}', '03/04/2026', '1.250,50', 'Nguyễn An', 'Đại diện',
  ])
  assert.equal(result[0].range.endIndex - result[0].range.startIndex, '📄 Việt Nam'.length)
  assert.equal(result[1].data.type, 'string')
  assert.equal(result[2].group, 'khach_hang')
  assert.equal(result[3].review, true)
  assert.equal(result[5].review, true)
  assert.equal(scanMarks(data, [result[1].range], []).some(item => item.text === '00125'), false)
})

test('CSV, số theo ngôn ngữ, ngày Sheets và tiêu đề trùng', () => {
  assert.deepEqual(parseCsv('\uFEFFMa HS,Tên\r\n00125,"Công ty Sao Mai, ""Chi nhánh 1"""\r\n', ','),
    [['Ma HS', 'Tên'], ['00125', 'Công ty Sao Mai, "Chi nhánh 1"']])
  assert.deepEqual(parseCsv('A;B\n1;"hai\ndòng"\n', ';'), [['A', 'B'], ['1', 'hai\ndòng']])
  assert.throws(() => parseCsv('A,"mở', ','))
  assert.deepEqual(normalizedInput('00125', { type: 'string' }, {}), { intent: 'set', value: '00125' })
  assert.deepEqual(normalizedInput('1.250.000', { type: 'int' }, { locale: 'vi' }), { intent: 'set', value: '1250000' })
  assert.throws(() => normalizedInput('1.500', { type: 'float' }, {}))
  assert.deepEqual(normalizedInput('03/04/2026', { type: 'date' }, { date: 'dmy' }), { intent: 'set', value: '2026-04-03' })
  assert.equal(sheetDate(2), '1900-01-01')
  assert.throws(() => normalizedInput({ text: '#REF!', error: true }, { type: 'string' }, {}))
  assert.equal(matchingColumn('Ngày ký', [{ id: '1', name: 'Ngay ky' }]), '1')
  assert.equal(matchingColumn('Ngày ký', [{ id: '1', name: 'Ngay ky' }, { id: '2', name: 'Ngày ký' }]), undefined)
})

test('Google Sheets phân biệt API bị tắt với thiếu quyền đọc tệp', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ error: {
    status: 'PERMISSION_DENIED',
    details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'SERVICE_DISABLED' }],
  } }, { status: 403 }))
  const gateway = google('fixture')
  await assert.rejects(gateway.spreadsheet('fixture'), error => error instanceof GoogleError && error.reason === 'SERVICE_DISABLED')
  fetch.mock.mockImplementation(async () => Response.json({ error: {
    status: 'PERMISSION_DENIED', errors: [{ reason: 'appNotAuthorizedToFile' }],
  } }, { status: 403 }))
  await assert.rejects(gateway.spreadsheet('fixture'), error => error instanceof GoogleError && error.reason === 'appNotAuthorizedToFile')
})

test('CSV mẫu chỉ chứa mã nhập tay và ghép chính xác các mã gần giống nhau', () => {
  const fields = [
    { code: 'don_gia', source: { kind: 'manual' } },
    { code: 'don__gia', source: { kind: 'manual' } },
    { code: 'thanh_tien', source: { kind: 'formula', expression: 'don_gia * don__gia' } },
  ] as const
  const csv = batchCsvTemplate([...fields])
  assert.equal(csv, '\uFEFFdon_gia,don__gia\r\n')
  assert.equal(batchCsvTemplate([fields[2]]), '')
  const [headers, first, second] = parseCsv(csv + '12,3\r\n15,2\r\n', ',')
  const columns = headers.map((name, i) => ({ id: String(i), name }))
  assert.deepEqual([first, second], [['12', '3'], ['15', '2']])
  assert.equal(batchCsvTemplateColumns([...fields], columns.toReversed())?.get('don__gia'), '1')
  assert.equal(batchCsvTemplateColumns([...fields], [{ id: '1', name: 'don_gia' }, { id: '2', name: 'don_gia' }]), undefined)
})
