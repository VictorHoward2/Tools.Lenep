import type { DocRenderItem } from './doc-layout.ts'

type Table = Extract<DocRenderItem, { kind: 'table' }>
export type PageUnit = {
  item: DocRenderItem
  start: number
  row?: number
  breakBefore?: boolean
  keepWithNext?: boolean
}

function tableUnits(item: Table, paged: boolean): PageUnit[] {
  const cells = [...item.cells.values()]
  const start = cells[0]?.blocks[0]?.start ?? 0
  if (!paged || cells.some(cell => (cell.cellStyle?.rowSpan ?? 1) > 1)) return [{ item, start }]
  const rowStarts = new Map<number, number>()
  for (const cell of cells) if (!rowStarts.has(cell.row)) rowStarts.set(cell.row, cell.blocks[0].start)
  return Array.from({ length: item.rows }, (_, row) => ({ item, start: rowStarts.get(row) ?? start, row }))
}

export function pageUnits(items: DocRenderItem[], paged: boolean): PageUnit[] {
  return items.flatMap(item => item.kind === 'table' ? tableUnits(item, paged) : [{
    item, start: item.block.start, breakBefore: item.block.paragraphStyle?.pageBreakBefore,
    keepWithNext: item.block.paragraphStyle?.keepWithNext,
  }])
}

export function pageStarts(units: PageUnit[], breaks: number[], heights: number[], capacity: number) {
  const starts = [0]
  let explicit = 0
  let used = 0
  // Account for a chain of headings that Google Docs marks to keep together.
  const groups = heights.slice()
  for (let i = units.length - 2; i >= 0; i--) {
    if (units[i].keepWithNext && !units[i + 1].breakBefore) groups[i] += groups[i + 1]
  }
  for (const [i, unit] of units.entries()) {
    while (explicit < breaks.length && breaks[explicit] <= unit.start) {
      starts.push(i)
      used = 0
      explicit++
    }
    const required = groups[i] <= capacity + 1 ? groups[i] : heights[i]
    // A single oversized unit can grow its sheet. Subsequent units start a fresh sheet.
    if (i > starts.at(-1)! && (unit.breakBefore || used + required > capacity + 1)) {
      starts.push(i)
      used = 0
    }
    used += heights[i]
  }
  for (; explicit < breaks.length; explicit++) starts.push(units.length)
  return starts
}
