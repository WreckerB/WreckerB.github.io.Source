/**
 * 十进制浮点运算（默认 prec=28, ROUND_HALF_EVEN）。
 * 只保留追梦榜单计算用到的能力：加减乘除、整数幂、rescale/取整与 f/% 格式化。
 * 内部表示为 (sign, intDigits, exp)，零值保留指数。
 */

export type Rounding = 'half-even' | 'half-up' | 'down' | 'floor' | 'ceiling'

const PREC = 28
const EMIN = -999999
const EMAX = 999999
const ETINY = EMIN - PREC + 1

export interface Dec {
  sign: 0 | 1
  int: string
  exp: number
}

function normCoeff(coeff: string): string {
  const s = coeff.replace(/^0+(?=\d)/, '')
  return s === '' ? '0' : s
}

export function decFromTriple(sign: 0 | 1, coeff: string, exp: number): Dec {
  return { sign, int: normCoeff(coeff), exp }
}

export function decFromInt(n: number | bigint): Dec {
  const v = typeof n === 'bigint' ? n : BigInt(Math.trunc(n))
  const neg = v < 0n
  return { sign: neg ? 1 : 0, int: (neg ? -v : v).toString(), exp: 0 }
}

export function decFromString(text: string): Dec {
  const s = text.trim()
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(s)
  if (!m || (m[2] === '' && (m[3] === undefined || m[3] === ''))) {
    throw new Error('无效的 Decimal 字符串: ' + text)
  }
  const sign: 0 | 1 = m[1] === '-' ? 1 : 0
  const intPart = m[2] || ''
  const fracPart = m[3] || ''
  let digits = normCoeff((intPart + fracPart) || '0')
  let exp = (m[4] ? parseInt(m[4], 10) : 0) - fracPart.length
  if (digits === '0') {
    return { sign, int: '0', exp }
  }
  // 去掉前导零时指数不变（normCoeff 已处理）；去掉尾部零会让 str 变化，不能去
  return { sign, int: digits, exp }
}

export const decZero = (): Dec => ({ sign: 0, int: '0', exp: 0 })
export const decOne = (): Dec => ({ sign: 0, int: '1', exp: 0 })

export function isZero(d: Dec): boolean {
  return d.int === '0'
}

export function isNeg(d: Dec): boolean {
  return d.sign === 1 && d.int !== '0'
}

export function neg(d: Dec): Dec {
  if (isZero(d)) return { sign: 0, int: '0', exp: d.exp }
  return { sign: d.sign === 1 ? 0 : 1, int: d.int, exp: d.exp }
}

export function abs(d: Dec): Dec {
  return { sign: 0, int: d.int, exp: d.exp }
}

const CORRECTION: Record<string, number> = {
  '1': 100, '2': 70, '3': 53, '4': 40, '5': 31,
  '6': 23, '7': 16, '8': 10, '9': 5
}

function log10lb(digits: string): number {
  return 100 * digits.length - (CORRECTION[digits.charAt(0)] ?? 0)
}

function adjusted(d: Dec): number {
  return d.exp + d.int.length - 1
}

export function isInteger(d: Dec): boolean {
  if (d.exp >= 0) return true
  const rest = d.int.slice(d.exp)
  return rest === '0'.repeat(rest.length)
}

// ---------- 舍入 ----------

function allZeros(int: string, prec: number): boolean {
  for (let i = prec; i < int.length; i++) if (int[i] !== '0') return false
  return true
}

function exactHalf(int: string, prec: number): boolean {
  if (int[prec] !== '5') return false
  for (let i = prec + 1; i < int.length; i++) if (int[i] !== '0') return false
  return true
}

function roundHalfUp(int: string, prec: number): number {
  const c = int.charAt(prec)
  if (c >= '5') return 1
  return allZeros(int, prec) ? 0 : -1
}

function roundHalfEven(int: string, prec: number): number {
  if (exactHalf(int, prec) && (prec === 0 || '02468'.includes(int.charAt(prec - 1)))) return -1
  return roundHalfUp(int, prec)
}

function roundDown(int: string, prec: number): number {
  return allZeros(int, prec) ? 0 : -1
}

function roundChanged(mode: Rounding, int: string, prec: number): number {
  switch (mode) {
    case 'half-up': return roundHalfUp(int, prec)
    case 'half-even': return roundHalfEven(int, prec)
    case 'down': return roundDown(int, prec)
    case 'floor': return roundDown(int, prec)
    case 'ceiling': return -roundDown(int, prec)
    default: return roundHalfEven(int, prec)
  }
}

