/** 追梦榜单界面层文本与视图模型。 */
import { D, abs, add, decFromInt, div, fmt, isNeg, isZero, mul, toBigIntTrunc, toIntegralValue } from './decimal'
import type { Dec } from './decimal'
import { RISK, change, lines, metric, summary } from './boardMetrics'
import { bidValue, payoutTextLocalized, proceeds } from './clientQuotes'
import type { QuoteRecord } from './clientQuotes'
import { TIERS, chanceText, identify, label, odds } from './dreamMarket'
import { display, shortName, steamMarketUrl } from './itemLabels'
import { WALLET } from './snapshot'
import type { GameInfo, ItemInfo, RankedGame, RankedTarget } from './snapshot'
import { artFor, artPending } from './steamArt'
import type { ArtTarget } from './steamArt'

export type Translate = (key: string, params?: Record<string, string | number>) => string

/** 北京时间（UTC+8）的 MM-DD HH:MM */
export function cnDateTime(seconds: number): string {
  const d = new Date((seconds + 8 * 3600) * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

export function costText(cost: Dec | null | undefined, en: boolean): string {
  if (cost === null || cost === undefined) return en ? 'Pending' : '待核验'
  return '¥' + fmt(div(cost, WALLET), '.2f')
}

export function ratioText(ratio: Dec | null | undefined): string {
  return ratio ? fmt(ratio, '.2f') + '×' : '—'
}

function rawField(t: RankedTarget, key: string): unknown {
  return (t as unknown as Record<string, unknown>)[key]
}

export function volumeText(t: RankedTarget): string {
  const prefix = rawField(t, 'month_only') ? '' : rawField(t, 'bounded') ? '≥' : ''
  return prefix + String(t.volumes[2])
}

export type Tone = 'rare' | 'uncommon' | 'common'

function tierOf(o: { game: GameInfo; item: ItemInfo }): 'common' | 'uncommon' | 'rare' | null {
  const entry = identify(o)
  if (!entry) return null
  const tier = entry[1]
  return (TIERS as string[]).includes(tier) ? (tier as 'common' | 'uncommon' | 'rare') : null
}

export function qualityTone(o: { game: GameInfo; item: ItemInfo }): Tone {
  const tier = tierOf(o)
  return tier === 'rare' ? 'rare' : tier === 'uncommon' ? 'uncommon' : 'common'
}

export function qualityLabel(o: { game: GameInfo; item: ItemInfo }, en: boolean): string {
  if (!en) return label(o)
  const entry = identify(o)
  const kind = (entry ? entry[0] : o.item.kind) === 'background' ? 'Background' : 'Emoticon'
  const tier = tierOf(o)
  const quality = tier ? { common: 'Common', uncommon: 'Uncommon', rare: 'Rare' }[tier] : 'Unknown tier'
  return `${quality} ${kind}`
}

export function chanceCompact(t: RankedTarget, en: boolean): string {
  const p = odds(t)
  if (p) return fmt(p[0], '.2%')
  const raw = chanceText(t, true)
  if (!en) return raw
  if (raw === '缺品质') return 'No tier'
  if (raw === '待核目录') return 'Pending'
  return raw
}

export function chanceFull(t: RankedTarget, en: boolean, tr?: Translate): string {
  if (!en) return chanceText(t, false)
  const raw = chanceText(t, false)
  const unknown = /^估计抽中 (.+?)（(\d+) 件品质未知）$/.exec(raw)
  if (unknown) {
    return tr
      ? tr('pages.steam.dream.more.chanceUnknown', { span: unknown[1] ?? '', count: unknown[2] ?? '' })
      : `Estimated hit ${unknown[1] ?? ''} (${unknown[2] ?? ''} items with unknown tier)`
  }
  if (raw.startsWith('估计抽中 ')) {
    const p = raw.slice('估计抽中 '.length)
    return tr ? tr('pages.steam.dream.more.chancePlain', { p }) : `Estimated hit ${p}`
  }
  if (raw === '目标品质未知') return tr ? tr('pages.steam.dream.more.chanceNoTier') : 'Target tier unknown'
  if (raw === '同类产物资料不全') return tr ? tr('pages.steam.dream.more.chanceIncomplete') : 'Drop info incomplete'
  return raw
}

export function changeLocalized(fen: number, en: boolean): string {
  if (!en) return change(fen)
  if (!fen) return 'Even'
  const label = fen > 0 ? 'Gain ¥' : 'Lose ¥'
  return label + (Math.abs(fen) / 100).toFixed(2)
}

/** 风险列文案（当前只开放 column=7 盈亏比例；8/9/10 保留通用实现） */
export function riskDisplay(o: RankedGame, column: number, en: boolean): string {
  const v = metric(o, column)
  if (v === null || v === undefined) return en ? 'Pending' : '待核验'
  if (column === 7) {
    const d = v as Dec
    return isZero(d) ? fmt(d, '.2%') : fmt(d, '+.2%')
  }
  if (column === 10) {
    const n = v as number
    return n === 0 ? (en ? 'Even' : '持平') : fmt(div(decFromInt(n), decFromInt(100)), '+.2f') + (en ? ' CNY' : ' 元')
  }
  return fmt(v as Dec, '.2%')
}

export function linesLocalized(o: RankedGame, en: boolean): string[] {
  if (!en) return lines(o)
  const result: string[] = []
  if (o.chance) {
    const [hit, five, both] = o.chance
    result.push(`Hit chance ${fmt(hit, '.2%')}    chance within 5 crafts ${fmt(five, '.2%')}`)
    if (!isZero(both)) result.push(`Background and emoticon both hit ${fmt(both, '.2%')}`)
  }
  const s = summary(o)
  if (!s) return [...result, 'Drop info is incomplete; profit estimate unavailable.']
  if (o.cost && !isZero(o.cost)) {
    const cost = div(o.cost, WALLET)
    const profit = div(D(s.profit as number), decFromInt(100))
    result.push(
      `Average payout ¥${fmt(add(cost, profit), '.2f')} − set cost ¥${fmt(cost, '.2f')} = average profit ${
        isNeg(profit) ? `-¥${fmt(abs(profit), '.2f')}` : `¥${fmt(profit, '+.2f')}`
      }`
    )
    result.push(`Profit ratio ${riskDisplay(o, 7, true)} (average profit ÷ set cost, including misses)`)
  }
  if (s.basis === 'partial') result.push(`Conservative estimate: ${s.missing} unpriced item(s) counted as ¥0.`)
  if (s.basis === 'thin') result.push('Includes low-volume items, estimated from reference prices.')
  if (s.miss_mean !== null && s.miss_mean !== undefined) {
    result.push(`When no target is hit, the two drops sell for ¥${(s.miss_mean / 100).toFixed(2)} on average`)
  }
  result.push(
    `Lowest pair sells for ¥${((s.minimum as number) / 100).toFixed(2)}    max loss ¥${((s.max_loss as number) / 100).toFixed(2)}`
  )
  result.push(
    `Average per craft ${changeLocalized(s.profit as number, true)}    single-craft break-even ${((s.recover as number) / 10000).toFixed(2)}%    5-craft break-even ${((s.recover5 as number) / 10000).toFixed(2)}%`
  )
  return result
}

export interface CellView {
  text: string
  age?: string
  size: 'lg' | 'md' | 'sm'
  muted?: boolean
  accent?: boolean
}

export interface TargetView {
  key: string
  name: string
  short: string
  steamUrl: string
  badge: string
  tone: Tone
  /** 产物配图：缺图 / 冷却中为 null */
  art: ArtTarget | null
  /** 在所属排名的预览列表中的下标，用于点击预览时定位当前图 */
  previewIndex: number
  /** 正在等待回退清单补齐（暂不渲染图片） */
  artPending: boolean
  cost: CellView
  instant: CellView
  listed: CellView
  ratio: CellView
  chance: CellView
  /** null 表示当前风险列下该目标行不显示最后一列 */
  last: CellView | null
  risk?: string
  riskNote?: string
}

export interface RowView {
  appid: number
  title: string
  /** 游戏在 SteamCardExchange 的卡牌页 */
  exchangeUrl: string
  anyHit: string | null
  targets: TargetView[]
  /** 该排名内所有可用配图地址，供 el-image 预览切换 */
  previews: string[]
}

interface RowCtx {
  now: number
  column: number
  en: boolean
}

function noteForBasis(basis: string, en: boolean): string {
  if (basis === 'thin') return en ? 'Low-volume estimate' : '含低销量估价'
  if (basis === 'partial') return en ? 'Unpriced as ¥0' : '缺价按零'
  return en ? 'Based on sales' : '按成交估算'
}

export function buildRowViews(rows: RankedGame[], ctx: RowCtx): RowView[] {
  const { now, column, en } = ctx
  const riskColumn = RISK.has(column)
  return rows.map(o => {
    const anyHit = o.targets.length > 1 && o.chance ? fmt(o.chance[0], '.2%') : null
    const craft = summary(o)
    const targets = o.targets.map((t, slot): TargetView => {
      const prob = odds(t)
      const key = t.item.market_hash_name
      const [buy, sell] = proceeds(t, undefined, now)
      const [buyText, buyAge] = payoutTextLocalized(buy, now, en ? 'Check bid' : '查求购', en)
      const [sellText, sellAge] = payoutTextLocalized(sell, now, en ? 'Check ask' : '查挂价', en)
      let instantText = buyText
      let listedText = sellText
      const book = t.net_book
      if (book && 0 <= now - book[0] && now - book[0] < 3600) {
        if (!buy) instantText = en ? 'No bid' : '无买单'
        if (!sell) listedText = en ? 'No ask' : '无挂单'
      }
      const quoteCell = (text: string, age: string): CellView => {
        const isPrice = /^≈?¥/.test(text)
        if (!isPrice) return { text, age, size: 'md', muted: true }
        const valueLength = text.replace(/^≈/, '').length
        return {
          text,
          age,
          size: valueLength > 7 ? 'md' : 'lg',
          muted: false
        }
      }
      const ratioValue = ratioText(t.ratio)
      const chanceValue = prob ? fmt(prob[0], '.2%') : chanceCompact(t, en)
      const costValue = costText(t.cost, en)
      let last: CellView | null = null
      let risk: string | undefined
      let riskNote: string | undefined
      if (riskColumn) {
        if (slot === 0) {
          risk = riskDisplay(o, column, en)
          if (craft) riskNote = noteForBasis(craft.basis, en)
          last = { text: '', size: 'lg' }
        }
      } else {
        const volumeValue = volumeText(t)
        const volumeSmall = slot !== 0 && volumeValue.length > 7
        last = { text: volumeValue, size: volumeSmall ? 'md' : 'lg', muted: volumeSmall }
      }
      const kind = t.item.kind
      return {
        key,
        name: display(t.item),
        short: shortName(display(t.item)),
        steamUrl: steamMarketUrl(key),
        badge: qualityLabel(t, en),
        tone: qualityTone(t),
        art: artFor(key, kind),
        previewIndex: -1,
        artPending: artPending(key, kind),
        cost: { text: costValue, size: costValue.length > 7 ? 'md' : 'lg', muted: costValue.length > 7 },
        instant: quoteCell(instantText, buyAge),
        listed: quoteCell(listedText, sellAge),
        ratio: { text: ratioValue, size: ratioValue.length > 7 ? 'md' : 'lg', accent: true },
        chance: { text: chanceValue, size: chanceValue.length > 7 ? 'md' : 'lg', muted: chanceValue.length > 7 },
        last,
        risk,
        riskNote
      }
    })
    const previews: string[] = []
    for (const target of targets) {
      if (!target.art) continue
      target.previewIndex = previews.length
      previews.push(target.art.full)
    }
    return {
      appid: o.game.appid,
      title: o.game.title,
      exchangeUrl: `https://www.steamcardexchange.net/index.php?gamepage-appid-${o.game.appid}`,
      anyHit,
      targets,
      previews
    }
  })
}

export interface DetailCtx {
  now: number
  saleSide: number
  en: boolean
  tr: Translate
}

export interface DetailView {
  name: string
  buyResult: string
  sellResult: string
  quoteStatus: string
  avg: string | null
  five: string | null
  pending: boolean
}

export function buildDetailView(o: RankedGame, t: RankedTarget, ctx: DetailCtx): DetailView {
  const { now, saleSide, en, tr } = ctx
  const name = shortName(display(t.item))
  const [buy, sell] = proceeds(t, undefined, now)
  const record = saleSide === 0 ? buy : sell
  let quoteStatus: string
  if (record) {
    const age = payoutTextLocalized(record, now, '', en)[1]
    quoteStatus = tr('pages.steam.dream.detail.quoteAge', { age })
  } else {
    quoteStatus = tr(saleSide === 0 ? 'pages.steam.dream.detail.noBuyQuote' : 'pages.steam.dream.detail.noSellQuote')
  }
  const costFen = t.cost
    ? Number(toBigIntTrunc(toIntegralValue(div(mul(t.cost, decFromInt(100)), WALLET), 'half-even')))
    : 0
  const result = (r: QuoteRecord | null): string =>
    r ? changeLocalized(r.cents - costFen, en) : tr('pages.steam.dream.detail.pending')
  const s = summary(o)
  let avg: string | null = null
  let five: string | null = null
  if (s) {
    const res = changeLocalized(s.profit as number, en)
    avg = tr(saleSide === 0 ? 'pages.steam.dream.detail.avgInstant' : 'pages.steam.dream.detail.avgListed', { res })
    const caption = tr(
      s.basis === 'partial'
        ? 'pages.steam.dream.detail.basisPartial'
        : s.basis === 'thin'
          ? 'pages.steam.dream.detail.basisThin'
          : 'pages.steam.dream.detail.basisTraded'
    )
    five = tr('pages.steam.dream.detail.fiveRecover', {
      pct: ((s.recover5 as number) / 10000).toFixed(1),
      caption
    })
  }
  return {
    name,
    buyResult: result(buy),
    sellResult: result(sell),
    quoteStatus,
    avg,
    five,
    pending: !s
  }
}

export interface MoreCtx {
  now: number
  generated: number
  saleSide: number
  en: boolean
  tr: Translate
  priced: (t: RankedTarget) => RankedTarget
  source: boolean
}

export interface MoreModel {
  title: string
  body: string
  credit: boolean
}

function ruleText(rule: unknown, en: boolean, tr: Translate): string {
  const s = typeof rule === 'string' ? rule : ''
  if (!en) return s
  if (s === '高价跨度大，只计价格较低的一半，向下取整') return tr('pages.steam.dream.more.ruleWide')
  if (s === '去掉最高一件') return tr('pages.steam.dream.more.ruleDropTop')
  return s
}

export function buildMoreModel(o: RankedGame, ctx: MoreCtx): MoreModel {
  const { now, generated, saleSide, en, tr, priced, source } = ctx
  const out: string[] = []
  out.push(
    tr(saleSide === 0 ? 'pages.steam.dream.more.sideInstant' : 'pages.steam.dream.more.sideListed') +
      tr('pages.steam.dream.more.sideHint')
  )
  out.push(linesLocalized(o, en).join('\n') + '\n\n')
  out.push(tr('pages.steam.dream.more.notes'))
  if (generated) {
    out.push(tr('pages.steam.dream.more.baseGenerated', { time: cnDateTime(generated) }) + '\n')
  }
  for (const base of o.targets) {
    const t = priced(base)
    out.push(shortName(display(t.item)) + ' · ' + qualityLabel(t, en) + '\n')
    const bid = bidValue(t as unknown as Parameters<typeof bidValue>[0], now)
    const [buy, sell] = proceeds(t, undefined, now)
    const sides: [string, QuoteRecord | null][] = [
      [tr('pages.steam.dream.more.sideInstantLabel'), buy],
      [tr('pages.steam.dream.more.sideListedLabel'), sell]
    ]
    for (const [side, record] of sides) {
      const [text] = payoutTextLocalized(record, now, tr('pages.steam.dream.more.noRecentQuote'), en)
      const sampled = record ? cnDateTime(record.stamp) : ''
      out.push(`${side}  ${text}  ${sampled}\n`)
    }
    out.push(tr('pages.steam.dream.more.askNote'))
    if (!t.net_book) {
      out.push(tr('pages.steam.dream.more.bidLine', { bid: bid ?? tr('pages.steam.dream.more.noData') }))
    }
    const monthEnd = rawField(t, 'month_end')
    if (monthEnd) {
      out.push(tr('pages.steam.dream.more.monthEnd') + ' ' + cnDateTime(Number(monthEnd)) + '\n')
    }
    const askChecked = rawField(t, 'ask_checked')
    if (askChecked) {
      out.push(tr('pages.steam.dream.more.askChecked') + ' ' + cnDateTime(Number(askChecked)) + '\n')
    }
    const [a, b, c] = t.volumes
    const raw = rawField(t, 'raw')
    if (rawField(t, 'all_time')) {
      out.push(
        tr('pages.steam.dream.more.allTime', {
          raw: String(raw ?? ''),
          c: String(c),
          recent: String(rawField(t, 'recent_qty') ?? ''),
          rule: ruleText(rawField(t, 'rule'), en, tr)
        })
      )
    } else if (rawField(t, 'bounded')) {
      const through = rawField(t, 'through')
      const periods = rawField(t, 'periods')
      const basis = through
        ? tr('pages.steam.dream.more.through', { through: String(through) })
        : tr('pages.steam.dream.more.periods', { periods: String(periods ?? '') })
      out.push(
        tr('pages.steam.dream.more.bounded', {
          basis,
          a: String(a ?? ''),
          b: String(b ?? ''),
          c: String(c)
        })
      )
    } else if (rawField(t, 'month_only')) {
      out.push(tr('pages.steam.dream.more.monthOnly', { raw: String(raw ?? ''), a: String(a ?? '') }))
    } else {
      out.push(
        tr('pages.steam.dream.more.normal', {
          raw: String(raw ?? ''),
          a: String(a ?? ''),
          b: String(b ?? ''),
          c: String(c),
          last: String(rawField(t, 'last') ?? '')
        })
      )
    }
    const p = odds(t)
    if (!p) {
      out.push(chanceFull(t, en, tr) + '\n')
    } else {
      out.push(
        tr('pages.steam.dream.more.oddsModel', {
          label: qualityLabel(t, en),
          total: fmt(mul(p[0], D(p[2])), '.2%'),
          count: p[2],
          single: fmt(p[0], '.2%')
        })
      )
    }
    out.push('\n')
  }
  out.push(tr('pages.steam.dream.more.longNote'))
  // 数据来源署名
  const showCredit = source
  return {
    title: tr('pages.steam.dream.more.title', { name: o.game.title }),
    body: out.join(''),
    credit: showCredit
  }
}
