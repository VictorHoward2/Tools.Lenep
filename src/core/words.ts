import Decimal from 'decimal.js'
import { InputError } from './docs.ts'

export type Language = 'vi' | 'en'
export type Currency = 'VND' | 'USD'
export type WordsOptions = {
  language: Language; currency?: Currency; capitalize?: boolean
  remainder?: 'linh' | 'lẻ'; thousands?: 'nghìn' | 'ngàn'; four?: 'tư' | 'bốn'; exact?: boolean
}
const viDigits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']
const enDigits = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
const enTeens = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const enTens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const enGroups = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion', 'octillion', 'nonillion']

function vietnameseGroup(value: number, leading: boolean, opts: WordsOptions) {
  const [h, t, u] = [Math.floor(value / 100), Math.floor(value / 10) % 10, value % 10]
  const parts: string[] = []
  if (h || leading) parts.push(viDigits[h], 'trăm')
  if (t === 1) parts.push('mười')
  if (t > 1) parts.push(viDigits[t], 'mươi')
  if (t === 0 && u && (h || leading)) parts.push(opts.remainder ?? 'linh')
  if (u) {
    const unit = u === 1 && t > 1 ? 'mốt' : u === 5 && t > 0 ? 'lăm' :
      u === 4 && t > 1 ? (opts.four ?? 'tư') : viDigits[u]
    parts.push(unit)
  }
  return parts.join(' ')
}

function englishGroup(value: number) {
  const h = Math.floor(value / 100), remain = value % 100, u = remain % 10
  const rest = remain >= 20 ? enTens[Math.floor(remain / 10)] + (u ? '-' + enDigits[u] : '') :
    remain >= 10 ? enTeens[remain - 10] : remain ? enDigits[remain] : ''
  return [h ? enDigits[h] + ' hundred' : '', rest].filter(Boolean).join(' ')
}

function integerWords(value: string, opts: WordsOptions) {
  const en = opts.language === 'en'
  if (value === '0') return (en ? enDigits : viDigits)[0]
  if (value.length > 33) throw new InputError('Số đọc thành chữ tối đa 33 chữ số nguyên.', "Number to words supports at most 33 integer digits.")
  const groups = value.padStart(Math.ceil(value.length / 3) * 3, '0').match(/.{3}/g)!
  const thousand = opts.thousands ?? 'nghìn'
  function suffix(index: number) {
    if (en) return enGroups[index]
    return [[ '', thousand, 'triệu' ][index % 3], ...Array.from({ length: Math.floor(index / 3) }, () => 'tỷ')]
      .filter(Boolean).join(' ')
  }
  return groups.flatMap((part, index) => {
    const n = Number(part)
    if (!n) return []
    return [[en ? englishGroup(n) : vietnameseGroup(n, index > 0, opts), suffix(groups.length - 1 - index)]
      .filter(Boolean).join(' ')]
  }).join(' ')
}

export function moneyValue(value: Decimal, currency: Currency) {
  return value.toDecimalPlaces(currency === 'VND' ? 0 : 2, Decimal.ROUND_HALF_UP)
}

export function words(value: Decimal, opts: WordsOptions): string {
  const en = opts.language === 'en'
  const normalized = opts.currency ? moneyValue(value, opts.currency) : value
  const [major, fraction = ''] = (opts.currency === 'USD' ? normalized.abs().toFixed(2) : normalized.abs().toFixed()).split('.')
  if (fraction.length > 30) throw new InputError('Số đọc thành chữ tối đa 30 chữ số thập phân.', "Number to words supports at most 30 decimal places.")
  let result = integerWords(major, opts)
  if (opts.currency) {
    if (opts.currency === 'VND') result += en ? ' Vietnamese dong' : ' đồng'
    else result += en ? (major === '1' ? ' US dollar' : ' US dollars') : ' đô la Mỹ'
    if (Number(fraction)) {
      const minor = String(Number(fraction))
      result += (en ? ' and ' : ' và ') + integerWords(minor, opts) +
        (en ? (minor === '1' ? ' cent' : ' cents') : ' xu')
    } else if (opts.exact && !en) {
      result += ' chẵn'
    }
  } else if (fraction) {
    const digits = en ? enDigits : viDigits
    result += (en ? ' point ' : ' phẩy ') + [...fraction].map(x => digits[Number(x)]).join(' ')
  }
  if (normalized.isNegative() && !normalized.isZero()) result = (en ? 'minus ' : 'âm ') + result
  return opts.capitalize ? result[0].toLocaleUpperCase(opts.language) + result.slice(1) : result
}
