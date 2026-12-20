export interface Range {
  tabId: string
  startIndex: number
  endIndex: number
  segmentId?: string
}

type Indexed = { startIndex?: number; endIndex?: number }
type Dimension = { magnitude?: number; unit?: string }
type RgbColor = { red?: number; green?: number; blue?: number }
type ColorWrap = { color?: { rgbColor?: RgbColor } }
type TableBorder = { color?: ColorWrap; width?: Dimension; dashStyle?: string }
type HeaderFooterStyle = {
  defaultHeaderId?: string
  defaultFooterId?: string
  useFirstPageHeaderFooter?: boolean
}
type DocumentStyle = HeaderFooterStyle & {
  pageSize?: { width?: Dimension; height?: Dimension }
  marginTop?: Dimension
  marginBottom?: Dimension
  marginLeft?: Dimension
  marginHeader?: Dimension
  marginFooter?: Dimension
  useEvenPageHeaderFooter?: boolean
  marginRight?: Dimension
  background?: { color?: ColorWrap['color'] | ColorWrap }
  flipPageOrientation?: boolean
  documentFormat?: { documentMode?: string }
}
type RawParagraphStyle = {
  namedStyleType?: string
  alignment?: 'START' | 'CENTER' | 'END' | 'JUSTIFIED'
  lineSpacing?: number
  spaceAbove?: Dimension
  spaceBelow?: Dimension
  indentFirstLine?: Dimension
  indentStart?: Dimension
  indentEnd?: Dimension
  pageBreakBefore?: boolean
  keepWithNext?: boolean
}
type RawCellStyle = {
  rowSpan?: number
  columnSpan?: number
  backgroundColor?: ColorWrap
  contentAlignment?: string
  paddingTop?: Dimension
  paddingBottom?: Dimension
  paddingLeft?: Dimension
  paddingRight?: Dimension
  borderTop?: TableBorder
  borderBottom?: TableBorder
  borderLeft?: TableBorder
  borderRight?: TableBorder
}
type Style = Record<string, unknown>
type Element = Indexed & {
  pageBreak?: object
  textRun?: {
    content: string; textStyle?: Style; suggestedTextStyleChanges?: Record<string, unknown>
    suggestedInsertionIds?: string[]; suggestedDeletionIds?: string[]
  }
  suggestedInsertionIds?: string[]
  suggestedDeletionIds?: string[]
}

export type Structure = Indexed & {
  sectionBreak?: { sectionStyle?: HeaderFooterStyle & Pick<DocumentStyle, 'marginTop' | 'marginBottom' | 'marginLeft' | 'marginRight' | 'marginHeader' | 'marginFooter'> & {
    columnProperties?: { width?: Dimension }[]
    sectionType?: string
  } }
  paragraph?: {
    elements: Element[]
    bullet?: { listId?: string; nestingLevel?: number }
    paragraphStyle?: RawParagraphStyle
    positionedObjectIds?: string[]
    suggestedParagraphStyleChanges?: Record<string, unknown>
  }
  table?: {
    tableStyle?: { tableColumnProperties?: Array<{ width?: Dimension; widthType?: string }> }
    tableRows: { tableCells: { content: Structure[]; tableCellStyle?: RawCellStyle }[] }[]
  }
}

