/**
 * 合卡到手价模型。
 * 概率与组合统计在 BigInt 上精确计算，最终比率用 Decimal（28 位）计算。
 */
import { D, add, decFromInt, div, mul, powInt, sub } from './decimal'
import type { Dec } from './decimal'
import { WEIGHTS, TIERS } from './dreamMarket'
import type { ItemKind, Tier } from './snapshot'

export type RarityMap = Record<string, [ItemKind, string]>

function gcd(a: bigint, b: bigint): bigint {
  while (b) {
    const t = a % b
    a = b
    b = t
  }
  return a
}

function lcm(a: bigint, b: bigint): bigint {
  return (a / gcd(a, b)) * b
}

/** 按品质权重把同类产物折算成整数权重；资料不完整返回 null */
export function distribution(rarity: RarityMap, counts: Partial<Record<ItemKind, number>>, kind: ItemKind): Record<string, number> | null {
  const items: Record<string, string> = {}
  for (const [k, v] of Object.entries(rarity)) {
    if (v[0] === kind) items[k] = v[1]
  }
  const names = Object.keys(items)
  if (names.length === 0 || names.length !== counts[kind]) return null
  const freq = new Map<string, bigint>()
  for (const t of Object.values(items)) {
    if (!TIERS.includes(t as Tier)) return null
    freq.set(t, (freq.get(t) ?? 0n) + 1n)
  }
  let scale = 1n
  for (const f of freq.values()) scale = lcm(scale, f)
  const out: Record<string, number> = {}
  for (const k of names) {
    const tier = items[k] ?? ''
    const idx = TIERS.indexOf(tier as Tier)
    const f = freq.get(tier) ?? 1n
    out[k] = (WEIGHTS[kind][idx] ?? 0) * Number(scale / f)
  }
  return out
}

/** 多次抽样后总权重 < limit 的分布（BigInt 精确）；状态数超过上限返回 null */
export function below(dist: Record<string, number>, limit: number, n: number): Map<number, bigint> | null {
  let states = new Map<number, bigint>([[0, 1n]])
  for (let i = 0; i < n; i++) {
    const nxt = new Map<number, bigint>()
    for (const [value, weight] of Object.entries(dist)) {
      const v = Number(value)
      for (const [previous, count] of states) {
        const s = previous + v
        if (s < limit) nxt.set(s, (nxt.get(s) ?? 0n) + BigInt(weight) * count)
      }
    }
    if (nxt.size > 25000) return null
    states = nxt
  }
  return states
}

