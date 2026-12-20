import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Block, DocumentPageLayout, DocumentPageText, Range } from '../core/docs.ts'
import {
  borderCss,
  computeListMarkers,
  groupDocItems,
  paperStyleVars,
  paragraphCss,
  paragraphFont,
  runTextStyle,
} from './doc-layout.ts'
import type { DocRegion } from './doc-layout.ts'
import { pageStarts, pageUnits } from './doc-pagination.ts'
import type { PageUnit } from './doc-pagination.ts'

const firstPage = [0]
const noBreaks: number[] = []

function PageText({ text, edge }: { text: DocumentPageText; edge: 'header' | 'footer' }) {
  return <div className={'paper-page-text paper-' + edge} style={{ '--doc-edge-offset': `${text.offsetPt}pt` } as CSSProperties}>
    {text.blocks.map(block => <div key={block.id} style={paragraphFont(block)}>
      <p style={paragraphCss(block)}>
        {block.runs.map(run => <span key={run.start} style={runTextStyle({ ...block.defaultTextStyle, ...run.style }, false)}>
          {run.text}
        </span>)}
      </p>
    </div>)}
  </div>
}

function renderRuns(
  block: Block,
  regions: DocRegion[],
  active: string,
  choose: (id: string) => void,
  suggested: Range[] = [],
) {
  return block.runs.map(run => {
    const relevant = regions.filter(item => item.range.startIndex < run.end && item.range.endIndex > run.start)
    const proposed = suggested.filter(range => range.startIndex < run.end && range.endIndex > run.start)
    const points = Array.from(new Set([
      run.start,
      run.end,
      ...[...relevant.map(item => item.range), ...proposed].flatMap(range => [
        Math.max(run.start, range.startIndex),
        Math.min(run.end, range.endIndex),
      ]),
    ])).sort((a, b) => a - b)

    const mergedStyle = block.defaultTextStyle ? { ...block.defaultTextStyle, ...run.style } : run.style

    return points.slice(0, -1).map((start, i) => {
      const region = relevant.find(item => item.range.startIndex <= start && item.range.endIndex > start)
      const isProposed = !region && proposed.some(range => range.startIndex <= start && range.endIndex > start)
      return (
        <span
          key={start}
          data-start={start}
          className={region ? 'marked ' + (region.id === active ? 'marked-active' : '') : isProposed ? 'proposed-mark' : undefined}
          style={runTextStyle(mergedStyle, !!region || isProposed)}
          onClick={() => region && choose(region.id)}
        >
          {run.text.slice(start - run.start, points[i + 1] - run.start)}
        </span>
      )
    })
  })
}