type Anchor = { namedRangeId: string; ranges: Range[] }
type DocumentTab = {
  body: { content: Structure[] }
  namedRanges?: Record<string, { namedRanges: Anchor[] }>
  headers?: Record<string, { content: Structure[] }>
  footers?: Record<string, { content: Structure[] }>
  documentStyle?: DocumentStyle
  namedStyles?: {
    styles?: Array<{
      namedStyleType?: string
      textStyle?: Style
      paragraphStyle?: RawParagraphStyle
    }>
  }
  lists?: Record<string, {
    listProperties?: {
      nestingLevels?: Array<{
        glyphType?: string
        glyphFormat?: string
        glyphSymbol?: string
        bulletAlignment?: 'START' | 'CENTER' | 'END'
        indentFirstLine?: Dimension
        indentStart?: Dimension
        startNumber?: number
      }>
    }
  }>
}
export type Tab = {
  tabProperties: { tabId: string; title: string }
  documentTab: DocumentTab
  childTabs?: Tab[]
}
export type Snapshot = { documentId: string; title: string; revisionId?: string; tabs: Tab[] }
export type Request = Record<string, unknown>
export type Run = { start: number; end: number; text: string; style: Style }
export type ParagraphStyle = {
  namedStyleType?: string
  alignment?: 'START' | 'CENTER' | 'END' | 'JUSTIFIED'
  lineSpacing?: number
  spaceAbove?: number
  spaceBelow?: number
  indentFirstLine?: number
  indentStart?: number
  indentEnd?: number
  pageBreakBefore?: boolean
  keepWithNext?: boolean
}
export type ListBullet = {
  listId?: string
  nestingLevel: number
  ordered: boolean
  glyphType?: string
  glyphFormat?: string
  glyphSymbol?: string
  alignment?: 'START' | 'CENTER' | 'END'
  startNumber?: number
  indentFirstLine?: number
  indentStart?: number
}
export type BorderSpec = { width: number; color?: string; dashStyle?: string }
export type TableCellDisplay = {
  rowSpan?: number
  columnSpan?: number
  backgroundColor?: string
  contentAlignment?: string
  paddingTop?: number
  paddingBottom?: number
  paddingLeft?: number
  paddingRight?: number
  borderTop?: BorderSpec
  borderBottom?: BorderSpec
  borderLeft?: BorderSpec
  borderRight?: BorderSpec
}
export type Block = {
  id: string; tabId: string; start: number; end: number; runs: Run[]
  kind: 'paragraph' | 'list' | 'cell'
  selectable: boolean
  table?: {
    row: number; column: number; cells: number; rows: number; id: string
    columnWidths?: number[]; cellStyle?: TableCellDisplay
  }
  paragraphStyle?: ParagraphStyle
  defaultTextStyle?: Style
  bullet?: ListBullet
}
export type DocumentPageLayout = {
  widthPt?: number
  heightPt?: number
  pageless?: boolean
  marginTopPt?: number
  marginRightPt?: number
  marginBottomPt?: number
  marginLeftPt?: number
  backgroundColor?: string
}
export type DocumentPageText = { blocks: Block[]; offsetPt: number }
type Context = { before: string; after: string }
export type Occurrence = { id: string; field: string; fieldId?: string; tabPath: string; text: string; context: Context; needsMark?: boolean }
export type Selection = { field: string; fieldId?: string; range: Range }
export type PreviewRow = { name: string; field: string; before: string; after: string; mixedStyle: boolean }

export class InputError extends Error {
  messageEn?: string
  fieldId?: string
  constructor(message: string, messageEn?: string) {
    super(message)
    this.messageEn = messageEn
  }
}

export function allTabs(tabs: Tab[], parent = ''): { tab: Tab; path: string }[] {
  return tabs.flatMap((tab, index) => {
    const path = parent + '/' + index
    return [{ tab, path }, ...allTabs(tab.childTabs ?? [], path)]
  })
}

const styleFields = [
  'bold', 'italic', 'underline', 'strikethrough', 'smallCaps', 'backgroundColor',
  'foregroundColor', 'fontSize', 'weightedFontFamily', 'baselineOffset', 'link',
]

export const maxOccurrences = 80

export function supportsRangeStyle(runs: Run[]) {
  return runs.every(run => Object.keys(run.style).every(field => styleFields.includes(field)) &&
    (!run.style.link || Object.keys(run.style.link).every(key => key === 'url')))
}

function ptOf(dim?: Dimension): number | undefined {
  if (!dim || typeof dim.magnitude !== 'number') return undefined
  if (!dim.unit || dim.unit === 'PT') return dim.magnitude
  return undefined
}