/** 按 28 位有效数字舍入 */
export function fix(d: Dec, mode: Rounding = 'half-even'): Dec {
  if (isZero(d)) {
    const newExp = Math.min(Math.max(d.exp, ETINY), EMAX)
    return newExp !== d.exp ? decFromTriple(d.sign, '0', newExp) : d
  }
  const expMin = d.int.length + d.exp - PREC
  let em = expMin
  if (d.exp < em) {
    let self = d
    let digits = self.int.length + self.exp - em
    if (digits < 0) {
      self = decFromTriple(self.sign, '1', em - 1)
      digits = 0
    }
    const changed = roundChanged(mode, self.int, digits)
    let coeff = self.int.slice(0, digits) || '0'
    if (changed > 0) {
      coeff = (BigInt(coeff) + 1n).toString()
      if (coeff.length > PREC) {
        coeff = coeff.slice(0, -1)
        em += 1
      }
    }
    return decFromTriple(self.sign, coeff, em)
  }
  return d
}

/** 按指定指数舍入 */
export function rescale(d: Dec, exp: number, mode: Rounding = 'half-even'): Dec {
  if (isZero(d)) return decFromTriple(d.sign, '0', exp)
  if (d.exp >= exp) {
    return decFromTriple(d.sign, d.int + '0'.repeat(d.exp - exp), exp)
  }
  let self = d
  let digits = self.int.length + self.exp - exp
  if (digits < 0) {
    self = decFromTriple(self.sign, '1', exp - 1)
    digits = 0
  }
  const changed = roundChanged(mode, self.int, digits)
  let coeff = self.int.slice(0, digits) || '0'
  if (changed === 1) coeff = (BigInt(coeff) + 1n).toString()
  return decFromTriple(self.sign, coeff, exp)
}

function roundSig(d: Dec, places: number, mode: Rounding): Dec {
  if (places <= 0) throw new Error('_round places must be positive')
  if (isZero(d)) return d
  let ans = rescale(d, adjusted(d) + 1 - places, mode)
  if (adjusted(ans) !== adjusted(d)) {
    ans = rescale(ans, adjusted(ans) + 1 - places, mode)
  }
  return ans
}

/** 取整到整数 */
export function toIntegralValue(d: Dec, mode: Rounding = 'half-even'): Dec {
  if (d.exp >= 0) return d
  return rescale(d, 0, mode)
}

/** 向零截断为整数 */
export function toBigIntTrunc(d: Dec): bigint {
  const v = toIntegralValue(d, 'down')
  const n = BigInt(v.int)
  if (v.exp > 0) return (v.sign ? -n : n) * 10n ** BigInt(v.exp)
  if (v.exp < 0) return v.sign ? -n : n
  return v.sign ? -n : n
}

export function toNumber(d: Dec): number {
  const sign = d.sign ? -1 : 1
  return sign * Number(d.int) * Math.pow(10, d.exp)
}

// ---------- 四则运算 ----------

interface WorkRep {
  sign: 0 | 1
  int: bigint
  exp: number
}

function normalizeAdd(op1: WorkRep, op2: WorkRep, prec: number): [WorkRep, WorkRep] {
  let tmp: WorkRep
  let other: WorkRep
  if (op1.exp < op2.exp) {
    tmp = op2
    other = op1
  } else {
    tmp = op1
    other = op2
  }
  const tmpLen = tmp.int.toString().length
  const otherLen = other.int.toString().length
  const exp = tmp.exp + Math.min(-1, tmpLen - prec - 2)
  if (otherLen + other.exp - 1 < exp) {
    other.int = 1n
    other.exp = exp
  }
  tmp.int *= 10n ** BigInt(tmp.exp - other.exp)
  tmp.exp = other.exp
  return [op1, op2]
}

export function add(a: Dec, b: Dec): Dec {
  const exp = Math.min(a.exp, b.exp)
  if (isZero(a) && isZero(b)) {
    return fix(decFromTriple(Math.min(a.sign, b.sign) as 0 | 1, '0', exp))
  }
  if (isZero(a)) {
    const e = Math.max(exp, b.exp - PREC - 1)
    return fix(rescale(b, e, 'half-even'))
  }
  if (isZero(b)) {
    const e = Math.max(exp, a.exp - PREC - 1)
    return fix(rescale(a, e, 'half-even'))
  }
  let op1: WorkRep = { sign: a.sign, int: BigInt(a.int), exp: a.exp }
  let op2: WorkRep = { sign: b.sign, int: BigInt(b.int), exp: b.exp }
  ;[op1, op2] = normalizeAdd(op1, op2, PREC)
  let resultSign: 0 | 1
  if (op1.sign !== op2.sign) {
    if (op1.int === op2.int) {
      return fix(decFromTriple(0, '0', exp))
    }
    if (op1.int < op2.int) {
      const t = op1
      op1 = op2
      op2 = t
    }
    if (op1.sign === 1) {
      resultSign = 1
      const t = op1.sign
      op1.sign = op2.sign
      op2.sign = t
    } else {
      resultSign = 0
    }
  } else if (op1.sign === 1) {
    resultSign = 1
    op1.sign = 0
    op2.sign = 0
  } else {
    resultSign = 0
  }
  const value = op2.sign === 0 ? op1.int + op2.int : op1.int - op2.int
  const res = decFromTriple(resultSign, value.toString(), op1.exp)
  return fix(res)
}

