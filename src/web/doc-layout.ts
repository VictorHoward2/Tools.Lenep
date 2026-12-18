import type { CSSProperties } from 'react'
import type { Block, BorderSpec, DocumentPageLayout, Selection } from '../core/docs.ts'
import { rgbCss } from '../core/docs.ts'

export type DocRegion = Selection & { id: string; fieldId: string }

const sansFonts = new Set([
  'arial', 'roboto', 'inter', 'open sans', 'helvetica', 'calibri', 'verdana',
  'tahoma', 'montserrat', 'lato', 'be vietnam pro', 'nunito', 'source sans pro',
  'noto sans', 'trebuchet ms', 'segoe ui', 'cabin',
])

const monoFonts = new Set([
  'courier new', 'consolas', 'roboto mono', 'source code pro', 'jetbrains mono', 'fira code', 'monospace',
])

/**
 * Maps a Google Docs font family name to a CSS font stack with full Vietnamese combining-mark support.
 */
export function docFontFamily(name?: unknown): string | undefined {
  if (typeof name !== 'string' || !name.trim()) return undefined
  const clean = name.trim().replaceAll('"', '')
  const lower = clean.toLowerCase()
  if (monoFonts.has(lower)) return `"${clean}", "Courier New", monospace`
  if (sansFonts.has(lower)) return `"${clean}", "Be Vietnam Pro", Arial, sans-serif`
  if (lower === 'georgia') return '"Georgia", "Times New Roman", "Tinos", serif'
  return `"${clean}", "Times New Roman", "Tinos", "Lora", serif`
}

function ptSize(raw: unknown): string | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const dim = raw as { magnitude?: unknown; unit?: unknown }
  if (typeof dim.magnitude !== 'number') return undefined
  if (!dim.unit || dim.unit === 'PT') return `${dim.magnitude}pt`
  return undefined
}

/**
 * Computes inline CSS properties for a Google Docs TextRun merged with paragraph default display styles.
 */
export function runTextStyle(style: Record<string, unknown>, highlight: boolean): CSSProperties {
  const font = style.weightedFontFamily as { fontFamily?: string; weight?: number } | undefined
  const decoration = [style.underline ? 'underline' : '', style.strikethrough ? 'line-through' : '']
    .filter(Boolean)
    .join(' ')
  const hasLink = !!(style.link && typeof style.link === 'object' && 'url' in style.link)
  const fg = rgbCss(style.foregroundColor as Parameters<typeof rgbCss>[0])
  const bg = !highlight ? rgbCss(style.backgroundColor as Parameters<typeof rgbCss>[0]) : undefined
  return {
    fontFamily: docFontFamily(font?.fontFamily),
    fontSize: ptSize(style.fontSize),
    fontWeight: style.bold ? 700 : typeof font?.weight === 'number' ? font.weight : undefined,
    fontStyle: style.italic ? 'italic' : undefined,
    textDecoration: decoration || (hasLink ? 'underline' : undefined),
    fontVariantCaps: style.smallCaps ? 'small-caps' : undefined,
    verticalAlign: style.baselineOffset === 'SUPERSCRIPT'
      ? 'super'
      : style.baselineOffset === 'SUBSCRIPT'
        ? 'sub'
        : undefined,
    color: fg ?? (hasLink ? '#1155cc' : undefined),
    backgroundColor: bg,
  }
}