export function rgbCss(wrap?: ColorWrap): string | undefined {
  const rgb = wrap?.color?.rgbColor
  if (!rgb) return undefined
  const channel = (value?: number) => Math.max(0, Math.min(255, Math.round((value ?? 0) * 255)))
  return `rgb(${channel(rgb.red)}, ${channel(rgb.green)}, ${channel(rgb.blue)})`
}

function borderSpec(border?: TableBorder): BorderSpec | undefined {
  if (!border) return undefined
  const width = ptOf(border.width)
  if (width === undefined) return undefined
  return { width, color: rgbCss(border.color), dashStyle: border.dashStyle }
}

function cellDisplayOf(style?: RawCellStyle): TableCellDisplay | undefined {
  if (!style) return undefined
  const out: TableCellDisplay = {
    ...(Number(style.rowSpan ?? 1) > 1 ? { rowSpan: Number(style.rowSpan) } : {}),
    ...(Number(style.columnSpan ?? 1) > 1 ? { columnSpan: Number(style.columnSpan) } : {}),
    ...(rgbCss(style.backgroundColor) ? { backgroundColor: rgbCss(style.backgroundColor) } : {}),
    ...(style.contentAlignment ? { contentAlignment: style.contentAlignment } : {}),
    ...(ptOf(style.paddingTop) !== undefined ? { paddingTop: ptOf(style.paddingTop) } : {}),
    ...(ptOf(style.paddingBottom) !== undefined ? { paddingBottom: ptOf(style.paddingBottom) } : {}),
    ...(ptOf(style.paddingLeft) !== undefined ? { paddingLeft: ptOf(style.paddingLeft) } : {}),
    ...(ptOf(style.paddingRight) !== undefined ? { paddingRight: ptOf(style.paddingRight) } : {}),
    ...(borderSpec(style.borderTop) ? { borderTop: borderSpec(style.borderTop) } : {}),
    ...(borderSpec(style.borderBottom) ? { borderBottom: borderSpec(style.borderBottom) } : {}),
    ...(borderSpec(style.borderLeft) ? { borderLeft: borderSpec(style.borderLeft) } : {}),
    ...(borderSpec(style.borderRight) ? { borderRight: borderSpec(style.borderRight) } : {}),
  }
  return Object.keys(out).length ? out : undefined
}

export function documentLayoutFor(tab: Tab): DocumentPageLayout | undefined {
  const ds = tab.documentTab.documentStyle
  if (!ds) return undefined
  const width = ptOf(ds.flipPageOrientation ? ds.pageSize?.height : ds.pageSize?.width)
  const height = ptOf(ds.flipPageOrientation ? ds.pageSize?.width : ds.pageSize?.height)
  const background = ds.background?.color
  const backgroundColor = background && 'color' in background
    ? rgbCss(background) : rgbCss(ds.background as ColorWrap | undefined)
  if (ds.documentFormat?.documentMode === 'PAGELESS') return { pageless: true, backgroundColor }
  const layout: DocumentPageLayout = {
    ...(width !== undefined ? { widthPt: width } : {}),
    ...(height !== undefined ? { heightPt: height } : {}),
    ...(ptOf(ds.marginTop) !== undefined ? { marginTopPt: ptOf(ds.marginTop) } : {}),
    ...(ptOf(ds.marginRight) !== undefined ? { marginRightPt: ptOf(ds.marginRight) } : {}),
    ...(ptOf(ds.marginBottom) !== undefined ? { marginBottomPt: ptOf(ds.marginBottom) } : {}),
    ...(ptOf(ds.marginLeft) !== undefined ? { marginLeftPt: ptOf(ds.marginLeft) } : {}),
    ...(backgroundColor ? { backgroundColor } : {}),
  }
  return Object.keys(layout).length ? layout : undefined
}