export function sub(a: Dec, b: Dec): Dec {
  return add(a, neg(b))
}

export function mul(a: Dec, b: Dec): Dec {
  const resultSign: 0 | 1 = (a.sign ^ b.sign) as 0 | 1
  const resultExp = a.exp + b.exp
  if (isZero(a) || isZero(b)) {
    return fix(decFromTriple(resultSign, '0', resultExp))
  }
  if (a.int === '1') return fix(decFromTriple(resultSign, b.int, resultExp))
  if (b.int === '1') return fix(decFromTriple(resultSign, a.int, resultExp))
  const coeff = BigInt(a.int) * BigInt(b.int)
  return fix(decFromTriple(resultSign, coeff.toString(), resultExp))
}

export function div(a: Dec, b: Dec): Dec {
  if (isZero(b)) throw new Error('Division by zero')
  const sign: 0 | 1 = (a.sign ^ b.sign) as 0 | 1
  if (isZero(a)) {
    return fix(decFromTriple(sign, '0', a.exp - b.exp))
  }
  const shift = b.int.length - a.int.length + PREC + 1
  let exp = a.exp - b.exp - shift
  const op1 = BigInt(a.int)
  const op2 = BigInt(b.int)
  let coeff: bigint
  let remainder: bigint
  if (shift >= 0) {
    const num = op1 * 10n ** BigInt(shift)
    coeff = num / op2
    remainder = num % op2
  } else {
    const den = op2 * 10n ** BigInt(-shift)
    coeff = op1 / den
    remainder = op1 % den
  }
  if (remainder !== 0n) {
    if (coeff % 5n === 0n) coeff += 1n
  } else {
    const idealExp = a.exp - b.exp
    while (exp < idealExp && coeff % 10n === 0n) {
      coeff /= 10n
      exp += 1
    }
  }
  return fix(decFromTriple(sign, coeff.toString(), exp))
}

// ---------- 整数幂 ----------

function isNumericOne(d: Dec): boolean {
  if (isZero(d) || d.sign !== 0) return false
  let i = d.int.length
  while (i > 0 && d.int[i - 1] === '0') i--
  if (d.int.slice(0, i) !== '1') return false
  const zeros = d.int.length - i
  return d.exp + zeros === 0
}

function powIntExact(a: Dec, n: number, p: number): Dec | null {
  let xc = BigInt(a.int)
  let xe = a.exp
  while (xc % 10n === 0n) {
    xc /= 10n
    xe += 1
  }
  if (xc === 1n) {
    // 10**(xe*n) 形式（数值 1 已在调用方处理，这里只防御）
    let e = xe * n
    let ye = 0
    while (e % 10 === 0 && e !== 0) {
      e /= 10
      ye += 1
    }
    if (ye < 0) return null
    const exponent = e * Math.pow(10, ye)
    const ideal = a.exp * n
    const zeros = Math.min(exponent - ideal, p - 1)
    return decFromTriple(0, '1' + '0'.repeat(Math.max(0, zeros)), exponent - zeros)
  }
  const xcStr = xc.toString()
  const m = n
  if (xc > 1n && m > Math.floor((p * 100) / log10lb(xcStr))) return null
  const xcp = xc ** BigInt(m)
  const xep = xe * m
  const s = xcp.toString()
  if (s.length > p) return null
  const ideal = a.exp * n
  const zeros = Math.min(xep - ideal, p - s.length)
  return decFromTriple(0, s + '0'.repeat(Math.max(0, zeros)), xep - zeros)
}

