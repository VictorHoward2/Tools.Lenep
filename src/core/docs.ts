export interface Range {
  tabId: string
  startIndex: number
  endIndex: number
  segmentId?: string
}

type Indexed = { startIndex?: number; endIndex?: number }
type Style = Record<string, unknown>
type Element = Indexed & {
  textRun?: { content: string; textStyle?: Style }
  suggestedInsertionIds?: string[]
  suggestedDeletionIds?: string[]
}

export type Structure = Indexed & {
  paragraph?: {
    elements: Element[]
    bullet?: unknown
    paragraphStyle?: Style
    positionedObjectIds?: string[]
  }
  table?: {
    tableRows: { tableCells: { content: Structure[]; tableCellStyle?: Style }[] }[]
  }
}

type Anchor = { namedRangeId: string; ranges: Range[] }
type DocumentTab = {
  body: { content: Structure[] }
  namedRanges?: Record<string, { namedRanges: Anchor[] }>
}
export type Tab = {
  tabProperties: { tabId: string; title: string }
  documentTab: DocumentTab
  childTabs?: Tab[]
}
export type Snapshot = { documentId: string; title: string; revisionId?: string; tabs: Tab[] }
export type Request = Record<string, unknown>
export type Run = { start: number; end: number; text: string; style: Style }
export type Block = {
  id: string; tabId: string; start: number; end: number; runs: Run[]
  kind: 'paragraph' | 'list' | 'cell'
  selectable: boolean
}
type Context = { before: string; after: string }
export type Occurrence = { id: string; field: string; tabPath: string; text: string; context: Context }
export type Selection = { field: string; range: Range }
export type PreviewRow = { name: string; field: string; before: string; after: string; mixedStyle: boolean }

export class InputError extends Error {}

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

