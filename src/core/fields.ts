import type Decimal from 'decimal.js'
import { addDate, parseDate } from './calendar.ts'
import { InputError } from './docs.ts'
import { calculate, formulaText, number, parseFormula } from './formula.ts'
import type { Formula } from './formula.ts'
import { moneyValue, words } from './words.ts'
import type { Currency, Language, WordsOptions } from './words.ts'

export const ruleVersion = 1
export type FieldType = 'string' | 'int' | 'float' | 'date'
export type Source = { kind: 'manual' } | { kind: 'increment' } | { kind: 'today' } |
  { kind: 'reference'; fieldId: string } | { kind: 'formula'; tree: Formula } |
  { kind: 'dateAdd'; fieldId: string; amount: number; unit: 'day' | 'month' | 'year' } |
  ({ kind: 'words'; fieldId: string } & WordsOptions)
export type Field = {
  id: string; name: string; code: string; type: FieldType; source: Source; required: boolean
  locale: Language; prefix: string; suffix: string; decimals?: number; currency?: Currency
  dateFormat?: 'iso' | 'dmy' | 'mdy'; grouping?: boolean
}
type FormulaDraft = { kind: 'formula'; expression: string }
export type FieldDraft = Omit<Field, 'source'> & { source: Exclude<Source, {kind:'formula'}> | FormulaDraft }
export type FieldInput = { intent: 'keep' } | { intent: 'blank' } | { intent: 'set'; value: string }
export type Counter = { previous: string; value: string }
export type FieldOutput = { id: string; intent: 'keep' | 'blank' | 'set'; value?: string; display?: string }
type Typed = { type: FieldType; value: string }
export const idFormat = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
export const codeFormat = /^[A-Za-z_][A-Za-z_0-9]{0,31}$/
const multiline = /[\r\n\v\f\u0085\u2028\u2029]/
const types = ['string', 'int', 'float', 'date']
const currencies = ['VND', 'USD']
const dateFormats = ['iso', 'dmy', 'mdy']
const languages = ['vi', 'en']
const allowed = {
  string: ['manual', 'reference', 'words'],
  int: ['manual', 'reference', 'formula', 'increment'],
  float: ['manual', 'reference', 'formula'],
  date: ['manual', 'reference', 'today', 'dateAdd'],
}
const numeric = (type: FieldType) => type === 'int' || type === 'float'

export function defaultField(id: string, name: string, code: string): FieldDraft {
  return { id, name, code, type: 'string', required: true, locale: 'vi', prefix: '', suffix: '', source: { kind: 'manual' } }
}

export function fieldDrafts(fields: Field[]): FieldDraft[] {
  const names = new Map(fields.map(field => [field.id, field.code]))
  return fields.map(field => ({
    ...field, source: field.source.kind === 'formula' ?
      { kind: 'formula', expression: formulaText(field.source.tree, names) } : field.source,
  }))
}

