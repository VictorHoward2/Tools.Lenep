import { InputError } from './docs.ts'

function date(year: number, month: number, day: number) {
  const value = new Date(0)
  value.setUTCFullYear(year, month - 1, day)
  return value
}

export function parseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new InputError('Ngày phải theo định dạng YYYY-MM-DD.', "Use the YYYY-MM-DD date format.")
  const [year, month, day] = value.split('-').map(Number)
  const result = date(year, month, day)
  if (year < 1 || result.toISOString().slice(0, 10) !== value) throw new InputError('Ngày không tồn tại.', "This date does not exist.")
  return result
}

export function todayAt(instant: Date, timeZone: string) {
  const parts = new Map(new Intl.DateTimeFormat('en-CA', {
    calendar: 'gregory', timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instant).map(({ type, value }) => [type, value]))
  return parts.get('year') + '-' + parts.get('month') + '-' + parts.get('day')
}

export function addDate(value: string, amount: number, unit: 'day' | 'month' | 'year') {
  if (!Number.isInteger(amount) || Math.abs(amount) > 100_000) throw new InputError('Mốc cộng ngày vượt giới hạn.', "The date adjustment exceeds the allowed range.")
  const source = parseDate(value)
  const year = source.getUTCFullYear(), month = source.getUTCMonth() + 1, day = source.getUTCDate()
  const target = unit === 'day' ? date(year, month, day + amount) :
    date(year + (unit === 'year' ? amount : 0), month + (unit === 'month' ? amount : 0), 1)
  if (unit !== 'day') {
    const end = date(target.getUTCFullYear(), target.getUTCMonth() + 2, 0).getUTCDate()
    target.setUTCDate(Math.min(day, end))
  }
  if (target.getUTCFullYear() < 1 || target.getUTCFullYear() > 9999) throw new InputError('Ngày tính được vượt giới hạn.', "The calculated date exceeds the allowed range.")
  return target.toISOString().slice(0, 10)
}
