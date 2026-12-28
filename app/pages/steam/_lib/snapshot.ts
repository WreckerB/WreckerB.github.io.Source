/** 共享榜单快照解析与校验。 */
import { cmp, D } from './decimal'
import type { Dec } from './decimal'

export const WALLET = D('0.8')
export const DAY = 86400


export type Tier = 'common' | 'uncommon' | 'rare'
export type ItemKind = 'background' | 'emoticon'

export interface GameInfo {
  appid: number
  title: string
  rarity: Record<string, [ItemKind, string]>
  badge_reward_counts: Partial<Record<ItemKind, number>>
}

export interface ItemInfo {
  name: string
  market_hash_name: string
  kind: ItemKind
  directory_name?: string
}

export interface Option {
  game: GameInfo
  item: ItemInfo
  cost: Dec | null
}

export type PricePair = [Dec, Dec]

export interface NetBook {
  0: number
  1: number | null
  2: number | null
  3: boolean
  length: 4
}

export interface AuditInfo {
  history: string
  volumes: [number | null, number | null, number]
  raw?: number
  bounded?: boolean | null
  month_only?: boolean | null
  all_time?: boolean | null
  rule?: string | null
  recent_qty?: number | null
  estimate?: PricePair | null
  bid?: PricePair | null
  depth?: number
  stamp?: number | null
  checked_day?: string | null
  other_fen?: Record<string, number>
  craft_summary?: CraftSummary | null
  net_book?: NetBook
  [key: string]: unknown
}

export interface CraftSummary {
  basis: 'traded' | 'thin' | 'partial'
  missing: number
  profit?: number
  miss_mean?: number | null
  minimum?: number
  max_loss?: number
  recover?: number
  recover5?: number
  [key: string]: unknown
}

export interface Evidence {
  craft: Record<string, unknown>
  coverage: Record<string, number> | null
  audits: Record<string, AuditInfo>
}

export interface RankedTarget {
  game: GameInfo
  item: ItemInfo
  cost: Dec | null
  audit: AuditInfo
  volumes: [number | null, number | null, number]
  raw?: number
  bounded?: boolean | null
  month_only?: boolean | null
  all_time?: boolean | null
  rule?: string | null
  recent_qty?: number | null
  estimate?: PricePair | null
  net: Dec
  gross: Dec
  ratio: Dec | null
  instant: boolean
  reference: boolean
  other_fen?: Record<string, number>
  craft_summary?: CraftSummary | null
  net_book?: NetBook
  // 由 reprice/order 追加
  net_model?: Dec
  model_net?: Dec
  side?: number
  prices?: Record<string, number>
  chance?: [Dec, Dec, Dec] | null
  craft_summary_orig?: CraftSummary | null
}

export interface RankedGame extends RankedTarget {
  targets: RankedTarget[]
}

export interface Snapshot {
  generated: number
  options: Option[]
  evidence: Evidence
  coverage: Record<string, number> | null
}

const LIMIT = 32 * 1024 * 1024

function isInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v)
}