function bisectLeft(keys: number[], target: number): number {
  let lo = 0
  let hi = keys.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if ((keys[mid] ?? 0) < target) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** 合 n 次至少回本一次的概率（1 - 全部亏本），Decimal；规模超限返回 null */
export function recover(a: Record<string, number>, b: Record<string, number>, cost: number, n: number): Dec | null {
  if (!(cost > 0)) return null
  // 规模保护：分布条目过多或成本（分）超过 10000 元时不精确计算
  if (Object.keys(a).length + Object.keys(b).length > 150 || cost > 1000000) return null
  const limit = cost * n
  const left = below(a, limit, n)
  const right = below(b, limit, n)
  if (!left || !right) return null
  const keys = [...right.keys()].sort((x, y) => x - y)
  const cumulative: bigint[] = [0n]
  for (const k of keys) cumulative.push((cumulative[cumulative.length - 1] ?? 0n) + (right.get(k) ?? 0n))
  let fail = 0n
  for (const [v, w] of left) {
    const idx = bisectLeft(keys, limit - v)
    fail += BigInt(w) * (cumulative[idx] ?? 0n)
  }
  let totalA = 0n
  for (const w of Object.values(a)) totalA += BigInt(w)
  let totalB = 0n
  for (const w of Object.values(b)) totalB += BigInt(w)
  const denom = powInt(mul(decFromInt(totalA), decFromInt(totalB)), n)
  return sub(D('1'), div(decFromInt(fail), denom))
}

export interface ModelStats {
  minimum?: number
  profit?: Dec
  miss_mean?: Dec | null
  max_loss?: number
  recover?: Dec | null
  recover5?: Dec | null
  mean?: Dec
  return_rate?: Dec
}

export interface ModelResult extends ModelStats {
  status: string
  missing?: string[]
  hit?: Dec
  both?: Dec
  miss?: Dec
  hit5?: Dec
  target_odds?: Record<string, Dec>
  zero_case?: ModelStats
  lowest_pair?: string[]
}

/** 追梦模型：给定游戏品质目录、目标物品、各产物到手价（分）与套成本（分） */
export function model(rarity: RarityMap, counts: Partial<Record<ItemKind, number>>, net: Record<string, number | null | undefined>, targets: string[], cost: number): ModelResult {
  const slots = (['background', 'emoticon'] as ItemKind[]).map(k => distribution(rarity, counts, k))
  if (!(cost > 0) || targets.length === 0 || !targets.every(t => t in rarity)) {
    throw new Error('目标或成本错误')
  }
  if (slots.some(s => s === null) || Object.values(rarity).some(v => !(v[0] in WEIGHTS))) {
    const known = slots.filter((s): s is Record<string, number> => s !== null)
    const out: ModelResult = { status: '目录或品质不完整', both: D('0') }
    if (targets.every(k => known.some(s => k in s))) {
      const chances: Record<string, Dec> = {}
      for (const s of known) {
        let sum = 0
        for (const w of Object.values(s)) sum += w
        for (const k of targets) {
          if (k in s) chances[k] = div(D(s[k] ?? 0), decFromInt(sum))
        }
      }
      let p = D('0')
      for (const v of Object.values(chances)) p = add(p, v)
      out.target_odds = chances
      out.hit = p
      out.miss = sub(D('1'), p)
      out.hit5 = sub(D('1'), powInt(sub(D('1'), p), 5))
      out.both = D('0')
    }
    return out
  }
  const [a, b] = slots as [Record<string, number>, Record<string, number>]
  const hist: Record<string, number>[] = []
  for (const slot of [a, b]) {
    const h: Record<string, number> = {}
    for (const [k, w] of Object.entries(slot)) {
      const value = net[k]
      if (value !== undefined && value !== null) {
        if (!Number.isInteger(value) || value < 0) throw new Error('产物价格错误')
      }
      const bucket = value || 0
      h[bucket] = (h[bucket] ?? 0) + w
    }
    hist.push(h)
  }
  const missing = Object.keys(rarity).filter(k => net[k] === undefined || net[k] === null)
  let sumA = 0
  for (const w of Object.values(a)) sumA += w
  let sumB = 0
  for (const w of Object.values(b)) sumB += w
  const total = sumA * sumB
  let gross = 0
  let hits = 0
  let miss = 0
  let both = 0
  const targetSet = new Set(targets)
  for (const [k, i] of Object.entries(a)) {
    for (const [j, w] of Object.entries(b)) {
      const amount = (net[k] || 0) + (net[j] || 0)
      gross += amount * i * w
      if (targetSet.has(k) || targetSet.has(j)) hits += i * w
      else miss += amount * i * w
      if (targetSet.has(k) && targetSet.has(j)) both += i * w
    }
  }
  const p = div(decFromInt(hits), decFromInt(total))
  const low = [a, b].map(slot => {
    let best: string | null = null
    let bestVal = Infinity
    for (const key of Object.keys(slot)) {
      const v = net[key] || 0
      if (v < bestVal) {
        bestVal = v
        best = key
      }
    }
    return best as string
  })
  const minimum = hist.reduce((acc, h) => {
    let m = Infinity
    for (const k of Object.keys(h)) m = Math.min(m, Number(k))
    return acc + (m === Infinity ? 0 : m)
  }, 0)
  const mean = div(decFromInt(gross), decFromInt(total))
  const missMean = total > hits ? div(decFromInt(miss), decFromInt(total - hits)) : null
  const scenario: ModelStats = {
    minimum,
    mean,
    miss_mean: missMean
  }
  const rec1 = recover(hist[0] as Record<string, number>, hist[1] as Record<string, number>, cost, 1)
  const rec5 = recover(hist[0] as Record<string, number>, hist[1] as Record<string, number>, cost, 5)
  if (rec1 !== null) scenario.recover = rec1
  if (rec5 !== null) scenario.recover5 = rec5
  scenario.profit = sub(mean, decFromInt(cost))
  scenario.max_loss = Math.max(0, cost - minimum)
  scenario.return_rate = div(mean, decFromInt(cost))
  const target_odds: Record<string, Dec> = {}
  for (const k of targets) {
    const s = k in a ? a : b
    let sum = 0
    for (const w of Object.values(s)) sum += w
    target_odds[k] = div(decFromInt((a[k] ?? 0) + (b[k] ?? 0)), decFromInt(sum))
  }
  const out: ModelResult = {
    status: missing.length ? '缺价' : '完整',
    missing,
    hit: p,
    both: div(decFromInt(both), decFromInt(total)),
    miss: sub(D('1'), p),
    hit5: sub(D('1'), powInt(sub(D('1'), p), 5)),
    target_odds
  }
  if (missing.length) out.zero_case = scenario
  else {
    Object.assign(out, scenario)
    out.lowest_pair = low
  }
  return out
}
