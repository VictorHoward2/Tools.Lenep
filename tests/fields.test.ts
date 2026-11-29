import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { addDate, parseDate, todayAt } from '../src/core/calendar.ts'
import { compileFields, defaultField, evaluateFields, fieldDrafts } from '../src/core/fields.ts'
import type { FieldDraft, FieldInput } from '../src/core/fields.ts'
import { calculate, number, parseFormula } from '../src/core/formula.ts'
import { words } from '../src/core/words.ts'
import { compatibleInputs } from '../src/server/documents.ts'
import type { Pin } from '../src/server/save-queue.ts'

const previewDay = '2026-11-29'
const context = { today: previewDay, counters: new Map() }
function expr(source: string) {
  return calculate(parseFormula(source, new Map()), () => { throw new Error('Unexpected reference') }).toFixed()
}
test('Công thức Decimal theo các quy ước nghiệm thu', () => {
  const examples = {
    '2^3^2': '512', '-2^2': '-4', '(-2)^2': '4', '2^-2': '0.25',
    'QUOTIENT(-7,3)': '-2', 'MOD(-7,3)': '-1', 'ROUND(2.5,0)': '3',
    'ROUND(-2.5,0)': '-3', 'ROUND(-2.4,0)': '-2', '0.1+0.2': '0.3',
    'ROUND(0.125,2)+ROUND(0.125,2)': '0.26', 'ABS(-3)+CEIL(1.2)+FLOOR(2.9)+SQRT(9)': '10',
  }
  for (const [source, expected] of Object.entries(examples)) assert.equal(expr(source), expected, source)
  for (const source of ['1/0', 'SQRT(-1)', '2^251', 'ROUND(1,2.5)', 'Math.random()', 'unknown + 1']) {
    assert.throws(() => expr(source), Error, source)
  }
})

test('Công thức lưu tham chiếu theo ID và báo đường dẫn vòng lặp', () => {
  const a = defaultField(randomUUID(), 'Trái', 'a')
  const b = defaultField(randomUUID(), 'Phải', 'b')
  const defs = compileFields([
    { ...a, type: 'float', source: { kind: 'formula', expression: 'b+1' } },
    { ...b, type: 'float', source: { kind: 'formula', expression: 'a+1' } },
  ])
  assert.throws(() => evaluateFields(defs, new Map(), new Map(), context), /a → b → a/)
  const renamed = fieldDrafts(defs.map(field => field.id === b.id ? { ...field, code:'new_b' } : field))
  assert.match(JSON.stringify(renamed), /new_b\+1/)
})

test('Đọc số tiếng Việt qua từng hàng, âm, phần lẻ và tùy chọn', () => {
  const inputs = {
    '0': 'không', '15': 'mười lăm', '21': 'hai mươi mốt', '24': 'hai mươi tư', '25': 'hai mươi lăm',
    '105': 'một trăm linh năm', '2026': 'hai nghìn không trăm hai mươi sáu',
    '1000005': 'một triệu không trăm linh năm', '1000000000': 'một tỷ', '-3.04': 'âm ba phẩy không bốn',
  }
  for (const [value, text] of Object.entries(inputs)) assert.equal(words(number(value), { language: 'vi' }), text)
  assert.equal(words(number('1024'), { language: 'vi', thousands: 'ngàn', four: 'bốn', capitalize: true }),
    'Một ngàn không trăm hai mươi bốn')
  assert.equal(words(number('105'), { language: 'vi', remainder: 'lẻ' }), 'một trăm lẻ năm')
})

test('Đọc tiền làm tròn nhất quán với số hiển thị', () => {
  const base = defaultField(randomUUID(), 'Tiền', 'money')
  const label = defaultField(randomUUID(), 'Tiền bằng chữ', 'label')
  const fields = compileFields([
    { ...base, type:'float', locale:'en', currency:'USD' }, { ...label, source: {
      kind: 'words', fieldId: base.id, language: 'en', currency: 'USD',
    } },
  ])
  const result = evaluateFields(fields, new Map(), new Map([[base.id, { intent: 'set', value: '1.995' }]]), context)
  assert.equal(result.values.get(base.id), '2.00')
  assert.equal(result.values.get(label.id), 'two US dollars')
  assert.equal(words(number('-1.005'), { language:'en', currency:'USD' }), 'minus one US dollar and one cent')
  assert.equal(words(number('1.5'), { language:'vi', currency:'VND', exact:true }), 'hai đồng chẵn')
})