export function pageBreaksFor(tab: Tab): number[] {
  return tab.documentTab.body.content.flatMap((item, index) => {
    if (index && item.sectionBreak?.sectionStyle?.sectionType === 'NEXT_PAGE' && item.endIndex !== undefined) return [item.endIndex]
    // Docs inserts a newline immediately after a page-break element.
    return (item.paragraph?.elements ?? []).flatMap(element =>
      element.pageBreak && element.endIndex !== undefined ? [element.endIndex] : [])
  })
}

export function pageTextFor(tab: Tab): { header?: DocumentPageText; footer?: DocumentPageText } {
  const { documentTab } = tab
  const style = documentTab.documentStyle
  if (!style || style.documentFormat?.documentMode === 'PAGELESS') return {}
  const sections = documentTab.body.content.filter(item => item.sectionBreak)
  if (sections.length > 1) return {}
  const section = sections[0]?.sectionBreak?.sectionStyle
  if (style.useEvenPageHeaderFooter || style.useFirstPageHeaderFooter || section?.useFirstPageHeaderFooter) return {}

  function textFor(content: Structure[] | undefined, margin: Dimension | undefined) {
    // Google may omit the first run's zero start index in these read-only segments.
    if (!content?.length || content.some(item => !item.paragraph || item.paragraph.bullet ||
        item.paragraph.positionedObjectIds?.length || item.paragraph.elements.some(element => !element.textRun))) return undefined
    const paragraphs = content.map(item => ({
      ...item,
      paragraph: {
        ...item.paragraph!,
        elements: item.paragraph!.elements.map(element => ({ ...element, startIndex: element.startIndex ?? 0 })),
      },
    }))
    const blocks = blocksFor({ ...tab, documentTab: { ...documentTab, body: { content: paragraphs } } })
    if (!blocks.some(block => block.runs.some(run => run.text.trim()))) return undefined
    return { blocks: blocks.map(block => ({ ...block, selectable: false })), offsetPt: ptOf(margin) ?? 36 }
  }

  const headerId = section?.defaultHeaderId ?? style.defaultHeaderId
  const footerId = section?.defaultFooterId ?? style.defaultFooterId
  return {
    header: headerId ? textFor(documentTab.headers?.[headerId]?.content, section?.marginHeader ?? style.marginHeader) : undefined,
    footer: footerId ? textFor(documentTab.footers?.[footerId]?.content, section?.marginFooter ?? style.marginFooter) : undefined,
  }
}

function paragraphStyleFromRaw(raw?: RawParagraphStyle): ParagraphStyle {
  if (!raw) return {}
  return {
    ...(raw.namedStyleType ? { namedStyleType: raw.namedStyleType } : {}),
    ...(raw.alignment ? { alignment: raw.alignment } : {}),
    ...(typeof raw.lineSpacing === 'number' ? { lineSpacing: raw.lineSpacing } : {}),
    ...(raw.pageBreakBefore !== undefined ? { pageBreakBefore: raw.pageBreakBefore } : {}),
    ...(raw.keepWithNext !== undefined ? { keepWithNext: raw.keepWithNext } : {}),
    ...(ptOf(raw.spaceAbove) !== undefined ? { spaceAbove: ptOf(raw.spaceAbove) } : {}),
    ...(ptOf(raw.spaceBelow) !== undefined ? { spaceBelow: ptOf(raw.spaceBelow) } : {}),
    ...(ptOf(raw.indentFirstLine) !== undefined ? { indentFirstLine: ptOf(raw.indentFirstLine) } : {}),
    ...(ptOf(raw.indentStart) !== undefined ? { indentStart: ptOf(raw.indentStart) } : {}),
    ...(ptOf(raw.indentEnd) !== undefined ? { indentEnd: ptOf(raw.indentEnd) } : {}),
  }
}

const orderedGlyphTypes = new Set([
  'DECIMAL', 'ZERO_DECIMAL', 'UPPER_ALPHA', 'ALPHA', 'UPPER_ROMAN', 'ROMAN',
])