/** 整数指数幂 */
export function powInt(d: Dec, n: number): Dec {
  if (!Number.isInteger(n)) throw new Error('仅支持整数指数')
  if (n === 0) {
    if (isZero(d)) throw new Error('0 ** 0')
    return decOne()
  }
  if (n < 0) {
    const pos = powInt(abs(d), -n)
    const inv = div(decOne(), pos)
    return d.sign === 1 && (-n) % 2 === 1 ? neg(inv) : inv
  }
  const resultSign: 0 | 1 = d.sign === 1 && n % 2 === 1 ? 1 : 0
  if (isZero(d)) return decFromTriple(resultSign, '0', 0)
  const pos: Dec = { sign: 0, int: d.int, exp: d.exp }
  if (isNumericOne(pos)) {
    const multiplier = n > PREC ? PREC : n
    let exp = d.exp * multiplier
    if (exp < 1 - PREC) exp = 1 - PREC
    return fix(decFromTriple(resultSign, '1' + '0'.repeat(-exp), exp))
  }
  const exact = powIntExact(pos, n, PREC + 1)
  if (exact) return fix(decFromTriple(resultSign, exact.int, exact.exp))
  // 整数指数下 xc**m 可以精确求出，再做 28 位 half-even 舍入
  const coeff = BigInt(pos.int) ** BigInt(n)
  return fix(decFromTriple(resultSign, coeff.toString(), pos.exp * n))
}

// ---------- 比较 ----------

export function cmp(a: Dec, b: Dec): number {
  const az = isZero(a)
  const bz = isZero(b)
  if (az && bz) return 0
  if (az) return b.sign === 1 ? 1 : -1
  if (bz) return a.sign === 1 ? -1 : 1
  if (a.sign !== b.sign) return a.sign === 1 ? -1 : 1
  const sign = a.sign === 1 ? -1 : 1
  const adjA = adjusted(a)
  const adjB = adjusted(b)
  if (adjA === adjB) {
    const padA = a.int + '0'.repeat(a.exp - b.exp >= 0 ? a.exp - b.exp : 0)
    const padB = b.int + '0'.repeat(b.exp - a.exp >= 0 ? b.exp - a.exp : 0)
    // 确保同一量级下长度一致再比较
    const maxLen = Math.max(padA.length, padB.length)
    const sa = padA.padEnd(maxLen, '0')
    const sb = padB.padEnd(maxLen, '0')
    if (sa === sb) return 0
    return sa < sb ? -sign : sign
  }
  return adjA > adjB ? sign : -sign
}

export function decEq(a: Dec, b: Dec): boolean {
  return cmp(a, b) === 0
}

export function decLt(a: Dec, b: Dec): boolean {
  return cmp(a, b) < 0
}

export function decGt(a: Dec, b: Dec): boolean {
  return cmp(a, b) > 0
}

export function decLe(a: Dec, b: Dec): boolean {
  return cmp(a, b) <= 0
}

export function decGe(a: Dec, b: Dec): boolean {
  return cmp(a, b) >= 0
}

// ---------- 字符串 / 格式化 ----------

/** 转为字符串 */
export function decToString(d: Dec): string {
  const sign = d.sign ? '-' : ''
  if (isZero(d)) {
    const leftdigits = d.exp + 1
    if (d.exp <= 0 && leftdigits > -6) {
      const dotplace = leftdigits
      if (dotplace <= 0) return sign + '0.' + '0'.repeat(-dotplace)
      return sign + '0' + (dotplace - 1 > 0 ? '.' : '')
    }
    if (d.exp <= 0) {
      // 极小值（如 0E-29）：intpart '0'，以科学计数法展示指数
      return sign + '0E' + (d.exp >= 0 ? '+' : '') + String(d.exp)
    }
    return sign + '0E+' + String(d.exp)
  }
  const leftdigits = d.exp + d.int.length
  let dotplace: number
  if (d.exp <= 0 && leftdigits > -6) dotplace = leftdigits
  else dotplace = 1
  let intpart: string
  let fracpart: string
  if (dotplace <= 0) {
    intpart = '0'
    fracpart = '.' + '0'.repeat(-dotplace) + d.int
  } else if (dotplace >= d.int.length) {
    intpart = d.int + '0'.repeat(dotplace - d.int.length)
    fracpart = ''
  } else {
    intpart = d.int.slice(0, dotplace)
    fracpart = '.' + d.int.slice(dotplace)
  }
  let exp = ''
  if (leftdigits !== dotplace) {
    const e = leftdigits - dotplace
    exp = 'E' + (e >= 0 ? '+' : '') + String(e)
  }
  return sign + intpart + fracpart + exp
}

export function toStr(d: Dec): string {
  return decToString(d)
}

export interface FormatSpec {
  sign: string
  alt: boolean
  zeropad: boolean
  minimumwidth: number
  precision: number | null
  type: string | null
  fill: string
  align: string
}