function formatCounter(value: number, glyphType?: string): string {
  if (glyphType === 'ZERO_DECIMAL') return String(value).padStart(2, '0')
  if (glyphType === 'ALPHA' || glyphType === 'UPPER_ALPHA') {
    let n = value
    let out = ''
    while (n > 0) {
      n--
      out = String.fromCharCode((glyphType === 'UPPER_ALPHA' ? 65 : 97) + (n % 26)) + out
      n = Math.floor(n / 26)
    }
    return out || 'a'
  }
  if (glyphType === 'ROMAN' || glyphType === 'UPPER_ROMAN') {
    const table: Array<[number, string]> = [
      [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'],
      [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i'],
    ]
    let rem = value
    let out = ''
    for (const [num, sym] of table) {
      while (rem >= num) { out += sym; rem -= num }
    }
    return glyphType === 'UPPER_ROMAN' ? out.toUpperCase() : out
  }
  return String(value)
}

/**
 * Computes visual list markers (`•`, `1.`, `a)`, etc.) for list blocks in document order.
 */
export function computeListMarkers(blocks: Block[]): Map<string, string> {
  const markers = new Map<string, string>()
  const counts = new Map<string, Map<number, number>>()
  const levelTypes = new Map<string, Map<number, string | undefined>>()

  for (const block of blocks) {
    if (!block.bullet) continue
    const listKey = block.bullet.listId ?? '__default__'
    const level = block.bullet.nestingLevel
    if (!block.bullet.ordered) {
      const fallback = ['•', '◦', '▪'][level % 3]
      markers.set(block.id, block.bullet.glyphSymbol || fallback)
      continue
    }
    const perList = counts.get(listKey) ?? new Map<number, number>()
    const types = levelTypes.get(listKey) ?? new Map<number, string | undefined>()
    counts.set(listKey, perList)
    levelTypes.set(listKey, types)
    for (const existingLevel of [...perList.keys()]) {
      if (existingLevel > level) perList.delete(existingLevel)
    }
    const next = (perList.get(level) ?? ((block.bullet.startNumber ?? 1) - 1)) + 1
    perList.set(level, next)
    types.set(level, block.bullet.glyphType)
    const format = block.bullet.glyphFormat
    if (format && /%\d/.test(format)) {
      markers.set(block.id, format.replace(/%(\d+)/g, (_, idx: string) => {
        const lvl = Number(idx)
        return formatCounter(perList.get(lvl) ?? 1, types.get(lvl))
      }).trimEnd())
    } else {
      markers.set(block.id, formatCounter(next, block.bullet.glyphType) + '.')
    }
  }
  return markers
}

const alignMap: Record<string, CSSProperties['textAlign']> = {
  START: 'left',
  CENTER: 'center',
  END: 'right',
  JUSTIFIED: 'justify',
}

export function paragraphFont(block: Block): CSSProperties {
  const baseFont = (block.defaultTextStyle?.weightedFontFamily as { fontFamily?: string } | undefined)?.fontFamily
    ?? (block.runs[0]?.style.weightedFontFamily as { fontFamily?: string } | undefined)?.fontFamily
  const baseSize = block.defaultTextStyle?.fontSize ?? block.runs[0]?.style.fontSize
  return { fontFamily: docFontFamily(baseFont), fontSize: ptSize(baseSize) }
}

export function paragraphCss(block: Block): CSSProperties {
  const ps = block.paragraphStyle
  const indentStart = ps?.indentStart ?? (block.bullet ? 36 : 0)
  const indentFirst = ps?.indentFirstLine ?? (block.bullet ? indentStart - 18 : indentStart)
  const spaceAbove = `${ps?.spaceAbove ?? 0}pt`

  return {
    textAlign: ps?.alignment ? alignMap[ps.alignment] : undefined,
    // A line-height value expressed in lh uses the parent's normal line height.
    lineHeight: ps?.lineSpacing ? `calc(${ps.lineSpacing / 100} * 1lh)` : undefined,
    paddingTop: spaceAbove,
    paddingBottom: ps?.spaceBelow ? `${ps.spaceBelow}pt` : undefined,
    paddingInlineStart: indentStart ? `${indentStart}pt` : undefined,
    paddingInlineEnd: ps?.indentEnd ? `${ps.indentEnd}pt` : undefined,
    textIndent: block.bullet ? undefined : `${indentFirst - indentStart}pt`,
    ...(block.bullet && {
      '--doc-marker-top': spaceAbove,
      '--doc-marker-text-start': `${indentStart}pt`,
      '--doc-marker-space': `${Math.max(0, indentStart - Math.max(0, indentFirst) - 4)}pt`,
      '--doc-marker-align': block.bullet.alignment?.toLowerCase() ?? 'start',
    }),
  } as CSSProperties
}

export function borderCss(spec: BorderSpec | undefined, hasAnyBorderSpec: boolean): string | undefined {
  if (spec) {
    if (spec.width <= 0) return '0'
    const style = spec.dashStyle === 'DASH' ? 'dashed' : spec.dashStyle === 'DOT' ? 'dotted' : 'solid'
    return `${spec.width}pt ${style} ${spec.color ?? '#000000'}`
  }
  return hasAnyBorderSpec ? undefined : '1px solid #d5d4e0'
}

export type TableCellGroup = {
  row: number
  column: number
  blocks: Block[]
  cellStyle?: NonNullable<Block['table']>['cellStyle']
}

export type DocRenderItem =
  | { kind: 'block'; block: Block }
  | { kind: 'table'; id: string; rows: number; cols: number; columnWidths?: number[]; cells: Map<string, TableCellGroup> }

/**
 * Groups consecutive blocks belonging to the same Google Docs table into structured table items.
 */
export function groupDocItems(blocks: Block[]): DocRenderItem[] {
  const items: DocRenderItem[] = []
  for (const block of blocks) {
    if (!block.table) {
      items.push({ kind: 'block', block })
      continue
    }
    const last = items.at(-1)
    let group: Extract<DocRenderItem, { kind: 'table' }>
    if (last?.kind === 'table' && last.id === block.table.id) {
      group = last
    } else {
      group = {
        kind: 'table',
        id: block.table.id,
        rows: block.table.rows,
        cols: block.table.cells,
        columnWidths: block.table.columnWidths,
        cells: new Map(),
      }
      items.push(group)
    }
    const key = `${block.table.row}:${block.table.column}`
    const existing = group.cells.get(key)
    if (existing) {
      existing.blocks.push(block)
    } else {
      group.cells.set(key, {
        row: block.table.row,
        column: block.table.column,
        blocks: [block],
        cellStyle: block.table.cellStyle,
      })
    }
  }
  return items
}

export function paperStyleVars(page?: DocumentPageLayout): CSSProperties {
  if (!page) return {}
  return {
    ...(page.widthPt ? { '--doc-page-width': `${page.widthPt}pt` } : {}),
    ...(page.heightPt ? { '--doc-page-height': `${page.heightPt}pt` } : {}),
    ...(page.marginTopPt !== undefined ? { '--doc-pad-top': `${page.marginTopPt}pt` } : {}),
    ...(page.marginRightPt !== undefined ? { '--doc-pad-right': `${page.marginRightPt}pt` } : {}),
    ...(page.marginBottomPt !== undefined ? { '--doc-pad-bottom': `${page.marginBottomPt}pt` } : {}),
    ...(page.marginLeftPt !== undefined ? { '--doc-pad-left': `${page.marginLeftPt}pt` } : {}),
    ...(page.backgroundColor ? { backgroundColor: page.backgroundColor } : {}),
  } as CSSProperties
}
