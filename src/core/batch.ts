import { parseDate } from './calendar.ts'
import { InputError } from './docs.ts'
import type { FieldDraft, FieldInput } from './fields.ts'

export const maxBatchRows = 100
export const maxBatchColumns = 80
export type Cell = string | { text: string; value?: string; date?: string; error?: boolean }
export type Column = { id: string; name: string }
export type BatchRow = { id: string; cells: Cell[]; skip?: boolean }
export type Binding = { column?: string; constant?: string; locale?: 'vi' | 'en'; date?: 'iso' | 'dmy' | 'mdy'; blank?: boolean }
export type SheetSource = { id: string; tab: number; range: string; header: boolean }
export type BatchDraft = {
  version: string; fields: FieldDraft[]; source: 'web' | 'csv' | 'sheets'; columns: Column[]; rows: BatchRow[]
  bindings: Record<string, Binding>; aliases?: Record<string, string>; sheet?: SheetSource; folder: string; title: string; zone: string; key?: string
}
export type BatchReviewRow = {
  id: string; error?: string; errorEn?: string; fieldId?: string; title?: string; key?: string
  positions?: { name: string; before: string; after: string; mixedStyle: boolean }[]
}
export type BatchReview = { id: string; today: string; folderName?: string; rows: BatchReviewRow[] }

export function cellText(cell?: Cell) { return typeof cell === 'string' ? cell : cell?.text ?? '' }

export function columnLabel(value: string) {
  return value.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

export function normalizedInput(raw: Cell | undefined, field: Pick<FieldDraft, 'type'>, binding: Binding): FieldInput {
  const cell = typeof raw === 'string' ? { text: raw } : raw
  if (cell?.error) throw new InputError('Ô Google Sheets đang báo lỗi.', 'The Google Sheets cell contains an error.')
  const text = cell?.text ?? ''
  if (!text.trim()) return { intent: binding.blank ? 'blank' : 'keep' }
  if (field.type === 'string') return { intent: 'set', value: text }
  let value = text.trim()
  if (field.type === 'date') {
    const match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    if (cell?.date) value = cell.date
    else if (match && binding.date && binding.date !== 'iso') {
      const [, one, two, year] = match
      const [day, month] = binding.date === 'dmy' ? [one, two] : [two, one]
      value = year + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0')
    }
    parseDate(value)
  } else {
    if (cell?.value !== undefined) value = cell.value
    else if (binding.locale === 'vi' && /^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(value)) {
      value = value.replaceAll('.', '').replace(',', '.')
    } else if (binding.locale === 'en' && /^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)) {
      value = value.replaceAll(',', '')
    } else if (binding.locale || !/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) ||
      /^[+-]?\d{1,3}\.\d{3}$/.test(value)) {
      throw new InputError('Kiểm tra định dạng số của cột.', 'Check the number format for this column.')
    }
  }
  return { intent: 'set', value }
}

export function sheetDate(serial: number) {
  const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86_400_000).toISOString().slice(0, 10)
  parseDate(date)
  return date
}

export function parseCsv(text: string, delimiter: string) {
  const rows: string[][] = []
  let line: string[] = [], value = '', state: 'plain' | 'quoted' | 'closed' = 'plain'
  const source = text.replace(/^\uFEFF/, '')
  const invalid = () => new InputError('CSV có dấu ngoặc kép không hợp lệ.', 'The CSV contains invalid quotation marks.')
  function cell() { line.push(value); value = ''; state = 'plain' }
  function record() {
    cell()
    rows.push(line)
    line = []
    if (rows.length > maxBatchRows + 1) throw new InputError('CSV vượt giới hạn 100 dòng dữ liệu.', 'The CSV exceeds 100 data rows.')
  }
  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (state === 'quoted') {
      if (char !== '"') value += char
      else if (source[i + 1] === '"') { value += '"'; i++ }
      else state = 'closed'
    } else if (char === delimiter) cell()
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && source[i + 1] === '\n') i++
      record()
    } else if (state === 'closed') throw invalid()
    else if (char === '"') {
      if (value) throw invalid()
      state = 'quoted'
    } else value += char
  }
  if (state === 'quoted') throw invalid()
  if (line.length || value || state === 'closed') record()
  return rows
}

export function matchingColumn(name: string, columns: Column[]) {
  const key = columnLabel(name)
  const matches = key ? columns.filter(column => columnLabel(column.name) === key) : []
  return matches.length === 1 ? matches[0].id : undefined
}

export function batchCsvTemplate(fields: Pick<FieldDraft, 'code' | 'source'>[]) {
  const codes = fields.filter(field => field.source.kind === 'manual').map(field => field.code)
  return codes.length ? '\uFEFF' + codes.join(',') + '\r\n' : ''
}

export function batchCsvTemplateColumns(fields: Pick<FieldDraft, 'code' | 'source'>[], columns: Column[]) {
  const manual = fields.filter(field => field.source.kind === 'manual')
  const byCode = new Map(columns.map(column => [column.name, column.id]))
  // Codes are unique as written. Normalizing them can collapse distinct fields such as a_b and a__b.
  return columns.length === manual.length && manual.every(field => byCode.has(field.code)) ? byCode : undefined
}