export function blocksFor(tab: Tab): Block[] {
  const tabId = tab.tabProperties.tabId
  const blocks: Block[] = []
  const namedStyles = new Map(
    (tab.documentTab.namedStyles?.styles ?? [])
      .filter(entry => !!entry.namedStyleType)
      .map(entry => [entry.namedStyleType!, entry]),
  )
  const normalNamed = namedStyles.get('NORMAL_TEXT')
  const normalPara = paragraphStyleFromRaw(normalNamed?.paragraphStyle)
  const normalText = normalNamed?.textStyle ?? {}

  function resolveStyles(raw?: RawParagraphStyle, bullet?: ListBullet) {
    const type = raw?.namedStyleType || 'NORMAL_TEXT'
    const specific = type !== 'NORMAL_TEXT' ? namedStyles.get(type) : undefined
    const mergedPara: ParagraphStyle = {
      ...normalPara,
      ...paragraphStyleFromRaw(specific?.paragraphStyle),
      ...(bullet?.indentStart !== undefined ? { indentStart: bullet.indentStart } : {}),
      ...(bullet?.indentFirstLine !== undefined ? { indentFirstLine: bullet.indentFirstLine } : {}),
      ...paragraphStyleFromRaw(raw),
    }
    const mergedText: Style = {
      ...normalText,
      ...(specific?.textStyle ?? {}),
    }
    return {
      paragraphStyle: Object.keys(mergedPara).length ? mergedPara : undefined,
      defaultTextStyle: Object.keys(mergedText).length ? mergedText : undefined,
    }
  }

  function resolveBullet(bullet?: { listId?: string; nestingLevel?: number }): ListBullet | undefined {
    if (!bullet) return undefined
    const nestingLevel = bullet.nestingLevel ?? 0
    const level = bullet.listId
      ? tab.documentTab.lists?.[bullet.listId]?.listProperties?.nestingLevels?.[nestingLevel]
      : undefined
    const glyphType = level?.glyphType
    const ordered = !!glyphType && orderedGlyphTypes.has(glyphType)
    return {
      ...(bullet.listId ? { listId: bullet.listId } : {}),
      nestingLevel,
      ordered,
      ...(glyphType ? { glyphType } : {}),
      ...(level?.glyphFormat ? { glyphFormat: level.glyphFormat } : {}),
      ...(level?.glyphSymbol ? { glyphSymbol: level.glyphSymbol } : {}),
      ...(level?.bulletAlignment ? { alignment: level.bulletAlignment } : {}),
      ...(typeof level?.startNumber === 'number' ? { startNumber: level.startNumber } : {}),
      ...(ptOf(level?.indentFirstLine) !== undefined ? { indentFirstLine: ptOf(level?.indentFirstLine) } : {}),
      ...(ptOf(level?.indentStart) !== undefined ? { indentStart: ptOf(level?.indentStart) } : {}),
    }
  }

  function visit(content: Structure[], inCell = false, safeCell = true, table?: Block['table']) {
    for (const item of content) {
      if (item.paragraph) {
        const runs = item.paragraph.elements.flatMap(element => {
          if (!element.textRun || element.startIndex == null || element.endIndex == null) return []
          return [{
            start: element.startIndex, end: element.endIndex,
            text: element.textRun.content, style: element.textRun.textStyle ?? {},
          }]
        })
        if (!runs.length) continue
        const start = item.startIndex ?? runs[0].start
        const end = item.endIndex ?? runs.at(-1)!.end
        const selectable = safeCell && !item.paragraph.positionedObjectIds?.length &&
          !Object.keys(item.paragraph.suggestedParagraphStyleChanges ?? {}).length &&
          runs.length === item.paragraph.elements.length &&
          item.paragraph.elements.every((element, index) =>
            !element.suggestedInsertionIds?.length && !element.suggestedDeletionIds?.length &&
            !element.textRun?.suggestedInsertionIds?.length && !element.textRun?.suggestedDeletionIds?.length &&
            !Object.keys(element.textRun?.suggestedTextStyleChanges ?? {}).length &&
            runs[index].text.length === runs[index].end - runs[index].start)
        const bullet = resolveBullet(item.paragraph.bullet)
        const { paragraphStyle, defaultTextStyle } = resolveStyles(item.paragraph.paragraphStyle, bullet)
        blocks.push({
          id: tabId + ':' + start, tabId, start, end, runs,
          kind: inCell ? 'cell' : bullet ? 'list' : 'paragraph', selectable, table,
          ...(paragraphStyle ? { paragraphStyle } : {}),
          ...(defaultTextStyle ? { defaultTextStyle } : {}),
          ...(bullet ? { bullet } : {}),
        })
      }
      if (item.table) {
        const tableId = tabId + ':' + (item.startIndex ?? 'block-' + blocks.length)
        const columnWidths = item.table.tableStyle?.tableColumnProperties
          ?.map(col => ptOf(col.width) ?? 0)
        for (const [rowIndex, row] of item.table.tableRows.entries()) {
          for (const [column, cell] of row.tableCells.entries()) {
            const style = cell.tableCellStyle
            const merged = Number(style?.rowSpan ?? 1) > 1 || Number(style?.columnSpan ?? 1) > 1
            const cellStyle = cellDisplayOf(style)
            visit(cell.content, true, !inCell && !merged && cell.content.every(entry => !!entry.paragraph), {
              id: tableId, row: rowIndex, column,
              cells: row.tableCells.length, rows: item.table.tableRows.length,
              ...(columnWidths?.some(w => w > 0) ? { columnWidths } : {}),
              ...(cellStyle ? { cellStyle } : {}),
            })
          }
        }
      }
    }
  }
  visit(tab.documentTab.body.content)
  return blocks
}

