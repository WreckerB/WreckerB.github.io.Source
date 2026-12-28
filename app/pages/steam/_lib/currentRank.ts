/**
 * 实时报价重算：
 * 用当前到手价替换目标净价，再按合卡模型重新评估整套收益。
 */
import { D, cmp, decFromInt, div, isZero, mul, toBigIntTrunc, toIntegralValue } from './decimal'
import type { Dec } from './decimal'
import { proceeds } from './clientQuotes'
import { model } from './receiptMath'
import type { RarityMap } from './receiptMath'
import { WALLET } from './snapshot'
import type { CraftSummary, GameInfo, ItemKind, NetBook, RankedGame, RankedTarget } from './snapshot'

type PoolEntry = [string, [ItemKind, string]]

function scenarioStats(
  pool: PoolEntry[],
  counts: [ItemKind, number][],
  priceEntries: [string, number][],
  targets: string[],
  cost: number,
  thin: boolean
): CraftSummary | null {
  const rarity: RarityMap = {}
  for (const [k, v] of pool) rarity[k] = v
  const countObj: Partial<Record<ItemKind, number>> = {}
  for (const [k, v] of counts) countObj[k] = v
  const priceObj: Record<string, number> = {}
  for (const [k, v] of priceEntries) priceObj[k] = v
  const result = model(rarity, countObj, priceObj, targets, cost)
  const stats = result.zero_case ?? result
  if (stats.recover5 === undefined) return null
  const missing = (result.missing ?? []).length
  const out: CraftSummary = { basis: missing ? 'partial' : thin ? 'thin' : 'traded', missing }
  const keys = ['profit', 'miss_mean', 'minimum', 'max_loss', 'recover', 'recover5'] as const
  for (const k of keys) {
    const v = (stats as Record<string, unknown>)[k]
    if (v === undefined || v === null) continue
    const dec: Dec = typeof v === 'number' ? decFromInt(v) : (v as Dec)
    const mult = k.startsWith('recover') ? 1000000 : 1
    const integral = toIntegralValue(mul(dec, decFromInt(mult)), 'half-up')
    ;(out as Record<string, unknown>)[k] = Number(toBigIntTrunc(integral))
  }
  return out
}

/**
 * 按某一买卖策略（side: 0=丢求购, 1=挂起价成交）重算每组目标与整套收益。
 * books 为报价表：key -> [ts, 丢求购到手分, 挂起价到手分, 是否折算]。
 */
export function reprice(
  games: RankedGame[],
  books: Record<string, NetBook>,
  asks: Record<string, [number, number] | undefined>,
  now: number,
  side: number
): RankedGame[] {
  const out: RankedGame[] = []
  for (const game of games) {
    const targets: RankedTarget[] = []
    const info: GameInfo = game.game
    const rarity = info.rarity
    const prices: Record<string, number> = {}
    for (const [k, v] of Object.entries(game.other_fen ?? {})) {
      if (k in rarity && typeof v === 'number' && Number.isInteger(v) && 0 <= v && v <= 1000000) {
        prices[k] = v
      }
    }
    for (const base of game.targets) {
      const t: RankedTarget = { ...base }
      const key = t.item.market_hash_name
      const book = books[key]
      if (book && book[0] > ((t.net_book ? t.net_book[0] : 0) || 0)) {
        t.net_book = book
      }
      const quote = proceeds(t, asks[key], now)[side]
      t.model_net = t.net
      t.ratio = null
      delete prices[key]
      if (quote) {
        prices[key] = quote.cents
        t.net = div(mul(decFromInt(quote.cents), WALLET), decFromInt(100))
        t.ratio = t.cost ? div(t.net, t.cost) : null
      }
      targets.push(t)
    }
    const ratioOf = (t: RankedTarget): Dec => (t.ratio && !isZero(t.ratio) ? t.ratio : D('0'))
    targets.sort((a, b) => cmp(ratioOf(b), ratioOf(a)))
    const first = targets[0]
    if (!first) continue
    const group: RankedGame = { ...first, targets, side }
    const names = targets.map(t => t.item.market_hash_name).sort()
    group.craft_summary = null
    if (names.every(k => k in prices) && Object.keys(rarity).length <= 64 && first.cost) {
      const pool: PoolEntry[] = Object.entries(rarity)
        .map(([k, v]) => [k, v] as PoolEntry)
        .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      const counts = Object.entries(info.badge_reward_counts ?? {})
        .map(([k, v]) => [k as ItemKind, v as number] as [ItemKind, number])
        .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      const pricesSorted = Object.entries(prices).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      const costDec = toIntegralValue(div(mul(first.cost, D('100')), WALLET), 'half-up')
      const cost = Number(toBigIntTrunc(costDec))
      const thin = (game.craft_summary?.basis ?? null) !== 'traded'
      group.craft_summary = scenarioStats(pool, counts, pricesSorted, names, cost, thin)
    }
    out.push(group)
  }
  return out
}