test('Ngày kẹp cuối tháng, năm nhuận và ngày đã chốt qua nửa đêm', () => {
  assert.equal(addDate('2023-01-31', 1, 'month'), '2023-02-28')
  assert.equal(addDate('2024-01-31', 1, 'month'), '2024-02-29')
  assert.equal(addDate('2024-02-29', 1, 'year'), '2025-02-28')
  assert.equal(addDate('2024-02-29', -1, 'day'), '2024-02-28')
  assert.throws(() => parseDate('2023-02-29'))
  const d = defaultField(randomUUID(), 'Ngày', 'date')
  const defs = compileFields([{ ...d, type:'date', source:{ kind:'today' } }])
  const before = todayAt(new Date('2026-11-29T16:59:00Z'), 'Asia/Bangkok')
  const after = todayAt(new Date('2026-11-29T17:01:00Z'), 'Asia/Bangkok')
  assert.notEqual(before, after)
  assert.equal(evaluateFields(defs, new Map(), new Map(), { ...context, today: before }).values.get(d.id), '2026-11-29')
})

test('Giữ nguyên, xuất trống, tiền tố và tham chiếu trường tùy chọn', () => {
  const a = defaultField(randomUUID(), 'Số', 'source')
  const b = defaultField(randomUUID(), 'Tổng', 'total')
  const fields = compileFields([
    { ...a, type:'float', required:false, prefix:'[', suffix:']' },
    { ...b, type:'float', source: { kind:'formula', expression:'source+1' } },
  ])
  const current = new Map([[a.id, ['[12]','[12]']]])
  const retained = evaluateFields(fields, current, new Map(), context)
  assert(!retained.values.has(a.id))
  assert.equal(retained.values.get(b.id), '13')
  assert.throws(() => evaluateFields(fields, new Map([[a.id, ['[12]','[13]']]]), new Map(), context), /khác nhau/)
  assert.throws(() => evaluateFields(fields, current, new Map([[a.id, { intent:'blank' }]]), context), /không có giá trị/)
  const blank = evaluateFields([fields[0]], current, new Map([[a.id, { intent:'blank' }]]), context)
  assert.equal(blank.values.get(a.id), '')
  const fresh = evaluateFields(fields, current, new Map([[a.id, { intent:'set', value:'10' }]]), context)
  assert.equal(fresh.values.get(a.id), '[10]')
})

test('Mã có số 0 đầu giữ dạng string, từ chối nhiều dòng và int thập phân', () => {
  const item = defaultField(randomUUID(), 'Mã', 'code')
  const fields = compileFields([item])
  const set = (value: string) => new Map<string, FieldInput>([[item.id, { intent:'set', value }]])
  assert.equal(evaluateFields(fields, new Map(), set('0012'), context).values.get(item.id), '0012')
  assert.throws(() => evaluateFields(fields, new Map(), set('a\nb'), context), /một dòng/)
  assert.throws(() => evaluateFields(compileFields([{ ...item, type:'int' }]), new Map(), set('1.1'), context), /số nguyên/)
})

test('Dùng lại lịch sử theo ID, loại và nguồn thủ công', () => {
  const a = defaultField(randomUUID(), 'Giữ lại', 'one')
  const b = defaultField(randomUUID(), 'Đã đổi kiểu', 'two')
  const c = defaultField(randomUUID(), 'Đã xóa', 'three')
  const fields = compileFields([a,b,c])
  const inputs: Pin['inputs'] = fields.map(field => [field.id, { intent:'set', value:'mẫu' }])
  const run = { fields, inputs } as Pin
  const actual = compatibleInputs(run, compileFields([a, { ...b, type:'date' }]))
  assert.deepEqual(actual.inputs, [inputs[0]])
  assert.deepEqual(actual.skipped, ['Đã đổi kiểu', 'Đã xóa'])
})
