import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Block } from '../src/core/docs.ts'
import { inspectMark, markTokens, matchingMarks } from '../src/web/mark-selection.ts'

function block(start: number, parts: string[], selectable = true): Block {
  let end = start
  const runs = parts.map(text => {
    const run = { start: end, end: end + text.length, text, style: {} }
    end = run.end
    return run
  })
  return { id: 'tab:' + start, tabId: 'tab', start, end, runs, kind: 'paragraph', selectable }
}

test('Tìm vị trí trùng nguyên văn, bỏ qua từ dài hơn, vùng đã chọn và đoạn không hỗ trợ', () => {
  const first = block(1, ['Tên: Nguy', 'ễn An | Khác: Nguyễn Anh\n'])
  const second = block(first.end, ['Đại diện: Nguyễn An\n'])
  const skipped = block(second.end, ['Nguyễn An\n'], false)
  const hits = matchingMarks([first, second, skipped], 'Nguyễn An', [])
  assert.deepEqual(hits.map(item => item.before), ['Tên: ', 'Đại diện: '])
  assert.equal(hits[0].range.startIndex, 6)
  assert.deepEqual(matchingMarks([first, second], 'Nguyễn An', [hits[0].range]), [hits[1]])
  assert.deepEqual(matchingMarks([first, second], 'nguyễn an', []), [])
})

test('Tìm số nguyên riêng biệt, bỏ số có dấu, số lẻ và phần của mã', () => {
  const paragraph = block(1, ['125 | -125 | 125.30 | 0,125 | 1250 | M125 | 125.\n'])
  const matches = matchingMarks([paragraph], '125', [])
  assert.deepEqual(matches.map(item => item.range.startIndex), [1, paragraph.end - 5])
})

test('Chọn bằng chạm giữ đúng tọa độ UTF-16 qua nhiều đoạn định dạng', () => {
  const paragraph = block(21, ['Tên: ', '👩‍💻 Việt ', 'Nam\n'])
  const tokens = markTokens(paragraph)
  const first = tokens.find(word => word.segment === '👩‍💻')!
  const last = tokens.find(word => word.segment === 'Nam')!
  const range = { tabId: 'tab', startIndex: paragraph.start + first.index, endIndex: paragraph.start + last.index + 3 }
  assert.equal(inspectMark(paragraph, range)?.text, '👩‍💻 Việt Nam')
  assert.equal(inspectMark(paragraph, { ...range, startIndex: range.startIndex + 2 }), undefined)
  assert.equal(inspectMark(paragraph, { ...range, tabId: 'another-tab' }), undefined)
})
