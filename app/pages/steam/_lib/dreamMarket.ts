/** 掉落品质与概率估算。 */
import { D, div, fmt, mul } from './decimal'
import type { Dec } from './decimal'
import type { GameInfo, ItemInfo, ItemKind, Option, Tier } from './snapshot'
import { WALLET } from './snapshot'

export { WALLET }
export const WEIGHTS: Record<ItemKind, [number, number, number]> = {
  background: [6609, 2264, 1146],
  emoticon: [7299, 1865, 855]
}
export const TIERS: Tier[] = ['common', 'uncommon', 'rare']
export const LABELS = ['普通', '罕见', '稀有']

export function canonical(key: string): string {
  return key.replace(/ \((?:Profile Background|Emoticon)\)$/, '')
}

export function identify(o: { game: GameInfo; item: ItemInfo }): [ItemKind, string] | null {
  const item = o.item
  const key = (item as ItemInfo & { directory_name?: string }).directory_name || item.market_hash_name
  if (!key) return null
  const catalog = o.game?.rarity ?? {}
  const entry = catalog[key] ?? catalog[canonical(key)]
  if (!entry) return null
  return [entry[0], entry[1]]
}

/** 返还 (probability, tier 中文标签, 同类数量)；资料不全返回 null */
export function odds(o: { game: GameInfo; item: ItemInfo; cost?: Dec | null }): [Dec, string, number] | null {
  const entry = identify(o)
  if (!entry) return null
  const [kind, tier] = entry
  const game = o.game
  const counts: Record<string, number> = {}
  for (const v of Object.values(game.rarity ?? {})) {
    if (v[0] === kind) counts[v[1]] = (counts[v[1]] ?? 0) + 1
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  if (total !== (game.badge_reward_counts ?? {})[kind]) return null
  if (!Object.keys(counts).every(k => (TIERS as string[]).includes(k))) return null
  const index = TIERS.indexOf(tier as Tier)
  if (index < 0) return null
  const weights = WEIGHTS[kind]
  const count = counts[tier] ?? 0
  let presentWeight = 0
  TIERS.forEach((name, i) => {
    if (counts[name]) presentWeight += weights[i] ?? 0
  })
  const p = div(div(D(weights[index] ?? 0), D(presentWeight)), D(count))
  return [p, LABELS[index] ?? '', count]
}

export function chanceText(o: { game: GameInfo; item: ItemInfo }, compact = false): string {
  const result = odds(o)
  if (result) {
    if (compact) return fmt(result[0], '.1%')
    return '估计抽中 ' + fmt(result[0], '.2%')
  }
  const entry = identify(o)
  if (!entry || !TIERS.includes(entry[1] as Tier)) {
    return compact ? '缺品质' : '目标品质未知'
  }
  const [kind, tier] = entry
  const game = o.game
  const counts: Record<string, number> = {}
  for (const v of Object.values(game.rarity ?? {})) {
    if (v[0] === kind) counts[v[1]] = (counts[v[1]] ?? 0) + 1
  }
  const unknown = counts['unknown'] ?? 0
  if (unknown && TIERS.every(x => counts[x]) && Object.values(counts).reduce((a, b) => a + b, 0) === (game.badge_reward_counts ?? {})[kind]) {
    const weights = WEIGHTS[kind]
    const count = counts[tier] ?? 0
    const weight = div(D(weights[TIERS.indexOf(tier as Tier)] ?? 0), D(weights.reduce((a, b) => a + b, 0)))
    const span = fmt(div(weight, D(count + unknown)), '.1%') + '–' + fmt(div(weight, D(count)), '.1%')
    if (compact) return span
    return `估计抽中 ${span}（${unknown} 件品质未知）`
  }
  return compact ? '待核目录' : '同类产物资料不全'
}

export function label(o: { game: GameInfo; item: ItemInfo }): string {
  const item = o.item
  const entry = identify(o)
  const [kind, tier] = entry ?? [item.kind, null]
  const quality = tier && TIERS.includes(tier as Tier) ? LABELS[TIERS.indexOf(tier as Tier)] : '品质待查'
  const suffix = ({ background: '背景', emoticon: '表情' } as Record<string, string>)[kind] ?? ''
  return quality + suffix
}

export function gameOf(o: Option): GameInfo {
  return o.game
}