const graphemes = new Intl.Segmenter('vi', { granularity: 'grapheme' })

export function inspectRange(doc: Snapshot, input: Range) {
  const located = allTabs(doc.tabs).find(({ tab }) => tab.tabProperties.tabId === input.tabId)
  if (!located || input.segmentId || !Number.isInteger(input.startIndex) || !Number.isInteger(input.endIndex)) {
    throw new InputError('Vùng chọn ngoài phạm vi đánh dấu.', "This selection is outside the supported marking area.")
  }
  const block = blocksFor(located.tab).find(candidate =>
    candidate.start <= input.startIndex && candidate.end >= input.endIndex &&
    input.startIndex < candidate.end)
  if (!block?.selectable) throw new InputError('Hãy chọn chữ trong cùng đoạn, mục danh sách hoặc ô đơn giản.', "Select text within one paragraph, list item or simple cell.")
  const raw = block.runs.map(run => run.text).join('')
  const textEnd = block.end - (raw.endsWith('\n') ? 1 : 0)
  const range = { ...input, endIndex: Math.min(input.endIndex, textEnd) }
  const start = range.startIndex - block.start
  const end = range.endIndex - block.start
  const boundaries = new Set([raw.length, ...Array.from(graphemes.segment(raw), part => part.index)])
  if (start >= end || !boundaries.has(start) || !boundaries.has(end)) {
    throw new InputError('Vùng chọn rỗng hoặc cắt giữa một ký tự.', "The selection is empty or splits a character.")
  }
  const runs = block.runs.filter(run => run.start < range.endIndex && run.end > range.startIndex)
  const style = runs[0].style
  if (!supportsRangeStyle(runs)) {
    throw new InputError('Vùng chọn có kiểu chữ hoặc liên kết chưa được hỗ trợ.', "The selection includes an unsupported style or link.")
  }
  return {
    range, text: raw.slice(start, end), style, block, tabPath: located.path,
    context: contextAt(raw, start, end),
    mixedStyle: runs.some(run => ordered(run.style) !== ordered(style)),
  }
}

