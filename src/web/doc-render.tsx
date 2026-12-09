import type { CSSProperties } from 'react'
import type { Block, Range } from '../core/docs.ts'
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

export { paperStyleVars }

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
  regions,
  active,
  editing,
  editable,
  touchMode,
  onSelectRegion,
  onTapBlock,
}: {
  blocks: Block[]
  regions: DocRegion[]
  active: string
  editing: boolean
  editable: boolean
  touchMode: boolean
  onSelectRegion: (region: DocRegion) => void
  onTapBlock: (block: Block) => void
}) {
  const markers = computeListMarkers(blocks)
  const items = groupDocItems(blocks)

  function renderParagraph(block: Block) {
    const canTap = editing && editable && touchMode && block.selectable && block.runs.some(run => run.text.trim())
    const tap = canTap ? () => onTapBlock(block) : undefined
    const marker = markers.get(block.id)
    return (
      <div key={block.id} style={paragraphFont(block)}>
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

  return (
    <>
      {items.map(item => {
        if (item.kind === 'block') return renderParagraph(item.block)
        const totalWidth = item.columnWidths?.reduce((sum, w) => sum + w, 0) ?? 0
        const covered = new Set<string>()
        return (
          <table key={item.id} className="doc-table">
            {totalWidth > 0 && item.columnWidths && (
              <colgroup>
                {item.columnWidths.map((width, idx) => (
                  <col key={idx} style={width > 0 ? { width: `${(width / totalWidth) * 100}%` } : undefined} />
                ))}
              </colgroup>
            )}
            <tbody>
              {Array.from({ length: item.rows }, (_, rowIdx) => (
                <tr key={rowIdx}>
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
                        {cell?.blocks.map(renderParagraph)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )
      })}
    </>
  )
}