export function DocPaperContent({
  blocks,
  page,
  pageBreaks = noBreaks,
  header,
  footer,
  pageLabel,
  regions,
  active,
  editing,
  editable,
  touchMode,
  onSelectRegion,
  onTapBlock,
}: {
  blocks: Block[]
  page?: DocumentPageLayout
  pageBreaks?: number[]
  header?: DocumentPageText
  footer?: DocumentPageText
  pageLabel: (number: number) => string
  regions: DocRegion[]
  active: string
  editing: boolean
  editable: boolean
  touchMode: boolean
  onSelectRegion: (region: DocRegion) => void
  onTapBlock: (block: Block) => void
}) {
  const paged = !!page?.widthPt && !!page.heightPt && !page.pageless
  const markers = useMemo(() => computeListMarkers(blocks), [blocks])
  const units = useMemo(() => pageUnits(groupDocItems(blocks), paged), [blocks, paged])
  const grid = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<{ units: PageUnit[]; starts: number[] }>()
  const starts = paged && layout?.units === units ? layout.starts : firstPage

  useLayoutEffect(() => {
    const root = grid.current
    const sheet = root?.firstElementChild
    if (!paged || !root || !sheet) return
    const elements = root.querySelectorAll<HTMLElement>('[data-page-unit]')
    const measure = () => {
      const box = sheet.getBoundingClientRect()
      if (!box.width) return
      const style = getComputedStyle(sheet)
      const scale = box.width / parseFloat(style.width)
      const capacity = parseFloat(style.minHeight) - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) -
        parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth)
      const heights = [...elements].map(element => element.getBoundingClientRect().height / scale)
      const next = pageStarts(units, pageBreaks, heights, Math.max(1, capacity))
      if (next.length !== starts.length || next.some((start, i) => start !== starts[i])) setLayout({ units, starts: next })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    elements.forEach(element => observer.observe(element))
    return () => observer.disconnect()
  }, [paged, page, pageBreaks, units, starts])

  function renderParagraph(block: Block, unit?: number) {
    const canTap = editing && editable && touchMode && block.selectable && block.runs.some(run => run.text.trim())
    const tap = canTap ? () => onTapBlock(block) : undefined
    const marker = markers.get(block.id)
    return (
      <div key={block.id} style={paragraphFont(block)} data-page-unit={unit}>
        <p
          data-block={block.id}
          data-doc-start={block.start}
          data-selectable={String(block.selectable)}
          data-marker={marker}
          className={'block-' + block.kind + (canTap ? ' tap-target' : '')}
          style={paragraphCss(block)}
          role={canTap ? 'button' : undefined}
          tabIndex={canTap ? 0 : undefined}
          onClick={tap}
          onKeyDown={canTap ? event => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              tap?.()
            }
          } : undefined}
        >
          {renderRuns(block, regions, active, id => {
            const region = regions.find(item => item.id === id)
            if (region && !canTap) onSelectRegion(region)
          })}
        </p>
      </div>
    )
  }

  function renderItems(from: number, to: number) {
    const contents = []
    for (let index = from; index < to;) {
      const unit = units[index]
      const item = unit.item
      if (item.kind === 'block') {
        contents.push(renderParagraph(item.block, index++))
        continue
      }
      const firstUnit = index++
      while (index < to && units[index].item === item) index++
      const firstRow = unit.row ?? 0
      const rowCount = unit.row === undefined ? item.rows : index - firstUnit
      const totalWidth = item.columnWidths?.reduce((sum, w) => sum + w, 0) ?? 0
      const covered = new Set<string>()
      contents.push(
        <table key={item.id + ':' + firstRow} className="doc-table" data-page-unit={unit.row === undefined ? firstUnit : undefined}>
          {totalWidth > 0 && item.columnWidths && (
            <colgroup>
              {item.columnWidths.map((width, idx) => (
                <col key={idx} style={width > 0 ? { width: `${(width / totalWidth) * 100}%` } : undefined} />
              ))}
            </colgroup>
          )}
          <tbody>
            {Array.from({ length: rowCount }, (_, relativeRow) => {
              const rowIdx = firstRow + relativeRow
              return <tr key={rowIdx} data-page-unit={unit.row === undefined ? undefined : firstUnit + relativeRow}>
                {Array.from({ length: item.cols }, (_, colIdx) => {
                  const key = `${rowIdx}:${colIdx}`
                  if (covered.has(key)) return null
                  const cell = item.cells.get(key)
                  const cs = cell?.cellStyle
                  const rowSpan = cs?.rowSpan ?? 1
                  const colSpan = cs?.columnSpan ?? 1
                  for (let dr = 0; dr < rowSpan; dr++) {
                    for (let dc = 0; dc < colSpan; dc++) {
                      if (dr !== 0 || dc !== 0) covered.add(`${rowIdx + dr}:${colIdx + dc}`)
                    }
                  }
                  const hasAnyBorderSpec = !!(cs?.borderTop || cs?.borderBottom || cs?.borderLeft || cs?.borderRight)
                  const cellCss: CSSProperties = {
                    backgroundColor: cs?.backgroundColor,
                    verticalAlign: cs?.contentAlignment === 'MIDDLE' ? 'middle' : cs?.contentAlignment === 'BOTTOM' ? 'bottom' : 'top',
                    paddingTop: cs?.paddingTop !== undefined ? `${cs.paddingTop}pt` : '4pt',
                    paddingBottom: cs?.paddingBottom !== undefined ? `${cs.paddingBottom}pt` : '4pt',
                    paddingLeft: cs?.paddingLeft !== undefined ? `${cs.paddingLeft}pt` : '6pt',
                    paddingRight: cs?.paddingRight !== undefined ? `${cs.paddingRight}pt` : '6pt',
                    borderTop: borderCss(cs?.borderTop, hasAnyBorderSpec),
                    borderBottom: borderCss(cs?.borderBottom, hasAnyBorderSpec),
                    borderLeft: borderCss(cs?.borderLeft, hasAnyBorderSpec),
                    borderRight: borderCss(cs?.borderRight, hasAnyBorderSpec),
                  }
                  return (
                    <td key={colIdx} rowSpan={rowSpan > 1 ? rowSpan : undefined} colSpan={colSpan > 1 ? colSpan : undefined} style={cellCss}>
                      {cell?.blocks.map(block => renderParagraph(block))}
                    </td>
                  )
                })}
              </tr>
            })}
          </tbody>
        </table>
      )
    }
    return contents
  }

  return (
    <div className={paged ? 'paper-pages' : undefined} ref={grid}>
      {starts.map((start, i) => <div key={i} className={paged ? 'paper paper-paged' : 'paper'}
        role={paged ? 'group' : undefined} aria-label={paged ? pageLabel(i + 1) : undefined} style={paperStyleVars(page)}>
        {paged && header && <PageText text={header} edge="header" />}
        {renderItems(start, starts[i + 1] ?? units.length)}
        {paged && footer && <PageText text={footer} edge="footer" />}
      </div>)}
    </div>
  )
}