function contextAt(text: string, start: number, end: number): Context {
  return { before: text.slice(Math.max(0, start - 24), start), after: text.slice(end, end + 24) }
}

export function createConfiguration(doc: Snapshot, inputs: Selection[], newId: () => string) {
  if (!inputs.length || inputs.length > maxOccurrences) throw new InputError('Hãy chọn từ 1 đến 80 vị trí.', "Choose between 1 and 80 occurrences.")
  const recognized = inputs.map(({ field, fieldId, range }) => {
    if (typeof field !== 'string' || !field.trim() || field.length > 80) {
      throw new InputError('Tên trường phải có từ 1 đến 80 ký tự.', "Use 1 to 80 characters for each field name.")
    }
    return { field: field.trim(), fieldId, ...inspectRange(doc, range) }
  }).sort((a, b) => a.range.startIndex - b.range.startIndex)
  if (new Set(recognized.map(item => item.range.tabId)).size !== 1 ||
      recognized.some((item, index) => index > 0 &&
        item.range.startIndex < recognized[index - 1].range.endIndex)) {
    throw new InputError('Các vị trí phải thuộc cùng tab và không được chồng lấn.', "Occurrences must be in one tab without overlaps.")
  }
  const occurrences = recognized.map(({ field, fieldId, tabPath, text, context }) => ({
    id: newId(), field, ...(fieldId ? { fieldId } : {}), tabPath, text, context,
  }))
  const requests = recognized.map(({ range }, index) => createAnchor(occurrences[index].id, range))
  return { occurrences, requests }
}

function createAnchor(id: string, range: Range): Request {
  return { createNamedRange: { name: 'lenep_' + id, range } }
}

export function resolve(doc: Snapshot, occurrence: Occurrence) {
  if (occurrence.needsMark) throw new InputError('Cần đánh dấu lại trường “' + occurrence.field + '” đã xuất trống.',
    'Mark “' + occurrence.field + '” again because it was exported blank.')
  const name = 'lenep_' + occurrence.id
  const matches = allTabs(doc.tabs).flatMap(({ tab, path }) =>
    (tab.documentTab.namedRanges?.[name]?.namedRanges ?? []).map(anchor => ({ tab, path, anchor })))
  const match = matches[0]
  if (matches.length !== 1 || match.path !== occurrence.tabPath || match.anchor.ranges.length !== 1) {
    throw new InputError('Cần đánh dấu lại trường “' + occurrence.field + '” vì neo bị thiếu hoặc mơ hồ.',
      'Mark “' + occurrence.field + '” again because its range is missing or ambiguous.')
  }
  const tabId = match.tab.tabProperties.tabId
  const found = match.anchor.ranges[0]
  if (found.tabId && found.tabId !== tabId) throw new InputError('Neo nằm ở tab khác.', "The named range is in a different tab.")
  const inspected = inspectRange(doc, { ...found, tabId })
  if (inspected.range.endIndex !== found.endIndex || inspected.text !== occurrence.text ||
      ordered(inspected.context) !== ordered(occurrence.context)) {
    throw new InputError('Nội dung, biên hoặc ngữ cảnh của neo trường “' + occurrence.field + '” đã đổi.',
      'Text, boundaries or nearby context changed for “' + occurrence.field + '”.')
  }
  return { ...inspected, namedRangeId: match.anchor.namedRangeId }
}