export function compileFields(input: FieldDraft[]): Field[] {
  if (!Array.isArray(input) || !input.length || input.length > 80) throw new InputError('Cần từ 1 đến 80 trường.', "Define between 1 and 80 fields.")
  const byName = new Map<string, string>()
  const ids = new Map<string, FieldDraft>()
  for (const field of input) {
    if (!field || !idFormat.test(field.id) || ids.has(field.id) || typeof field.name !== 'string' ||
        !field.name.trim() || field.name.length > 80 || !codeFormat.test(field.code) || byName.has(field.code) ||
        !types.includes(field.type) || !languages.includes(field.locale) || typeof field.required !== 'boolean' ||
        [field.prefix, field.suffix].some(value => typeof value !== 'string' || value.length > 100 || multiline.test(value)) ||
        (field.decimals !== undefined && (!Number.isInteger(field.decimals) || field.decimals < 0 || field.decimals > 30)) ||
        (field.currency !== undefined && (!currencies.includes(field.currency) || !numeric(field.type))) ||
        (field.dateFormat !== undefined && !dateFormats.includes(field.dateFormat)) ||
        (field.grouping !== undefined && typeof field.grouping !== 'boolean')) throw new InputError('Cấu hình trường không hợp lệ hoặc mã bị trùng.', "The field configuration is invalid or a field code is duplicated.")
    byName.set(field.code, field.id)
    byName.set('[' + field.id + ']', field.id)
    ids.set(field.id, field)
  }
  return input.map(field => {
    const { source, id, name, code, type, required, locale, prefix, suffix, decimals, dateFormat, currency, grouping } = field
    if (!source || !allowed[type].includes(source.kind)) throw new InputError('Nguồn không phù hợp với kiểu trường ' + code + '.',
      'The source is incompatible with field ' + code + '.')
    const base = { id, name: name.trim(), code, type, required, locale, prefix, suffix, decimals, dateFormat, currency, grouping }
    if (source.kind === 'formula') return { ...base, source: { kind: 'formula', tree: parseFormula(source.expression, byName) } }
    if (source.kind === 'reference' || source.kind === 'words' || source.kind === 'dateAdd') {
      const other = ids.get(source.fieldId)
      const expected = source.kind === 'words' || numeric(type) ? other && numeric(other.type) : other?.type === type
      if (!other || !expected) throw new InputError('Tham chiếu sai kiểu hoặc thiếu tại trường ' + code + '.',
        'The reference for ' + code + ' is missing or has the wrong type.')
      if (source.kind === 'words') {
        if (!languages.includes(source.language) || (source.currency && (!currencies.includes(source.currency) ||
            source.currency !== other.currency)) || (source.remainder && !['linh', 'lẻ'].includes(source.remainder)) ||
            (source.thousands && !['nghìn', 'ngàn'].includes(source.thousands)) ||
            (source.four && !['tư', 'bốn'].includes(source.four)) ||
            [source.exact, source.capitalize].some(value => value !== undefined && typeof value !== 'boolean')) {
          throw new InputError('Cấu hình đọc số không hợp lệ. Tiền tệ phải trùng với trường số nguồn.', "The number-to-words configuration is invalid. Its currency must match the source field.")
        }
        const { fieldId, language, currency, remainder, thousands, four, capitalize, exact } = source
        return { ...base, source: { kind: 'words', fieldId, language, currency, remainder, thousands, four, capitalize, exact } }
      }
      if (source.kind === 'dateAdd') {
        if (!Number.isInteger(source.amount) || Math.abs(source.amount) > 100_000 || !['day', 'month', 'year'].includes(source.unit)) {
          throw new InputError('Cấu hình cộng ngày không hợp lệ.', "The date calculation is invalid.")
        }
        return { ...base, source: { kind: source.kind, fieldId: source.fieldId, amount: source.amount, unit: source.unit } }
      }
      return { ...base, source: { kind: source.kind, fieldId: source.fieldId } }
    }
    return { ...base, source: { kind: source.kind } }
  })
}

function localizedNumber(raw: string, field: Field, fromDocument: boolean) {
  const value = raw.trim()
  if (!fromDocument && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return number(value)
  if (field.locale === 'vi') {
    if (/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(value)) return number(value.replaceAll('.', '').replace(',', '.'))
  } else if (/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)) {
    return number(value.replaceAll(',', ''))
  }
  return number(value)
}

function parse(raw: string, field: Field, fromDocument = false): Typed {
  if (typeof raw !== 'string' || raw.length > 2000 || multiline.test(raw)) throw new InputError('Chỉ hỗ trợ giá trị một dòng, tối đa 2.000 ký tự.', "Use a single line with up to 2,000 characters.")
  if (field.type === 'string') return { type: field.type, value: raw }
  if (field.type === 'date') {
    let value = raw.trim()
    if (fromDocument && field.dateFormat && field.dateFormat !== 'iso') {
      const [a, b, y] = value.split('/')
      value = y + '-' + (field.dateFormat === 'dmy' ? b + '-' + a : a + '-' + b)
    }
    parseDate(value)
    return { type: field.type, value }
  }
  const value = localizedNumber(raw, field, fromDocument)
  if (field.type === 'int' && !value.isInteger()) throw new InputError('Kết quả phải là số nguyên.', "The result must be an integer.")
  return { type: field.type, value: value.toFixed() }
}

export function currentInteger(raw: string, field: Field) {
  const text = raw.startsWith(field.prefix) && raw.endsWith(field.suffix) ?
    raw.slice(field.prefix.length, raw.length - field.suffix.length) : raw
  return parse(text, field, true).value
}

function display(typed: Typed, field: Field) {
  let text = typed.value
  if (typed.type === 'date' && field.dateFormat && field.dateFormat !== 'iso') {
    const [year, month, day] = text.split('-')
    text = (field.dateFormat === 'dmy' ? day + '/' + month : month + '/' + day) + '/' + year
  }
  if (numeric(typed.type)) {
    const value = number(typed.value)
    const rounded = field.currency ? moneyValue(value, field.currency) : value
    const precision = field.currency ? (field.currency === 'USD' ? 2 : 0) : field.decimals
    let [integer, fraction] = rounded.toFixed(precision).split('.')
    if (field.grouping !== false) integer = integer.replace(/\B(?=(\d{3})+(?!\d))/g, field.locale === 'vi' ? '.' : ',')
    text = integer + (fraction ? (field.locale === 'vi' ? ',' : '.') + fraction : '')
  }
  return field.prefix + text + field.suffix
}

