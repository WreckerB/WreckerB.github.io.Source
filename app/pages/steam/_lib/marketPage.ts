/** 人民币钱包到手价换算。 */
import { D, decFromInt, div, fmt, isZero, mul, sub, toBigIntTrunc, toIntegralValue } from './decimal'
import type { Dec } from './decimal'

export const CNY_MINIMUM_FEE = 7
export const CNY_PUBLIC_FEES: [Dec, number, number] = [D('0.05'), 7, 0]
export const PUBLISHER_FEE = D('0.10')
export const WALLET = D('0.8')

/**
 * 反推买家付 gross 分时，卖家到手净额（分）。
 * fees = [平台费率, 最低费用(分), 基础费用(分)]，publisher 为发行商费率（0 表示无）。
 */
export function netPrice(gross: number, fees: [Dec, number, number], publisher: Dec | null, receiptFloor = 7): number {
  const [rate, minimum, base] = fees
  let left = 0
  let right = gross
  while (left < right) {
    const net = Math.floor((left + right + 1) / 2)
    let steamFee = Math.max(minimum, Number(toBigIntTrunc(toIntegralValue(mul(rate, decFromInt(net)), 'down')))) + base
    const gameFee = publisher
      ? Math.max(minimum, Number(toBigIntTrunc(toIntegralValue(mul(publisher, decFromInt(net)), 'down'))))
      : 0
    if (net + steamFee + gameFee <= gross) left = net
    else right = net - 1
  }
  return left >= receiptFloor ? left : 0
}

/**
 * 由人民币金额（元，数字或字符串/Decimal）得到报价对 [gross, net]（元）。
 * bid=true 时低于最低费用直接返回 null。
 */
export function cnyQuote(amount: number | string | Dec, publisher: Dec | null = PUBLISHER_FEE, bid = false): [Dec, Dec] | null {
  const floor = CNY_MINIMUM_FEE * (publisher ? 3 : 2)
  const d = typeof amount === 'string' || typeof amount === 'number' ? D(String(amount)) : amount
  const cents = Number(toBigIntTrunc(toIntegralValue(mul(d, decFromInt(100)), 'half-up')))
  if (cents <= 0 || (bid && cents < floor)) return null
  const c = Math.max(cents, floor)
  const gross = div(decFromInt(c), decFromInt(100))
  const net = div(decFromInt(netPrice(c, CNY_PUBLIC_FEES, publisher, 7)), decFromInt(100))
  return [gross, net]
}

export { fmt, isZero, sub }
