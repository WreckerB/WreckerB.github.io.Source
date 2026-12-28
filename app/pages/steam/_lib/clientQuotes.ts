/**
 * 报价展示与到手价推算。
 * net_book 为 [时间戳秒, 丢求购到手分, 挂起价到手分, 是否折算]。
 */
import { decFromInt, div, fmt } from './decimal'
import type { Dec } from './decimal'
import { cnyQuote } from './marketPage'
import { DAY } from './snapshot'
import type { AuditInfo, NetBook, RankedTarget } from './snapshot'

export { DAY }

export type PairInput = [number, number] | null | undefined

export interface QuoteRecord {
  cents: number
  stamp: number
  converted: boolean
}

/** 把“元”报价（两位小数的 Decimal）换算成整数分 */
function yuanToCents(net: Dec): number {
  // 直接乘以 100 并截断（net 最多两位小数）
  const v = { sign: net.sign, int: net.int, exp: net.exp + 2 }
  if (v.exp >= 0) return Number(BigInt(v.int) * 10n ** BigInt(v.exp)) * (v.sign ? -1 : 1)
  const digits = v.int.length + v.exp
  const body = digits > 0 ? v.int.slice(0, digits) : '0'
  return Number(BigInt(body)) * (v.sign ? -1 : 1)
}

/** 相对时间；英文界面单独翻译 */
export function askAgeText(age: number, en: boolean): string {
  if (age >= DAY) return en ? `${Math.floor(age / DAY)}d ago` : `${Math.floor(age / DAY)}天前`
  if (age >= 3600) return en ? `${Math.floor(age / 3600)}h ago` : `${Math.floor(age / 3600)}小时前`
  if (age >= 60) return en ? `${Math.floor(age / 60)}m ago` : `${Math.floor(age / 60)}分钟前`
  return en ? 'just now' : '刚刚'
}

export function askText(pair: [number, number] | null | undefined, now: number): [string, string] {
  if (!pair || !(0 <= now - pair[1] && now - pair[1] < 30 * DAY)) return ['查挂价', '']
  const [c, t] = pair
  return ['≈¥' + fmt(div(decFromInt(c), decFromInt(100)), '.2f'), askAgeText(now - t, false)]
}

export function bidValue(t: AuditInfo, now: number): string | null {
  const stamp = t.stamp
  if (t.bid && (t.depth ?? 0) > 0 && stamp && 0 <= now - stamp / 1000 && now - stamp / 1000 < 3600) {
    return '¥' + fmt(t.bid[0], '.2f')
  }
  return null
}

export function bidText(t: AuditInfo, now: number): string {
  return bidValue(t, now) ?? '查求购'
}

/**
 * 计算某物品的丢求购(最高求购)/挂起价成交(最低挂价)到手报价。
 * net_book 新鲜（-180s ~ 1h）时直接使用；否则回退到求购记录与挂单报价。
 */
export function proceeds(t: RankedTarget | AuditInfo, pair: PairInput, now: number): [QuoteRecord | null, QuoteRecord | null] {
  const book = (t as RankedTarget).net_book as NetBook | undefined
  let buy: QuoteRecord | null = null
  let sell: QuoteRecord | null = null
  if (book) {
    const ts = book[0]
    const b = book[1]
    const a = book[2]
    const converted = book[3]
    const fresh = -180 <= now - ts && now - ts < 3600
    if (fresh && b) buy = { cents: b, stamp: ts, converted }
    if (fresh && a) sell = { cents: a, stamp: ts, converted }
  } else {
    const bid = (t as AuditInfo).bid
    const stamp = (t as AuditInfo).stamp
    if (bid && bidValue(t as AuditInfo, now) !== null && stamp) {
      const net = cnyQuote(bid[0], undefined, true)
      if (net) buy = { cents: yuanToCents(net[1]), stamp: Math.floor(stamp / 1000), converted: true }
    }
  }
  if (pair && 0 <= now - pair[1] && now - pair[1] < DAY) {
    const bookFresh = book && now - book[0] < 3600 && pair[1] > book[0]
    if (!bookFresh) {
      // pair[0] 为整数分，转成元后计算到手价
      const amount: Dec = { sign: 0, int: String(Math.max(0, Math.trunc(pair[0]))), exp: -2 }
      const net = cnyQuote(amount, undefined, true)
      if (net) sell = { cents: yuanToCents(net[1]), stamp: pair[1], converted: true }
    }
  }
  return [buy, sell]
}

export function payoutText(record: QuoteRecord | null | undefined, now: number, fallback: string): [string, string] {
  if (!record) return [fallback, '']
  const { cents, stamp, converted } = record
  const prefix = converted ? '≈' : ''
  const body = '¥' + fmt(div(decFromInt(cents), decFromInt(100)), '.2f')
  return [prefix + body, askText([cents, stamp], Math.max(now, stamp))[1]]
}

/** 英文版到手价文本：金额与中文一致，相对时间翻成英文 */
export function payoutTextLocalized(record: QuoteRecord | null | undefined, now: number, fallback: string, en: boolean): [string, string] {
  if (en && record && 0 <= now - record.stamp && now - record.stamp < 30 * DAY) {
    const prefix = record.converted ? '≈' : ''
    const body = '¥' + fmt(div(decFromInt(record.cents), decFromInt(100)), '.2f')
    return [prefix + body, askAgeText(Math.max(now, record.stamp) - record.stamp, true)]
  }
  return payoutText(record, now, fallback)
}
