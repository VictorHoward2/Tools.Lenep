import { parseDate } from '../core/calendar.ts'

export const dateInputFormats = { dmy: 'dd/mm/yyyy', mdy: 'mm/dd/yyyy' } as const
export type DateInputOrder = keyof typeof dateInputFormats

export function formatDateInput(value: string, order: DateInputOrder) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!parts) return value
  const [, year, month, day] = parts
  return order === 'dmy' ? `${day}/${month}/${year}` : `${month}/${day}/${year}`
}

export function parseDateInput(text: string, order: DateInputOrder) {
  let value = text.trim()
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value)
  if (parts) {
    const [, first, second, year] = parts
    const [day, month] = order === 'dmy' ? [first, second] : [second, first]
    value = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  try {
    parseDate(value)
    return value
  } catch {
    return ''
  }
}
