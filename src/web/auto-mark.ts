import type { Block, Range } from '../core/docs.ts'
import type { FieldDraft } from '../core/fields.ts'
import { blockText, inspectMark, overlaps } from './mark-selection.ts'
import { suggestField } from './mark-suggestion.ts'

export function normalizedLabel(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

type Reason = 'placeholder' | 'label' | 'table' | 'prose'
export type Suggestion = {
  range: Range; text: string; context: string; name: string; code: string
  ambiguity?: 'number' | 'date'; data: ReturnType<typeof suggestField>['data']; reasons: Reason[]; review: boolean; fieldId?: string; group?: string
}

function unclear(text: string) {
  const slash = text.match(/^(\d{2})\/(\d{2})\/\d{4}$/)
  if (/^[-+]?\d{1,3}[.,]\d{3}$/.test(text)) return 'number'
  if (slash && +slash[1] > 0 && +slash[2] > 0 && +slash[1] <= 12 && +slash[2] <= 12 && slash[1] !== slash[2]) return 'date'
}

function cellLabel(blocks: Block[]) {
  return blocks.length === 1 && blocks[0].selectable ? blockText(blocks[0]).trim() : ''
}

export function scanMarks(blocks: Block[], occupied: Range[], fields: FieldDraft[]) {
  const suggestions: Suggestion[] = []
  const tableCells = new Map<string, Block[]>()
  for (const block of blocks) if (block.table) {
    const { id, row, column } = block.table
    const key = id + ':' + row + ':' + column
    const cell = tableCells.get(key) ?? []
    cell.push(block)
    tableCells.set(key, cell)
  }
  for (const block of blocks) {
    const text = blockText(block)
    const candidates: Suggestion[] = []
    function offer(value: string, offset: number, label: string, reason: Reason, review = false, token?: string) {
      const content = value.trim()
      const start = offset + value.length - value.trimStart().length
      const range = { tabId: block.tabId, startIndex: block.start + start, endIndex: block.start + start + content.length }
      if (!content || !inspectMark(block, range) || occupied.some(other => overlaps(other, range))) return
      const same = candidates.find(other => other.range.startIndex === range.startIndex && other.range.endIndex === range.endIndex)
      if (same) { same.reasons.push(reason); return }
      if (candidates.some(other => overlaps(other.range, range))) return
      const code = token ?? (normalizedLabel(label).slice(0, 32) || 'field')
      const matches = fields.filter(field => token ? field.code === token : normalizedLabel(field.name) === normalizedLabel(label))
      const name = matches.length === 1 ? matches[0].name : label || code.replaceAll('_', ' ')
      const data = suggestField(content, name + ': ', () => name).data
      const ambiguity = unclear(content)
      const invalidDate = (/(?:ngay|date)/.test(normalizedLabel(name)) &&
        /^\d{2,4}[-/]\d{2}[-/]\d{2,4}$/.test(content) && data.type !== 'date')
      candidates.push({
        range, text: content, context: text.slice(Math.max(0, start - 40), start + content.length + 40),
        code, name, data, ambiguity, reasons: [reason], review: review || !!ambiguity || invalidDate || (!token && matches.length > 0),
        fieldId: matches.length === 1 ? matches[0].id : undefined, group: token,
      })
    }
    for (const match of text.matchAll(/\{\{([A-Za-z_][A-Za-z_0-9]{0,31})\}\}/g)) {
      const spaced = match[1].replaceAll('_', ' ')
      offer(match[0], match.index, spaced[0].toUpperCase() + spaced.slice(1), 'placeholder', false, match[1])
    }
    for (const match of text.matchAll(/(?:^|[|;]\s*)\s*(?:[-•]\s+)?([\p{L}][\p{L}\p{M}\d ._()/-]{0,59}?)\s*[:：=]\s*/gu)) {
      const start = match.index + match[0].length
      const tail = text.slice(start)
      const next = tail.search(/[|;]\s*(?:[-•]\s+)?[\p{L}][\p{L}\p{M}\d ._()/-]{0,59}?\s*[:：=]/u)
      const value = (next < 0 ? tail : tail.slice(0, next)).replace(/(?<=\d)\s+(?:USD|VND|VNĐ|₫|đ)\s*$/iu, '')
      offer(value, start, match[1].trim(), 'label')
    }
    if (block.table) {
      const { id, row, column, cells, rows } = block.table
      const cellsAt = (r: number, c: number) => tableCells.get(id + ':' + r + ':' + c) ?? []
      const header = (c: number) => cellLabel(cellsAt(0, c))
      const commonHeading = /^(?:ten|name|ho_ten|khach_hang|vai_tro|role|ma|id|stt|so_luong|ghi_chu)$/
      const headerTable = cells > 2 || rows > 1 && commonHeading.test(normalizedLabel(header(0))) &&
        commonHeading.test(normalizedLabel(header(1)))
      if (cellsAt(row, column).length === 1 && (headerTable ? row > 0 : cells === 2 && column === 1)) {
        const label = headerTable ? header(column) : cellLabel(cellsAt(row, 0))
        if (/^[\p{L}][\p{L}\p{M}\d ._()/-]{0,59}$/u.test(label) && label.split(/\s+/).length <= 6) {
          offer(text, 0, label, 'table', headerTable)
        }
      }
    }
    for (const match of text.matchAll(/\b(?:ký ngày|ngày ký|signed on)\s+(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})(?!\d)/giu)) {
      offer(match[1], match.index + match[0].length - match[1].length, 'Ngày ký', 'prose', true)
    }
    suggestions.push(...candidates)
  }
  const groups = new Map<string, Suggestion[]>()
  for (const item of suggestions.filter(item => item.reasons.includes('label') && !item.group)) {
    const context = normalizedLabel(item.context.replace(item.text, '').replace(/^[\d]+/, ''))
    const key = item.code + ':' + normalizedLabel(item.text) + ':' + context
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  for (const [key, group] of groups) if (group.length > 1) {
    for (const item of group) { item.group = key; item.review = true }
  }
  return suggestions
}