export function evaluateFields(fields: Field[], current: Map<string, string[]>, inputs: Map<string, FieldInput>,
  context: { today: string; counters: Map<string, Counter> }) {
  const byId = new Map(fields.map(field => [field.id, field]))
  const outputs = new Map<string, FieldOutput>()
  const visiting: string[] = []
  const values = new Map<string, string>()
  const remembered = new Map<string, Typed>()
  function get(id: string, requiredValue = false): Typed | undefined {
    try { return fieldValue(id, requiredValue) } catch (error) {
      if (error instanceof InputError) error.fieldId ??= id
      throw error
    }
  }
  function fieldValue(id: string, requiredValue: boolean): Typed | undefined {
    const field = byId.get(id)
    if (!field) throw new InputError('Trường được tham chiếu đã bị xóa.', "The referenced field was deleted.")
    if (visiting.includes(id)) {
      const cycle = [...visiting.slice(visiting.indexOf(id)), id].map(key => byId.get(key)?.code ?? key).join(' → ')
      throw new InputError('Vòng lặp: ' + cycle, 'Circular dependency: ' + cycle)
    }
    const known = remembered.get(id)
    if (known) return known
    const source = field.source
    const input = inputs.get(id) ?? (!field.required && source.kind === 'manual' ? { intent: 'keep' } : undefined)
    if (input && input.intent !== 'set') {
      if (field.required) throw new InputError('Trường ' + field.code + ' là bắt buộc.', 'Field ' + field.code + ' is required.')
      outputs.set(id, { id, intent: input.intent })
      if (input.intent === 'blank') values.set(id, '')
      if (!requiredValue) return
      if (input.intent === 'blank') throw new InputError('Trường ' + field.code + ' không có giá trị để tham chiếu.',
        'Field ' + field.code + ' has no value to reference.')
      const old = [...new Set(current.get(id) ?? [])]
      if (old.length !== 1) throw new InputError('Hãy gán giá trị cho ' + field.code + ' trước khi tham chiếu vì các vị trí đang khác nhau.',
        'Set a value for ' + field.code + ' before referencing it because its occurrences differ.')
      const original = old[0]
      const stripped = original.startsWith(field.prefix) && original.endsWith(field.suffix) ?
        original.slice(field.prefix.length, original.length - field.suffix.length) : original
      return parse(stripped, field, true)
    }
    visiting.push(id)
    try {
      let evaluated: Typed | undefined
      const ref = (key: string) => get(key, true)!
      const numericRef = (key: string): Decimal => {
        const target = ref(key)
        if (!numeric(target.type)) throw new InputError('Tham chiếu cần một trường số.', "The reference needs a numeric field.")
        return number(target.value)
      }
      switch (source.kind) {
        case 'manual':
          if (input?.intent === 'set' && input.value !== '') evaluated = parse(input.value, field)
          break
        case 'increment': {
          const candidate = context.counters.get(id)
          if (!candidate) throw new InputError('Chưa xác định được số tiếp theo của ' + field.code + '.',
            'The next number for ' + field.code + ' is unavailable.')
          evaluated = parse(candidate.value, field)
          break
        }
        case 'today': evaluated = parse(context.today, field); break
        case 'reference': evaluated = parse(ref(source.fieldId).value, field); break
        case 'formula': evaluated = parse(calculate(source.tree, numericRef).toFixed(), field); break
        case 'dateAdd': evaluated = parse(addDate(ref(source.fieldId).value, source.amount, source.unit), field); break
        case 'words': evaluated = parse(words(numericRef(source.fieldId), source), field); break
      }
      if (!evaluated) {
        if (field.required || requiredValue) throw new InputError('Trường ' + field.code + ' đang thiếu giá trị.',
          'Field ' + field.code + ' is missing a value.')
        outputs.set(id, { id, intent: 'keep' })
        return
      }
      const formatted = display(evaluated, field)
      if (!formatted) throw new InputError('Dùng “Xuất giá trị trống” để xóa nội dung của ' + field.code + '.',
        'Use “Export blank” to clear ' + field.code + '.')
      values.set(id, formatted)
      outputs.set(id, { id, intent: 'set', value: evaluated.value, display: formatted })
      remembered.set(id, evaluated)
      return evaluated
    } finally { visiting.pop() }
  }
  for (const field of fields) get(field.id)
  return { values, outputs: fields.map(field => outputs.get(field.id)!) }
}
