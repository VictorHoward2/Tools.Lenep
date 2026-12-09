import assert from 'node:assert/strict'
import test from 'node:test'
import { blocksFor, inspectRange, pageBreaksFor } from '../src/core/docs.ts'
import type { Structure, Tab } from '../src/core/docs.ts'
import { groupDocItems } from '../src/web/doc-layout.ts'
import { pageStarts, pageUnits } from '../src/web/doc-pagination.ts'

function paragraph(startIndex: number, content: string): Structure {
  const endIndex = startIndex + content.length
  return { startIndex, endIndex, paragraph: { elements: [{ startIndex, endIndex, textRun: { content } }] } }
}

function tab(content: Structure[]): Tab {
  return { tabProperties: { tabId: 'test', title: 'Mẫu' }, documentTab: { body: { content } } }
}

test('Page breaks from Docs start new sheets and do not change UTF-16 coordinates', () => {
  const heading = paragraph(30, 'Mục mới\n')
  heading.paragraph!.paragraphStyle = { pageBreakBefore: true }
  const source = tab([
    { endIndex: 1, sectionBreak: { sectionStyle: { sectionType: 'NEXT_PAGE' } } },
    { startIndex: 1, endIndex: 7, paragraph: { elements: [paragraph(1, 'Một\n').paragraph!.elements[0],
      { startIndex: 5, endIndex: 6, pageBreak: {} }, paragraph(6, '\n').paragraph!.elements[0]] } },
    paragraph(7, 'Việt 😀\n'),
    { startIndex: 18, endIndex: 19, sectionBreak: { sectionStyle: { sectionType: 'NEXT_PAGE' } } },
    paragraph(19, 'Phụ lục\n'), heading,
  ])
  const blocks = blocksFor(source)
  const units = pageUnits(groupDocItems(blocks), true)
  assert.deepEqual(pageBreaksFor(source), [6, 19])
  assert.deepEqual(pageStarts(units, pageBreaksFor(source), [12, 12, 12, 12], 300), [0, 1, 2, 3])
  assert.equal(blocks[0].selectable, false)
  assert.deepEqual(blocks[1].runs.map(({ start, end }) => [start, end]), [[7, 16]])
  const doc = { documentId: 'fake', title: 'Mẫu', tabs: [source] }
  assert.equal(inspectRange(doc, { tabId: 'test', startIndex: 13, endIndex: 15 }).text, '😀')
})

test('Automatic pagination keeps headings with their next paragraph and keeps tall content visible', () => {
  const heading = paragraph(10, 'Tiêu đề\n')
  heading.paragraph!.paragraphStyle = { keepWithNext: true }
  const units = pageUnits(groupDocItems(blocksFor(tab([paragraph(1, 'Mở đầu\n'), heading,
    paragraph(21, 'Nội dung\n'), paragraph(31, 'Nội dung dài\n'), paragraph(48, 'Kết\n')]))), true)
  assert.deepEqual(pageStarts(units, [], [65, 20, 30, 150, 20], 100), [0, 1, 3, 4])
  assert.deepEqual(pageStarts(units.slice(0, 1), [20, 21], [65], 100), [0, 1, 1])
})

test('Simple tables split between rows while a vertical merged cell stays together', () => {
  const table = { startIndex: 1, table: { tableRows: [1, 20, 40].map(start => ({
    tableCells: [{ content: [paragraph(start + 1, 'Ô thử\n')], tableCellStyle: { rowSpan: 1 } }],
  })) } }
  const units = pageUnits(groupDocItems(blocksFor(tab([table]))), true)
  assert.deepEqual(units.map(unit => unit.row), [0, 1, 2])
  assert.deepEqual(pageStarts(units, [], [45, 45, 45], 100), [0, 2])
  table.table.tableRows[0].tableCells[0].tableCellStyle.rowSpan = 2
  assert.equal(pageUnits(groupDocItems(blocksFor(tab([table]))), true).length, 1)
})
