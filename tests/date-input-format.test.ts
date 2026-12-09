import assert from 'node:assert/strict'
import test from 'node:test'
import { formatDateInput, parseDateInput } from '../src/web/date-input-format.ts'

test('Định dạng nhập ngày giải nghĩa đúng thứ tự và giữ ngày đã nhập khi đổi cách hiển thị', () => {
  assert.equal(parseDateInput('03/10/2024', 'dmy'), '2024-10-03')
  assert.equal(parseDateInput('03/10/2024', 'mdy'), '2024-03-10')
  const entered = parseDateInput(' 3/10/2024 ', 'dmy')
  assert.equal(formatDateInput(entered, 'dmy'), '03/10/2024')
  assert.equal(formatDateInput(entered, 'mdy'), '10/03/2024')
  assert.equal(parseDateInput(formatDateInput(entered, 'mdy'), 'mdy'), entered)
  assert.equal(parseDateInput('2024-10-03', 'mdy'), entered)
})

test('Ô nhập ngày kiểm tra ngày nhuận và từ chối ngày không có thật hoặc chưa hoàn chỉnh', () => {
  assert.equal(parseDateInput('29/02/2024', 'dmy'), '2024-02-29')
  assert.equal(parseDateInput('02/29/2024', 'mdy'), '2024-02-29')
  for (const value of ['29/02/2025', '31/04/2024', '02/29/2024', '01/01/0000', '03/10/', '']) {
    assert.equal(parseDateInput(value, 'dmy'), '')
  }
  assert.equal(formatDateInput('', 'dmy'), '')
})
