/** 参考榜单生成：按历史有效销量与估算净价筛选目标。 */
import { D, cmp, div, mul } from './decimal'
import type { Dec } from './decimal'
import { canonical } from './dreamMarket'
import { DAY, WALLET } from './snapshot'
import type { AuditInfo, Evidence, Option, PricePair, RankedGame, RankedTarget } from './snapshot'

function parseDateUtc(day: string): number {
  const parts = day.split('-').map(Number)
  return Date.UTC(parts[0] ?? 0, (parts[1] ?? 1) - 1, parts[2] ?? 1)
}

/**
 * 生成参考榜（quote=false）或实时榜（quote=true）。
 * now 为秒级时间戳，date 部分按北京时间计算。
 */
export function ranking(options: Option[], verified: Evidence, now: number, quote = false, term = ''): RankedGame[] {
  const audits = verified.audits
  const nowMs = now * 1000
  const todayDays = Math.floor((now + 8 * 3600) / DAY)
  const grouped = new Map<number, Map<string, RankedTarget>>()
  for (const o of options) {
    const name = canonical(o.item.market_hash_name)
    const a: AuditInfo | undefined = audits[name]
    if (!a) continue
    if (!a.volumes || a.volumes[2] <= 20) continue
    const dayStr = a.checked_day || a.history
    if (!dayStr) continue
    const diffDays = todayDays - Math.floor(parseDateUtc(dayStr) / (DAY * 1000))
    if (!(0 <= diffDays && diffDays <= 1)) continue
    if (quote) {
      if (!a.stamp) continue
      const deltaMin = (nowMs - (a.stamp as number)) / 60000
      if (!(deltaMin >= -3 && deltaMin <= 60)) continue
    }
    const price = (quote ? a.bid : a.estimate) as PricePair | null | undefined
    if (!price || cmp(price[1], D('0')) <= 0) continue
    const net = mul(price[1], WALLET)
    const game = o.game
    const cost = o.cost
    const ratio = cost && cmp(cost, D('0')) > 0 ? div(net, cost) : null
    if (!quote && (ratio === null || cmp(ratio, D('1')) <= 0)) continue
    const entry: RankedTarget = {
      ...o,
      ...a,
      audit: a,
      net,
      gross: price[0],
      ratio,
      instant: quote,
      reference: !quote
    }
    let group = grouped.get(game.appid)
    if (!group) {
      group = new Map()
      grouped.set(game.appid, group)
    }
    group.set(name, entry)
  }
  const score = (o: RankedTarget): Dec => (quote ? o.net : (o.ratio as Dec))
  const needle = term.toLowerCase()
  const result: RankedGame[] = []
  for (const items of grouped.values()) {
    const ranked = [...items.values()].sort((x, y) => cmp(score(y), score(x)))
    const matches = ranked.filter(o => `${o.game.appid} ${o.game.title} ${o.item.name}`.toLowerCase().includes(needle))
    if (matches.length === 0) continue
    const first = matches[0] as RankedTarget
    const threshold = mul(D('5'), WALLET)
    const rest = ranked.filter(o => o !== first && (quote || cmp(o.net, threshold) >= 0))
    result.push({ ...first, targets: [first, ...rest] })
  }
  result.sort((x, y) => cmp(score(y), score(x)))
  return result
}