export function blocksFor(tab: Tab): Block[] {
  const tabId = tab.tabProperties.tabId
  const blocks: Block[] = []
  function visit(content: Structure[], inCell = false, safeCell = true) {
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
          runs.length === item.paragraph.elements.length &&
          item.paragraph.elements.every((element, index) =>
            !element.suggestedInsertionIds?.length && !element.suggestedDeletionIds?.length &&
            runs[index].text.length === runs[index].end - runs[index].start)
        blocks.push({
          id: tabId + ':' + start, tabId, start, end, runs,
          kind: inCell ? 'cell' : item.paragraph.bullet ? 'list' : 'paragraph', selectable,
        })
      }
      if (item.table) {
        for (const row of item.table.tableRows) {
          for (const cell of row.tableCells) {
            const style = cell.tableCellStyle
            const merged = Number(style?.rowSpan ?? 1) > 1 || Number(style?.columnSpan ?? 1) > 1
            visit(cell.content, true, !inCell && !merged && cell.content.every(entry => !!entry.paragraph))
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
    throw new InputError('Vùng chọn ngoài phạm vi đánh dấu.')
  }
  const block = blocksFor(located.tab).find(candidate =>
    candidate.start <= input.startIndex && candidate.end >= input.endIndex &&
    input.startIndex < candidate.end)
  if (!block?.selectable) throw new InputError('Hãy chọn chữ trong cùng đoạn, mục danh sách hoặc ô đơn giản.')
  const raw = block.runs.map(run => run.text).join('')
  const textEnd = block.end - (raw.endsWith('\n') ? 1 : 0)
  const range = { ...input, endIndex: Math.min(input.endIndex, textEnd) }
  const start = range.startIndex - block.start
  const end = range.endIndex - block.start
  const boundaries = new Set([raw.length, ...Array.from(graphemes.segment(raw), part => part.index)])
  if (start >= end || !boundaries.has(start) || !boundaries.has(end)) {
    throw new InputError('Vùng chọn rỗng hoặc cắt giữa một ký tự.')
  }
  const runs = block.runs.filter(run => run.start < range.endIndex && run.end > range.startIndex)
  const style = runs[0].style
  if (runs.some(run =>
    Object.keys(run.style).some(field => !styleFields.includes(field)) ||
    (run.style.link && Object.keys(run.style.link).some(key => key !== 'url')))) {
    throw new InputError('Vùng chọn có kiểu chữ hoặc liên kết chưa được hỗ trợ.')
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
  if (!inputs.length || inputs.length > 80) throw new InputError('Hãy chọn từ 1 đến 80 vị trí.')
  const recognized = inputs.map(({ field, range }) => {
    if (typeof field !== 'string' || !field.trim() || field.length > 80) {
      throw new InputError('Tên trường phải có từ 1 đến 80 ký tự.')
    }
    return { field: field.trim(), ...inspectRange(doc, range) }
  }).sort((a, b) => a.range.startIndex - b.range.startIndex)
  if (new Set(recognized.map(item => item.range.tabId)).size !== 1 ||
      recognized.some((item, index) => index > 0 &&
        item.range.startIndex < recognized[index - 1].range.endIndex)) {
    throw new InputError('Các vị trí phải thuộc cùng tab và không được chồng lấn.')
  }
  const occurrences = recognized.map(({ field, tabPath, text, context }) => ({
    id: newId(), field, tabPath, text, context,
  }))
  const requests = recognized.map(({ range }, index) => createAnchor(occurrences[index].id, range))
  return { occurrences, requests }
}

function createAnchor(id: string, range: Range): Request {
  return { createNamedRange: { name: 'lenep_' + id, range } }
}

export function resolve(doc: Snapshot, occurrence: Occurrence) {
  const name = 'lenep_' + occurrence.id
  const matches = allTabs(doc.tabs).flatMap(({ tab, path }) =>
    (tab.documentTab.namedRanges?.[name]?.namedRanges ?? []).map(anchor => ({ tab, path, anchor })))
  const match = matches[0]
  if (matches.length !== 1 || match.path !== occurrence.tabPath || match.anchor.ranges.length !== 1) {
    throw new InputError('Cần đánh dấu lại trường “' + occurrence.field + '” vì neo bị thiếu hoặc mơ hồ.')
  }
  const tabId = match.tab.tabProperties.tabId
  const found = match.anchor.ranges[0]
  if (found.tabId && found.tabId !== tabId) throw new InputError('Neo nằm ở tab khác.')
  const inspected = inspectRange(doc, { ...found, tabId })
  if (inspected.range.endIndex !== found.endIndex || inspected.text !== occurrence.text ||
      ordered(inspected.context) !== ordered(occurrence.context)) {
    throw new InputError('Nội dung, biên hoặc ngữ cảnh của neo trường “' + occurrence.field + '” đã đổi.')
  }
  return { ...inspected, namedRangeId: match.anchor.namedRangeId }
}

export function replacementPlan(doc: Snapshot, occurrences: Occurrence[], values: Map<string, string>) {
  const entries = occurrences.map(occurrence => {
    const found = resolve(doc, occurrence)
    const after = values.get(occurrence.field) ?? occurrence.text
    if (!after || after.length > 2000 || /[\p{Cc}\p{Cs}\uE000-\uF8FF\u2028\u2029]/u.test(after)) {
      throw new InputError('Giá trị thử phải có từ 1 đến 2.000 ký tự trên một dòng.')
    }
    return { occurrence, ...found, after }
  }).sort((a, b) => a.range.startIndex - b.range.startIndex)
  if (entries.some((entry, index) => index > 0 &&
      entry.range.startIndex < entries[index - 1].range.endIndex)) {
    throw new InputError('Các neo hiện đang chồng lấn.')
  }
  const changes = entries.filter(entry => entry.after !== entry.text)
  const requests: Request[] = changes.map(({ range, namedRangeId }) => ({
    deleteNamedRange: { namedRangeId, tabsCriteria: { tabIds: [range.tabId] } },
  }))
  for (const { range, after, style, block } of changes.toReversed()) {
    const { startIndex, tabId } = range
    const endIndex = startIndex + after.length
    requests.push({ deleteContentRange: { range } }, {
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
        throw new InputError('Giá trị mới làm mất ranh giới ký tự của trường “' + occurrence.field + '”.')
      }
      const startIndex = range.startIndex + documentDelta + blockDelta
      const updated = { ...range, startIndex, endIndex: startIndex + after.length }
      expected.set(occurrence.id, updated)
      if (text !== after) requests.push(createAnchor(occurrence.id, updated))
      next.push({ ...occurrence, text: after, context: contextAt(paragraph, from, to) })
      blockDelta += after.length - text.length
    }
    documentDelta += blockDelta
  }
  const rows = entries.map(({ occurrence, text, after, mixedStyle }) => ({
    name: occurrence.id, field: occurrence.field, before: text, after, mixedStyle,
  }))
  return { requests, rows, next, expected }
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
