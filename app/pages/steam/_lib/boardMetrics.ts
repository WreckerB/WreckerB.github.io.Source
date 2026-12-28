/** 榜单指标与文案。 */
import { D, abs, add, cmp, decFromInt, div, fmt, isNeg, mul, powInt, sub } from './decimal'
import type { Dec } from './decimal'
import { odds } from './dreamMarket'
import { WALLET } from './snapshot'
import type { CraftSummary, RankedGame, RankedTarget } from './snapshot'

export const MODES: Record<number, string> = {
  4: '一发入魂 · 回本倍数',
  5: '容易出货 · 任中一件',
  7: '少亏一点 · 盈亏比例',
  8: '单次回本',
  9: '五次回本',
  10: '平均盈亏'
}
export const RISK = new Set([7, 8, 9, 10])

export type Chance = [Dec, Dec, Dec]

/** 任一目标缺少品质资料则返回 null；否则返回 (至少中一次, 5 次至少中一次, 同时命中) */
export function chances(targets: RankedTarget[]): Chance | null {
  const rates: Record<string, Dec> = { background: D('0'), emoticon: D('0') }
  for (const t of targets) {
    const p = odds(t)
    if (!p) return null
    rates[t.item.kind] = add(rates[t.item.kind] ?? D('0'), p[0])
  }
  const one = D('1')
  const [a, b] = Object.values(rates).map(v => (cmp(v, one) < 0 ? v : one)) as [Dec, Dec]
  const miss = mul(sub(one, a), sub(one, b))
  return [sub(one, miss), sub(one, powInt(miss, 5)), mul(a, b)]
}

/** 校验 craft_summary 是否为合法字典；不合法返回 null */
export function summary(o: { craft_summary?: CraftSummary | null }): CraftSummary | null {
  const s = o.craft_summary
  if (!s || typeof s !== 'object') return null
  if (!['traded', 'thin', 'partial'].includes(s.basis)) return null
  for (const k of ['recover', 'recover5', 'minimum', 'max_loss', 'missing', 'profit', 'miss_mean'] as const) {
    const v = (s as Record<string, unknown>)[k]
    if (k === 'miss_mean' && v === null) continue
    if (typeof v !== 'number' || !Number.isInteger(v)) return null
    const lower = k === 'profit' ? -100000000 : 0
    const upper = k.startsWith('recover') ? 1000000 : 100000000
    if (!(lower <= v && v <= upper)) return null
  }
  return s
}

export type MetricValue = Dec | number | string | null

export function metric(o: RankedGame, column: number): MetricValue {
  if (column === 5) return o.chance ? o.chance[0] : null
  if (RISK.has(column)) {
    const s = summary(o)
    if (!s) return null
    if (column === 7) {
      if (o.cost && cmp(o.cost, D('0')) > 0) {
        return div(mul(D(s.profit as number), WALLET), mul(decFromInt(100), o.cost))
      }
      return null
    }
    if (column === 10) return s.profit as number
    return div(D(s[column === 8 ? 'recover' : 'recover5'] as number), decFromInt(1000000))
  }
  if (column === 6) return o.volumes[2]
  const key = ({ 2: 'cost', 3: 'net', 4: 'ratio' } as Record<number, 'cost' | 'net' | 'ratio'>)[column]
  if (!key) return null
  return (o[key] ?? null) as MetricValue
}

export function riskText(o: RankedGame, column: number): string {
  const v = metric(o, column)
  if (v === null || v === undefined) return '待核验'
  if (column === 10) {
    const n = v as number
    if (n !== 0) return fmt(div(decFromInt(n), decFromInt(100)), '+.2f') + ' 元'
    return '持平'
  }
  if (column === 7) {
    const d = v as Dec
    if (cmp(d, D('0')) !== 0) return fmt(d, '+.2%')
    return fmt(d, '.2%')
  }
  return fmt(v as Dec, '.2%')
}

