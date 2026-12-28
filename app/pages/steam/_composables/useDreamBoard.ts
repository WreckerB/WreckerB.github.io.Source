/**
 * 「合卡追梦榜」数据层：
 * 读取榜单与报价，在浏览器端完成
 * 参考榜生成（ranking）→ 实时报价重算（reprice）→ 排序（order）。
 * 计算时间统一取快照内的 generated / quotes.now，保证结果可复现。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ranking } from '../_lib/annualRules'
import { order } from '../_lib/boardMetrics'
import { buildDetailView, buildRowViews, buildMoreModel } from '../_lib/boardDisplay'
import type { DetailView, MoreModel, RowView } from '../_lib/boardDisplay'
import { reprice } from '../_lib/currentRank'
import { display } from '../_lib/itemLabels'
import { consumeArtRetries, loadBackgroundSupplement, markArtBroken, nextArtRetryAt } from '../_lib/steamArt'
import { loadSnapshotFromGzip } from '../_lib/snapshot'
import type { NetBook, RankedGame, RankedTarget } from '../_lib/snapshot'

export const MODE_COLUMNS = [4, 5, 7] as const
export type ModeColumn = (typeof MODE_COLUMNS)[number]

export const SEARCH_DEBOUNCE = 180

interface QuotesFile {
  now?: number
  books?: Record<string, unknown>
}

function toBooks(raw: Record<string, unknown> | undefined): Record<string, NetBook> {
  const out: Record<string, NetBook> = {}
  if (!raw) return out
  for (const [key, value] of Object.entries(raw)) {
    if (Array.isArray(value) && value.length === 4 && typeof value[0] === 'number') {
      out[key] = value as unknown as NetBook
    }
  }
  return out
}

export function useDreamBoard() {
  const { t, locale } = useI18n()
  const en = computed(() => locale.value === 'en-US')
  const config = useRuntimeConfig()
  const feedBase = (config.public.dreamFeedBase as string | undefined) || ''

  /** 数据状态 */
  const loading = ref(true)

  /** 筛选与展示状态 */
  const term = ref('')
  const appliedTerm = ref('')
  const column = ref<ModeColumn>(4)
  const saleSide = ref(0)

  /** 结果 */
  const rows = ref<RankedGame[]>([])
  const generated = ref(0)
  const now = ref(0)
  const current = ref<string | null>(null)
  const slot = ref(0)
  /** 配图状态（回退清单补齐 / 失败冷却到期）变化时递增，驱动视图重算 */
  const artTick = ref(0)
  let artTimer: ReturnType<typeof setTimeout> | undefined

  function scheduleArtRefresh() {
    if (artTimer) clearTimeout(artTimer)
    const at = nextArtRetryAt()
    if (!at) return
    artTimer = setTimeout(() => {
      if (consumeArtRetries()) artTick.value++
      scheduleArtRefresh()
    }, Math.max(1000, at - Date.now()))
  }

  function ensureArt(keys: string[]) {
    void loadBackgroundSupplement(keys).then(() => {
      artTick.value++
      scheduleArtRefresh()
    })
  }

  function reportArtBroken(key: string) {
    markArtBroken(key)
    artTick.value++
    scheduleArtRefresh()
  }

  let baseGames: RankedGame[] | null = null
  let books: Record<string, NetBook> = {}
  let pricedSide = -1
  let pricedCache: RankedGame[] | null = null
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  function feedUrl(name: string, bust: boolean): string {
    const base = feedBase.endsWith('/') ? feedBase.slice(0, -1) : feedBase
    return `${base}/${name}${bust ? `?t=${Date.now()}` : ''}`
  }

  async function fetchData(bust: boolean) {
    if (!feedBase) throw new Error('未配置数据源')
    const [snapRes, quotesRes] = await Promise.all([
      fetch(feedUrl('rankings.json.gz', bust), { cache: 'no-store' }),
      fetch(feedUrl('quotes.json', bust), { cache: 'no-store' })
    ])
    if (!snapRes.ok || !quotesRes.ok) throw new Error('快照请求失败')
    const [snapBuf, quotesRaw] = await Promise.all([snapRes.arrayBuffer(), quotesRes.json() as Promise<QuotesFile>])
    const snap = await loadSnapshotFromGzip(snapBuf)
    const quotesNow = typeof quotesRaw.now === 'number' ? quotesRaw.now : snap.generated
    const ranked = ranking(snap.options, snap.evidence, snap.generated, false, '')
    return { generated: snap.generated, now: quotesNow, books: toBooks(quotesRaw.books), baseGames: ranked }
  }

  function pricedFor(side: number): RankedGame[] {
    if (!baseGames) return []
    if (!pricedCache || pricedSide !== side) {
      try {
        pricedCache = reprice(baseGames, books, {}, now.value, side)
      } catch {
        pricedCache = []
      }
      pricedSide = side
    }
    return pricedCache
  }

  /**
   * 按当前搜索词、排序模式与买卖策略重算榜单。
   * keepSelection=false 时（切换排序/买卖侧/搜索）重置到第一名、第一个目标。
   */
  function recompute(keepSelection: boolean) {
    const prevKey = keepSelection && current.value !== null ? String(current.value) : null
    let prevItem: string | null = null
    if (keepSelection && current.value !== null) {
      const prevRow = rows.value.find(o => String(o.game.appid) === String(current.value))
      const prevTarget = prevRow?.targets[slot.value]
      if (prevTarget) prevItem = prevTarget.item.market_hash_name
    }
    if (!baseGames) {
      rows.value = []
      current.value = null
      slot.value = 0
      return
    }
    const all = pricedFor(saleSide.value)
    const needle = appliedTerm.value
    const filtered = needle
      ? all.filter(o => {
          if (`${o.game.appid} ${o.game.title}`.toLowerCase().includes(needle)) return true
          return o.targets.some(target => display(target.item).toLowerCase().includes(needle))
        })
      : all
    const sorted = order(filtered.map(o => ({ ...o })), column.value, true)
    rows.value = sorted
    if (sorted.length === 0) {
      current.value = null
      slot.value = 0
      return
    }
    let active = sorted[0] as RankedGame
    if (prevKey !== null) {
      const found = sorted.find(o => String(o.game.appid) === prevKey)
      if (found) active = found
    }
    current.value = String(active.game.appid)
    let nextSlot = 0
    if (prevItem !== null) {
      const idx = active.targets.findIndex(target => target.item.market_hash_name === prevItem)
      if (idx >= 0) nextSlot = idx
    }
    slot.value = nextSlot
  }

  async function refresh(bust: boolean) {
    try {
      const data = await fetchData(bust)
      baseGames = data.baseGames
      books = data.books
      now.value = data.now
      generated.value = data.generated
      pricedCache = null
      pricedSide = -1
      recompute(true)
    } catch {
      // 获取失败时保持空态，待下次打开页面再尝试
    } finally {
      loading.value = false
    }
  }

  function selectGame(appid: string | number) {
    current.value = String(appid)
    slot.value = 0
  }

  function selectTarget(appid: string | number, index: number) {
    current.value = String(appid)
    slot.value = index
  }

  /** 若共享报价比条目自带的 net_book 更新则覆盖 */
  function pricedItem(target: RankedTarget): RankedTarget {
    const book = books[target.item.market_hash_name]
    if (book && book[0] > (target.net_book ? target.net_book[0] : 0)) {
      return { ...target, net_book: book }
    }
    return target
  }

  watch(term, value => {
    if (searchTimer) clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      appliedTerm.value = value.trim().toLowerCase()
      recompute(false)
    }, SEARCH_DEBOUNCE)
  })

  watch(column, () => recompute(false))
  watch(saleSide, () => recompute(false))

  onMounted(() => {
    void refresh(false)
  })

  onBeforeUnmount(() => {
    if (searchTimer) clearTimeout(searchTimer)
    if (artTimer) clearTimeout(artTimer)
  })

  /* ---------- 派生视图 ---------- */

  const currentRow = computed<RankedGame | null>(() => {
    if (current.value === null) return null
    return rows.value.find(o => String(o.game.appid) === String(current.value)) ?? null
  })

  const currentTarget = computed<RankedTarget | null>(() => {
    const row = currentRow.value
    if (!row) return null
    return row.targets[Math.min(slot.value, row.targets.length - 1)] ?? null
  })

  const rowViews = computed<RowView[]>(() => {
    void artTick.value
    return buildRowViews(rows.value, { now: now.value, column: column.value, en: en.value })
  })

  watch(rows, list => {
    if (list.length === 0) return
    const keys: string[] = []
    for (const row of list) {
      for (const target of row.targets) keys.push(target.item.market_hash_name)
    }
    ensureArt(keys)
  })

  const detail = computed<DetailView | null>(() => {
    const row = currentRow.value
    const target = currentTarget.value
    if (!row || !target) return null
    return buildDetailView(row, pricedItem(target), {
      now: now.value,
      saleSide: saleSide.value,
      en: en.value,
      tr: t
    })
  })

  const moreModel = computed<MoreModel | null>(() => {
    const row = currentRow.value
    if (!row) return null
    return buildMoreModel(row, {
      now: now.value,
      generated: generated.value,
      saleSide: saleSide.value,
      en: en.value,
      tr: t,
      priced: pricedItem,
      source: true
    })
  })

  /** 空态提示 key 与是否加载中 */
  const emptyMessage = computed<'term' | 'loading' | 'none' | null>(() => {
    if (rows.value.length > 0) return null
    if (appliedTerm.value || term.value.trim()) return 'term'
    if (loading.value) return 'loading'
    return 'none'
  })

  return {
    loading,
    term,
    column,
    saleSide,
    rows,
    generated,
    now,
    current,
    slot,
    currentRow,
    currentTarget,
    rowViews,
    detail,
    moreModel,
    emptyMessage,
    selectGame,
    selectTarget,
    reportArtBroken,
    pricedItem
  }
}

export type DreamBoard = ReturnType<typeof useDreamBoard>
