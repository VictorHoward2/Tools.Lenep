import Decimal from 'decimal.js'
import { InputError } from './docs.ts'

export const NumberValue = Decimal.clone({ precision: 50, rounding: Decimal.ROUND_HALF_UP, modulo: Decimal.ROUND_DOWN })
export type Formula =
  | { kind: 'number'; value: string }
  | { kind: 'ref'; id: string }
  | { kind: 'negative'; value: Formula }
  | { kind: 'operation'; op: string; left: Formula; right: Formula }
  | { kind: 'function'; name: string; args: Formula[] }

const functions: Record<string, [number, number]> = {
  SQRT: [1, 1], QUOTIENT: [2, 2], MOD: [2, 2], ROUND: [1, 2],
  FLOOR: [1, 1], CEIL: [1, 1], ABS: [1, 1],
}
const precedence = new Map([['+', 1], ['-', 1], ['*', 2], ['/', 2], ['^', 4]])
const numberPattern = /^(?:\d+(?:\.\d*)?|\.\d+)$/

export function number(value: string) {
  if (typeof value !== 'string' || value.length > 80 || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) {
    throw new InputError('Giá trị số không hợp lệ.', "Enter a valid number.")
  }
  return bound(new NumberValue(value))
}

function bound(value: Decimal) {
  if (!value.isFinite() || (!value.isZero() && Math.abs(value.e) > 250)) {
    throw new InputError('Kết quả vượt giới hạn số học.', "The result exceeds the arithmetic limits.")
  }
  return value
}

export function parseFormula(source: string, fields: ReadonlyMap<string, string>): Formula {
  if (typeof source !== 'string' || !source.trim() || source.length > 512) {
    throw new InputError('Công thức phải dài từ 1 đến 512 ký tự.', "Use a formula from 1 to 512 characters.")
  }
  const tokens = [...source.matchAll(/\s+|\[[0-9a-f-]+\]|(?:\d+(?:\.\d*)?|\.\d+)|[a-zA-Z_][a-zA-Z_0-9]*|[+\-*/^(),]|./gs)]
    .map(([token]) => token).filter(token => !/^\s+$/.test(token))
  let cursor = 0
  const take = () => tokens[cursor++]
  function expect(value: string) {
    if (take() !== value) throw new InputError('Thiếu ký tự “' + value + '” trong công thức.',
      'The formula is missing “' + value + '”.')
  }
  function expression(min: number, depth: number): Formula {
    if (depth > 32) throw new InputError('Công thức lồng quá sâu.', "The formula is nested too deeply.")
    const next = depth + 1
    const token = take()
    let left: Formula
    if (token === '-') left = { kind: 'negative', value: expression(3, next) }
    else if (token === '(') {
      left = expression(1, next)
      expect(')')
    } else if (token && numberPattern.test(token)) {
      number(token)
      left = { kind: 'number', value: token }
    } else if (token && tokens[cursor] === '(' && Object.hasOwn(functions, token.toUpperCase())) {
      take()
      const name = token.toUpperCase()
      const args = [expression(1, next)]
      while (tokens[cursor] === ',') { take(); args.push(expression(1, next)) }
      expect(')')
      if (args.length < functions[name][0] || args.length > functions[name][1]) {
        throw new InputError('Sai số đối số của ' + name + '.', 'Invalid number of arguments for ' + name + '.')
      }
      left = { kind: 'function', name, args }
    } else {
      const id = token && fields.get(token)
      if (!id) throw new InputError(token ? 'Không nhận ra “' + token + '” trong công thức.' : 'Công thức chưa hoàn chỉnh.',
        token ? 'Unrecognized formula token “' + token + '”.' : 'The formula is incomplete.')
      left = { kind: 'ref', id }
    }
    for (let op = tokens[cursor]; (precedence.get(op) ?? 0) >= min; op = tokens[cursor]) {
      take()
      left = { kind: 'operation', op, left, right: expression(precedence.get(op)! + (op === '^' ? 0 : 1), next) }
    }
    return left
  }
  const result = expression(1, 0)
  if (cursor !== tokens.length) throw new InputError('Có ký tự thừa trong công thức.', "The formula contains extra characters.")
  return result
}

export function formulaText(node: Formula, fields: ReadonlyMap<string, string>): string {
  switch (node.kind) {
    case 'number': return node.value
    case 'ref': return fields.get(node.id) ?? '[' + node.id + ']'
    case 'negative': return '-(' + formulaText(node.value, fields) + ')'
    case 'operation': return '(' + formulaText(node.left, fields) + node.op + formulaText(node.right, fields) + ')'
    case 'function': return node.name + '(' + node.args.map(arg => formulaText(arg, fields)).join(', ') + ')'
  }
}

export function calculate(node: Formula, resolve: (id: string) => Decimal, depth = 0): Decimal {
  if (depth > 128) throw new InputError('Công thức lồng quá sâu.', "The formula is nested too deeply.")
  const run = (value: Formula) => calculate(value, resolve, depth + 1)
  if (node.kind === 'number') return number(node.value)
  if (node.kind === 'ref') return resolve(node.id)
  if (node.kind === 'negative') return run(node.value).neg()
  if (node.kind === 'operation') {
    const left = run(node.left), right = run(node.right)
    switch (node.op) {
      case '+': return bound(left.plus(right))
      case '-': return bound(left.minus(right))
      case '*': return bound(left.times(right))
      case '/':
        if (right.isZero()) throw new InputError('Không thể chia cho 0.', "Division by zero is undefined.")
        return bound(left.div(right))
      case '^':
        if (right.abs().gt(250)) throw new InputError('Số mũ vượt giới hạn 250.', "The absolute exponent cannot exceed 250.")
        return bound(left.pow(right))
    }
  }
  if (node.kind === 'function') {
    const [a, b] = node.args.map(run)
    switch (node.name) {
      case 'SQRT':
        if (a.isNegative() && !a.isZero()) throw new InputError('Không thể lấy căn bậc hai của số âm.', "A negative number has no real square root.")
        return bound(a.sqrt())
      case 'ABS': return a.abs()
      case 'CEIL': return a.ceil()
      case 'FLOOR': return a.floor()
      case 'MOD':
      case 'QUOTIENT':
        if (b.isZero()) throw new InputError('Không thể chia cho 0.', "Division by zero is undefined.")
        return node.name === 'MOD' ? bound(a.mod(b)) : bound(a.divToInt(b))
      case 'ROUND': {
        if (b && (!b.isInteger() || b.abs().gt(30))) throw new InputError('Số chữ số làm tròn phải nằm trong khoảng -30 đến 30.', "Rounding precision must be an integer from -30 to 30.")
        const scale = new NumberValue(10).pow(b ?? 0)
        return bound(a.times(scale).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).div(scale))
      }
    }
  }
  throw new InputError('Toán tử hoặc hàm không được hỗ trợ.', "This operator or function is unsupported.")
}