export function replacementPlan(doc: Snapshot, occurrences: Occurrence[], values: Map<string, string>) {
  const entries = occurrences.map(occurrence => {
    const found = resolve(doc, occurrence)
    const after = values.get(occurrence.fieldId ?? occurrence.field) ?? occurrence.text
    if (after.length > 2000 || /[\p{Cc}\p{Cs}\uE000-\uF8FF\u2028\u2029]/u.test(after)) {
      throw new InputError('Giá trị phải trên một dòng và có tối đa 2.000 ký tự.', "Use a single line with at most 2,000 characters.")
    }
    return { occurrence, ...found, after }
  }).sort((a, b) => a.range.startIndex - b.range.startIndex)
  if (entries.some((entry, index) => index > 0 &&
      entry.range.startIndex < entries[index - 1].range.endIndex)) {
    throw new InputError('Các neo hiện đang chồng lấn.', "Named ranges currently overlap.")
  }
  const changes = entries.filter(entry => entry.after !== entry.text)
  const requests: Request[] = changes.map(({ range, namedRangeId }) => ({
    deleteNamedRange: { namedRangeId, tabsCriteria: { tabIds: [range.tabId] } },
  }))
  for (const { range, after, style, block } of changes.toReversed()) {
    const { startIndex, tabId } = range
    const endIndex = startIndex + after.length
    requests.push({ deleteContentRange: { range } })
    if (!after) continue
    requests.push({
      insertText: { location: { tabId, index: startIndex }, text: after },
    }, {
      updateTextStyle: {
        range: { tabId, startIndex, endIndex },
        textStyle: style, fields: styleFields.join(','),
      },
    })
    const ending = block.runs.at(-1)!
    // Docs extends a text style ending at the paragraph boundary to its newline.
    if (range.endIndex === block.end - 1 && ending.text.endsWith('\n') && ordered(style) !== ordered(ending.style)) {
      requests.push({ updateTextStyle: {
        range: { tabId, startIndex: endIndex, endIndex: endIndex + 1 },
        textStyle: ending.style, fields: styleFields.join(','),
      } })
    }
  }
  const expected = new Map<string, Range>()
  const next: Occurrence[] = []
  let documentDelta = 0
  for (const block of new Set(entries.map(entry => entry.block.id))) {
    const local = entries.filter(entry => entry.block.id === block)
    const { start, runs } = local[0].block
    let paragraph = runs.map(run => run.text).join('')
    for (const entry of local.toReversed()) {
      paragraph = paragraph.slice(0, entry.range.startIndex - start) + entry.after +
        paragraph.slice(entry.range.endIndex - start)
    }
    const boundaries = new Set([paragraph.length, ...Array.from(graphemes.segment(paragraph), part => part.index)])
    let blockDelta = 0
    for (const { range, occurrence, text, after } of local) {
      const from = range.startIndex - start + blockDelta
      const to = from + after.length
      if (!boundaries.has(from) || !boundaries.has(to)) {
        throw new InputError('Giá trị mới làm mất ranh giới ký tự của trường “' + occurrence.field + '”.',
          'The new value would split a character at the boundary of “' + occurrence.field + '”.')
      }
      const startIndex = range.startIndex + documentDelta + blockDelta
      const updated = { ...range, startIndex, endIndex: startIndex + after.length }
      expected.set(occurrence.id, updated)
      if (text !== after && after) requests.push(createAnchor(occurrence.id, updated))
      next.push({ ...occurrence, text: after, context: contextAt(paragraph, from, to), ...(!after ? { needsMark: true } : {}) })
      blockDelta += after.length - text.length
    }
    documentDelta += blockDelta
  }
  const rows = entries.map(({ occurrence, text, after, mixedStyle }) => ({
    name: occurrence.id, field: occurrence.field, before: text, after, mixedStyle,
  }))
  return {
    requests, rows, next, expected,
    oldRanges: entries.map(entry => entry.range),
    styles: new Map(changes.filter(entry => !!entry.after).map(entry => [entry.occurrence.id, entry.style])),
  }
}

export function ordered(value: unknown): string {
  function canonical(item: unknown): unknown {
    if (Array.isArray(item)) return item.map(canonical)
    if (!item || typeof item !== 'object') return item
    return Object.fromEntries(Object.entries(item)
      .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
      .map(([key, inner]) => [key, canonical(inner)]))
  }
  return JSON.stringify(canonical(value))
}