/** 校验已解压的 JSON 文本 */
export function parseSnapshot(text: string): Snapshot {
  if (text.length > LIMIT) throw new Error('文件太大')
  const data = JSON.parse(text) as Record<string, any>
  if (data.schema !== 1) throw new Error('快照版本或时间异常')
  const generated = data.generated
  if (typeof generated !== 'number' || !(0 < generated && generated <= Date.now() / 1000 + 180)) {
    throw new Error('快照版本或时间异常')
  }
  const craft = data.craft ?? {}
  if (craft === null || typeof craft !== 'object' || Array.isArray(craft)) {
    throw new Error('合卡分析格式错误')
  }
  const coverage = data.coverage ?? null
  if (coverage) {
    for (const k of ['games', 'with_products', 'costs', 'products', 'matched', 'qualified']) {
      if (!coverage[k]) throw new Error('目录统计错误')
    }
  }
  const options: Option[] = []
  const audits: Record<string, AuditInfo> = {}
  const rows = data.rows as Record<string, any>[]
  for (const row of rows) {
    const key = row.key as string
    const aid = parseInt(String(key).split('-')[0] ?? '0', 10)
    if (key in audits) throw new Error(key)
    if (row.kind !== 'background' && row.kind !== 'emoticon') throw new Error(key)
    if (typeof row.title !== 'string') throw new Error(key)
    const a = row.audit as AuditInfo
    if ('net_book' in a && a.net_book !== undefined && a.net_book !== null) {
      const book = a.net_book as unknown
      if (!Array.isArray(book) || book.length !== 4 || !isInt(book[0]) || !(0 < book[0] && book[0] <= Date.now() / 1000 + 180) || typeof book[3] !== 'boolean') {
        throw new Error('买卖到手价格式错误')
      }
      if (!book[1] && !book[2]) throw new Error('买卖到手价格式错误')
    }
    parseIsoDate(a.history)
    if ('checked_day' in a && a.checked_day) parseIsoDate(a.checked_day)
    if (a.stamp) {
      const ts = parseIsoDateTime(a.stamp)
      if (ts === null) throw new Error('时间缺少时区')
      a.stamp = ts
    }
    const v = a.volumes
    if (!Array.isArray(v) || v.length !== 3 || !isInt(v[2]) || v[2] < 20 || v[2] > (a.raw ?? NaN)) {
      throw new Error('成交量错误')
    }
    if (a.all_time) {
      // 全历史统计：volumes 必须是 [None, None, N]，且带有 rule / estimate / recent_qty
      if (v[0] !== null || v[1] !== null || !a.rule) throw new Error('全历史统计错误')
      if (!a.estimate || !a.recent_qty || a.recent_qty < 4) throw new Error('全历史统计错误')
    } else {
      // 普通统计：三个元素都必须是整数且非递减
      const allInt = v.every((x: unknown) => isInt(x))
      if (!allInt || !(0 <= (v[0] as number) && (v[0] as number) <= (v[1] as number) && (v[1] as number) <= v[2])) {
        throw new Error('成交量错误')
      }
    }
    for (const field of ['bid', 'estimate'] as const) {
      if (!a[field]) continue
      const raw = a[field] as unknown as [string | Dec, string | Dec]
      const gross = typeof raw[0] === 'string' ? D(raw[0]) : (raw[0] as Dec)
      const net = typeof raw[1] === 'string' ? D(raw[1]) : (raw[1] as Dec)
      const zero = D('0')
      const max = D('10000')
      // 0 <= net <= gross <= 10000
      if (!(cmp(net, zero) >= 0 && cmp(net, gross) <= 0 && cmp(gross, max) <= 0)) {
        throw new Error('价格错误')
      }
      a[field] = [gross, net]
    }
    if (a.bid && !((a.depth ?? 0) >= 1 && a.stamp)) throw new Error('缺买单')
    const game: GameInfo = {
      appid: aid,
      title: row.title,
      rarity: row.rarity,
      badge_reward_counts: row.counts
    }
    const item: ItemInfo = {
      name: String(key).split('-').slice(1).join('-'),
      market_hash_name: key,
      kind: row.kind
    }
    const cost = row.cost ? D(String(row.cost)) : null
    const option: Option = { game, item, cost }
    if (cost !== null) {
      const zero = D('0')
      const max = D('1000000')
      if (!(cmp(cost, zero) > 0 && cmp(cost, max) < 0)) throw new Error('套价错误')
    }
    options.push(option)
    audits[key] = a
  }
  return { generated, options, evidence: { craft, coverage, audits }, coverage }
}

function parseIsoDate(v: unknown): number {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('日期错误: ' + String(v))
  const parts = v.split('-').map(Number)
  const dt = Date.UTC(parts[0] ?? 0, (parts[1] ?? 1) - 1, parts[2] ?? 1)
  if (Number.isNaN(dt)) throw new Error('日期错误: ' + v)
  return dt
}

/** 解析带时区的 ISO 日期时间，返回 epoch 毫秒；无时区返回 null */
function parseIsoDateTime(v: unknown): number | null {
  if (typeof v !== 'string') return null
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?$/.exec(v)
  if (!m) return null
  if (!m[3]) return null
  const tz = m[3] === 'Z' ? 'Z' : m[3].replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')
  const t = Date.parse(`${m[1]}T${m[2]}${tz}`)
  return Number.isNaN(t) ? null : t
}

/** 浏览器端：解压 gzip 字节并校验（已解压的 JSON 也接受，兼容服务器自动解压） */
export async function loadSnapshotFromGzip(buf: ArrayBuffer): Promise<Snapshot> {
  if (buf.byteLength > LIMIT) throw new Error('文件太大')
  const bytes = new Uint8Array(buf)
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    return parseSnapshot(new TextDecoder('utf-8').decode(bytes))
  }
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > LIMIT) throw new Error('文件太大')
    chunks.push(value)
  }
  const all = new Uint8Array(total)
  let off = 0
  for (const c of chunks) {
    all.set(c, off)
    off += c.byteLength
  }
  const text = new TextDecoder('utf-8').decode(all)
  return parseSnapshot(text)
}