const FORMAT_RE = /^(?:(.)?([<>=^]))?([-+ ])?(z)?(#)?(0)?(\d+)?(,)?(?:\.(0|[1-9]\d*))?([eEfFgGn%])?$/

function parseFormatSpec(spec: string): FormatSpec {
  const m = FORMAT_RE.exec(spec)
  if (!m) throw new Error('Invalid format specifier: ' + spec)
  const type = m[10] ?? null
  let precision: number | null = m[9] !== undefined ? parseInt(m[9], 10) : null
  if (precision === 0 && (type === null || 'gGn'.includes(type))) precision = 1
  return {
    fill: m[1] || ' ',
    align: m[2] || '>',
    sign: m[3] || '-',
    alt: Boolean(m[5]),
    zeropad: Boolean(m[6]),
    minimumwidth: m[7] ? parseInt(m[7], 10) : 0,
    precision,
    type: type === 'n' ? 'g' : type
  }
}

/** 按格式说明格式化；支持 f/F/%/e/E/g/G 与 +/-。 */
export function fmt(value: Dec, specText: string): string {
  const spec = parseFormatSpec(specText)
  let d: Dec = value
  if (spec.type === null) spec.type = 'g'
  if (spec.type === '%') {
    d = decFromTriple(d.sign, d.int, d.exp + 2)
  }
  const mode: Rounding = 'half-even'
  const precision = spec.precision
  if (precision !== null) {
    if (spec.type === 'e' || spec.type === 'E') {
      d = roundSig(d, precision + 1, mode)
    } else if (spec.type === 'f' || spec.type === 'F' || spec.type === '%') {
      d = rescale(d, -precision, mode)
    } else if ((spec.type === 'g' || spec.type === 'G') && d.int.length > precision) {
      d = roundSig(d, precision, mode)
    }
  }
  if (isZero(d) && d.exp > 0 && (spec.type === 'f' || spec.type === 'F' || spec.type === '%')) {
    d = rescale(d, 0, mode)
  }
  const adjustedSign = d.sign
  const leftdigits = d.exp + d.int.length
  let dotplace: number
  if (spec.type === 'e' || spec.type === 'E') {
    if (isZero(d) && precision !== null) dotplace = 1 - precision
    else dotplace = 1
  } else if (spec.type === 'f' || spec.type === 'F' || spec.type === '%') {
    dotplace = leftdigits
  } else {
    if (d.exp <= 0 && leftdigits > -6) dotplace = leftdigits
    else dotplace = 1
  }
  let intpart: string
  let fracpart: string
  if (dotplace < 0) {
    intpart = '0'
    fracpart = '0'.repeat(-dotplace) + d.int
  } else if (dotplace > d.int.length) {
    intpart = d.int + '0'.repeat(dotplace - d.int.length)
    fracpart = ''
  } else {
    intpart = d.int.slice(0, dotplace) || '0'
    fracpart = d.int.slice(dotplace)
  }
  const exp = leftdigits - dotplace
  // 数字格式化
  let sign = ''
  if (adjustedSign) sign = '-'
  else if (spec.sign === '+' || spec.sign === ' ') sign = spec.sign
  let frac = fracpart
  if (frac || spec.alt) frac = '.' + frac
  if (exp !== 0 || spec.type === 'e' || spec.type === 'E') {
    const echar = spec.type === 'E' || spec.type === 'G' ? 'E' : 'e'
    frac += echar + (exp >= 0 ? '+' : '') + String(exp)
  }
  if (spec.type === '%') frac += '%'
  let body = intpart + frac
  let minWidth = spec.minimumwidth - (spec.zeropad ? frac.length + sign.length : 0)
  // 千分位
  if (spec.zeropad && minWidth > 0) {
    if (intpart.length < minWidth) intpart = '0'.repeat(minWidth - intpart.length) + intpart
    body = intpart + frac
  }
  const padding = spec.fill.repeat(Math.max(0, spec.minimumwidth - sign.length - body.length))
  const align = spec.zeropad && spec.align === '>' ? '=' : spec.align
  if (align === '<') return sign + body + padding
  if (align === '=') return sign + padding + body
  if (align === '^') {
    const half = Math.floor(padding.length / 2)
    return padding.slice(0, half) + sign + body + padding.slice(half)
  }
  return padding + sign + body
}

/** 便捷构造：Decimal('...') */
export const D = (text: string | number): Dec => {
  if (typeof text === 'number') {
    if (!Number.isInteger(text)) throw new Error('D(number) 只接受整数，浮点请传字符串')
    return decFromInt(text)
  }
  return decFromString(text)
}
