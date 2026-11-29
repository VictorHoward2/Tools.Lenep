import assert from 'node:assert/strict'
import test from 'node:test'
import { suggestField } from '../src/web/mark-suggestion.ts'

const suggest = (text: string, before = '', names: string[] = []) => suggestField(text, before, type => type, names)

test('Gợi ý tên từ nhãn gần nhất và phân biệt tên đã có', () => {
  assert.deepEqual(suggest('125', 'Số hợp đồng: '), { name: 'Số hợp đồng', data: { type: 'int', grouping: false } })
  assert.equal(suggest('125', 'Số hợp đồng: 126 | Mã đối chiếu: ').name, 'Mã đối chiếu')
  assert.equal(suggest('An', 'Khách hàng: ', ['KHÁCH HÀNG', 'Khách hàng 2']).name, 'Khách hàng 3')
  assert.equal(suggest('Nguyễn Văn An').name, 'Nguyễn Văn An')
  assert.equal(suggest('Nguyễn Văn An', 'Câu trước không phải nhãn. ').name, 'Nguyễn Văn An')
})

test('Nhận diện ngày có thật và giữ thứ tự ngày/tháng đã nhận diện', () => {
  assert.deepEqual(suggest('2024-02-29').data, { type: 'date', dateFormat: 'iso' })
  assert.deepEqual(suggest('29/02/2024').data, { type: 'date', dateFormat: 'dmy' })
  assert.deepEqual(suggest('02/29/2024').data, { type: 'date', dateFormat: 'mdy' })
  assert.deepEqual(suggest('01/02/2024').data, { type: 'date', dateFormat: 'dmy' })
  assert.equal(suggest('29/02/2023').data.type, 'string')
})

test('Gợi ý số nguyên, số thập phân và cách trình bày đã nhận diện', () => {
  assert.deepEqual(suggest('1.250,50').data, { type: 'float', locale: 'vi', grouping: true, decimals: 2 })
  assert.deepEqual(suggest('1,250.50').data, { type: 'float', locale: 'en', grouping: true, decimals: 2 })
  assert.deepEqual(suggest('1.250.000').data, { type: 'int', locale: 'vi', grouping: true })
  assert.deepEqual(suggest('-0.125').data, { type: 'float', locale: 'en', grouping: false, decimals: 3 })
  assert.equal(suggest('1.500').data.type, 'string')
  assert.equal(suggest('1,500').data.type, 'string')
})

test('Giữ số 0 đầu và số nhận dạng dưới dạng văn bản', () => {
  assert.equal(suggest('00125').data.type, 'string')
  assert.equal(suggest('0912345678', 'Điện thoại: ').data.type, 'string')
  assert.equal(suggest('123456789012', 'CCCD: ').data.type, 'string')
  assert.equal(suggest('125', 'Mã đối chiếu: ').data.type, 'string')
  assert.equal(suggest('+84 912 345 678').data.type, 'string')
  assert.equal(suggest('Soạn 123').name, 'string')
})