/** 仅按 value 比较的数值（用于排序，保持稳定） */
export function compareMetric(a: MetricValue, b: MetricValue): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (a instanceof Object && b instanceof Object && 'int' in a && 'int' in b) return cmp(a as Dec, b as Dec)
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0
  return 0
}

/** 主指标相同时的确定性次级排序：倍数降序、成交量降序、成本升序、AppID 升序 */
function tieBreak(a: RankedGame, b: RankedGame): number {
  const ar = a.ratio ?? null
  const br = b.ratio ?? null
  if (ar && br) {
    const c = cmp(ar, br)
    if (c !== 0) return -c
  } else if (ar || br) {
    return ar ? -1 : 1
  }
  const av = a.volumes?.[2] ?? 0
  const bv = b.volumes?.[2] ?? 0
  if (av !== bv) return bv - av
  const ac = a.cost ?? null
  const bc = b.cost ?? null
  if (ac && bc) {
    const c = cmp(ac, bc)
    if (c !== 0) return c
  } else if (ac || bc) {
    return ac ? -1 : 1
  }
  return a.game.appid - b.game.appid
}

export function order(rows: RankedGame[], column: number, descending = true): RankedGame[] {
  for (const o of rows) o.chance = chances(o.targets)
  const known: { value: MetricValue; o: RankedGame }[] = []
  const unknown: RankedGame[] = []
  for (const o of rows) {
    const value = metric(o, column)
    if (value === null || value === undefined) unknown.push(o)
    else known.push({ value, o })
  }
  known.sort((x, y) => {
    const c = compareMetric(x.value, y.value)
    if (c !== 0) return descending ? -c : c
    return tieBreak(x.o, y.o)
  })
  return [...known.map(k => k.o), ...unknown]
}

export function change(fen: number): string {
  if (!fen) return '持平'
  const label = fen > 0 ? '赚' : '亏'
  return label + ' ¥' + (Math.abs(fen) / 100).toFixed(2)
}

export function lines(o: RankedGame): string[] {
  const result: string[] = []
  if (o.chance) {
    const [hit, five, both] = o.chance
    result.push(`单次命中 ${fmt(hit, '.2%')}    合 5 次至少中一次 ${fmt(five, '.2%')}`)
    if (cmp(both, D('0')) !== 0) result.push(`背景和表情同时命中 ${fmt(both, '.2%')}`)
  }
  const s = summary(o)
  if (!s) return [...result, '两件产物的资料不全，暂不估算盈亏。']
  if (o.cost && cmp(o.cost, D('0')) !== 0) {
    const cost = div(o.cost, WALLET)
    const profit = div(D(s.profit as number), decFromInt(100))
    result.push(
      `平均到手 ¥${fmt(add(cost, profit), '.2f')} − 每套 ¥${fmt(cost, '.2f')} ＝ 平均盈亏 ${
        isNeg(profit) ? `-¥${fmt(abs(profit), '.2f')}` : `¥${fmt(profit, '+.2f')}`
      }`
    )
    result.push(`盈亏比例 ${riskText(o, 7)}（平均盈亏 ÷ 每套成本，已计入没抽中的情况）`)
  }
  if (s.basis === 'partial') result.push(`保守估算，${s.missing} 件缺价产物按 ¥0 计。`)
  if (s.basis === 'thin') result.push('包含成交较少的产物，按参考价估算。')
  if (s.miss_mean !== null && s.miss_mean !== undefined) {
    result.push(`没中目标时，两件平均能卖回 ¥${(s.miss_mean / 100).toFixed(2)}`)
  }
  result.push(`最低组合卖回 ¥${((s.minimum as number) / 100).toFixed(2)}    最多亏 ¥${((s.max_loss as number) / 100).toFixed(2)}`)
  result.push(
    `平均每次${change(s.profit as number)}    单次回本 ${((s.recover as number) / 10000).toFixed(2)}%    合 5 次总回本 ${((s.recover5 as number) / 10000).toFixed(2)}%`
  )
  return result
}
