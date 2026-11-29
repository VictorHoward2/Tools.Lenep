import { parseDate } from '../core/calendar.ts'
import type { FieldDraft, FieldType } from '../core/fields.ts'

type Detected = Pick<FieldDraft, 'type' | 'dateFormat' | 'decimals' | 'grouping'> & Partial<Pick<FieldDraft, 'locale'>>

function nearbyLabel(before: string) {
  const line = before.slice(-100).split(/[|;\t\n]/).at(-1) ?? ''
  const label = line.match(/^\s*(?:[-•]\s+)?([\p{L}][\p{L}\p{M}\p{N} ._()/-]{0,59}?)\s*[:：=]\s*$/u)?.[1]
  return label?.trim()
}

function validDate(iso: string) {
  try { parseDate(iso); return true } catch { return false }
}

function detect(text: string, label: string | undefined): Detected {
  const key = (label ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
  if (/\b(?:cccd|cmnd|mst|dien thoai|sdt|ma|passport|phone|mobile|code|identifier|id|zip|postal|so tai khoan|account number)\b/.test(key)) {
    return { type: 'string' }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text) && validDate(text)) return { type: 'date', dateFormat: 'iso' }
  const slash = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (slash) {
    const [, first, second, year] = slash
    if (validDate(year + '-' + second + '-' + first)) return { type: 'date', dateFormat: 'dmy' }
    if (validDate(year + '-' + first + '-' + second)) return { type: 'date', dateFormat: 'mdy' }
  }
  const integer = '(?:0|[1-9]\\d*)'
  if (new RegExp('^[+-]?' + integer + '$').test(text) && text.length <= 50) {
    return { type: 'int', grouping: false }
  }
  const formats = [
    { locale: 'vi', group: '\\.', decimal: ',' },
    { locale: 'en', group: ',', decimal: '\\.' },
  ] as const
  for (const { locale, group, decimal } of formats) {
    const grouped = '[1-9]\\d{0,2}(?:' + group + '\\d{3})'
    const mixed = text.match(new RegExp('^[+-]?' + grouped + '+' + decimal + '(\\d{1,30})$'))
    if (mixed && text.length <= 50) return { type: 'float', locale, grouping: true, decimals: mixed[1].length }
    if (new RegExp('^[+-]?' + grouped + '{2,}$').test(text) && text.length <= 50) {
      return { type: 'int', locale, grouping: true }
    }
    // One separator followed by three digits can be either grouping or a decimal.
    const fraction = text.match(new RegExp('^[+-]?(' + integer + ')' + decimal + '(\\d{1,30})$'))
    if (fraction && text.length <= 50 && !(fraction[1] !== '0' && fraction[1].length <= 3 && fraction[2].length === 3)) {
      return { type: 'float', locale, grouping: false, decimals: fraction[2].length }
    }
  }
  return { type: 'string' }
}

export function suggestField(text: string, before: string, fallback: (type: FieldType) => string, names: string[] = []) {
  const value = text.trim()
  const label = nearbyLabel(before)
  const data = detect(value, label)
  const shortText = /^[\p{L}\p{M}][\p{L}\p{M} '’.-]{0,34}$/u.test(value) && value.split(/\s+/).length <= 5
  const base = label ?? (data.type === 'string' && shortText ? value : fallback(data.type))
  const taken = new Set(names.map(name => name.trim().normalize().toLowerCase()))
  let name = base
  for (let suffix = 2; taken.has(name.normalize().toLowerCase()); suffix++) name = base + ' ' + suffix
  return { name, data }
}
