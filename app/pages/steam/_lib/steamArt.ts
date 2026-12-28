/**
 * 产物配图解析：
 * - 背景：按 cdn.steam.tools 的 manifest + bg_images.json（校验 sha8）拉取并补齐；
 * - 表情：由 market_hash_name（appid-:name:）拼 economy/emoticon/<name>；
 * - 加载失败先换 community.akamai.steamstatic.com 再试，仍失败则冷却 15 分钟后重试。
 */
import { CDN } from './artRefs'
import type { ItemKind } from './snapshot'

const FALLBACK_CDN = 'https://community.akamai.steamstatic.com/economy/'
const BG_MANIFEST = 'https://cdn.steam.tools/manifest.json'
const BG_DATASET = 'data/bg_images.json'
const BG_PATH = /^(?:v\/[0-9a-f]+\/)?data\/bg_images\.json$/
const EMOTE_NAME = /^[A-Za-z0-9_-]{1,100}$/
const ICON_ID = /^[A-Za-z0-9_-]{16,600}$/
const RETRY_MS = 900_000
const BG_TTL_MS = 3600_000
const BG_LIMIT = 32 * 1024 * 1024

export interface ArtTarget {
  /** 列表缩略图（背景 360x220） */
  primary: string
  /** 预览原图（背景不带尺寸后缀，1920x1080；表情同为 18x18） */
  full: string
  fallback: string
}

interface FailState {
  primaryFailed: boolean
  fallbackFailed: boolean
  retryAt: number
}

/** 榜单键 -> 从 bg_images.json 补到的背景哈希（仅缓存内存） */
const bgSupplement: Record<string, string> = {}
let bgCheckedAt = 0
let bgLoading: Promise<void> | null = null
const failures: Record<string, FailState> = {}

/** 表情的 CDN 名称：market_hash_name 形如 appid-:name: */
function emoticonName(key: string): string {
  const dash = key.indexOf('-')
  if (dash < 0) return ''
  return key.slice(dash + 1).replace(/^:+|:+$/g, '')
}

function refForKey(key: string, kind: ItemKind): string {
  if (kind === 'emoticon') {
    const name = emoticonName(key)
    if (name && EMOTE_NAME.test(name)) return 'emoticon/' + name
    return ''
  }
  const extra = bgSupplement[key]
  if (extra && ICON_ID.test(extra)) return 'image/' + extra
  return ''
}

/** 当前应展示的图片地址；null 表示无可用图片（缺图 / 失败冷却中） */
export function artFor(key: string, kind: ItemKind): ArtTarget | null {
  const ref = refForKey(key, kind)
  if (!ref) return null
  const suffix = ref.startsWith('image/') ? '/360x220' : ''
  const primary = CDN + ref + suffix
  const full = CDN + ref
  const fallback = FALLBACK_CDN + ref + suffix
  const fail = failures[key]
  if (fail) {
    if (fail.primaryFailed && !fail.fallbackFailed) {
      return { primary: fallback, full: FALLBACK_CDN + ref, fallback: '' }
    }
    if (fail.fallbackFailed) {
      if (Date.now() < fail.retryAt) return null
      delete failures[key]
      return { primary, full, fallback }
    }
  }
  return { primary, full, fallback }
}

/** 是否在等待回退清单（界面显示「加载中…」） */
export function artPending(key: string, kind: ItemKind): boolean {
  if (refForKey(key, kind)) return false
  if (kind === 'emoticon') return false
  return bgCheckedAt === 0 && !failures[key]
}

/** 地址加载失败：先切备用域名，两次都失败则冷却 15 分钟 */
export function markArtBroken(key: string): void {
  const fail = failures[key] ?? { primaryFailed: false, fallbackFailed: false, retryAt: 0 }
  if (!fail.primaryFailed) {
    fail.primaryFailed = true
  } else if (!fail.fallbackFailed) {
    fail.fallbackFailed = true
    fail.retryAt = Date.now() + RETRY_MS
  } else {
    fail.retryAt = Date.now() + RETRY_MS
  }
  failures[key] = fail
}

/** 下一个冷却到期时间（毫秒），无失败项返回 0 */
export function nextArtRetryAt(): number {
  let min = 0
  for (const fail of Object.values(failures)) {
    if (fail.retryAt <= 0) continue
    if (min === 0 || fail.retryAt < min) min = fail.retryAt
  }
  return min
}

/** 消费到期重试：清掉冷却中的失败记录，返回是否发生变更 */
export function consumeArtRetries(): boolean {
  const now = Date.now()
  let changed = false
  for (const [key, fail] of Object.entries(failures)) {
    if (fail.retryAt > 0 && now >= fail.retryAt) {
      delete failures[key]
      changed = true
    }
  }
  return changed
}

/**
 * 拉取 cdn.steam.tools 的背景图片清单，补齐背景哈希。
 * 先核对 manifest 路径与 sha8 前 8 位，
 * 再按 `753/<key>`（URL 解码后）匹配榜单键。失败静默忽略。
 */
export function loadBackgroundSupplement(keys: string[]): Promise<void> {
  if (Date.now() - bgCheckedAt < BG_TTL_MS) return Promise.resolve()
  if (bgLoading) return bgLoading
  bgLoading = (async () => {
    try {
      const wanted: Record<string, string> = {}
      for (const key of keys) {
        if (!key) continue
        // 清单键为 753/<名称>；部分背景带 (Profile Background) 后缀，部分没有
        wanted['753/' + key] = key
        if (!key.endsWith(' (Profile Background)')) {
          wanted['753/' + key + ' (Profile Background)'] = key
        }
      }
      if (Object.keys(wanted).length === 0) {
        bgCheckedAt = Date.now()
        return
      }
      const metaRes = await fetch(BG_MANIFEST, { cache: 'default' })
      if (!metaRes.ok) return
      const meta = (await metaRes.json()) as { datasets?: Record<string, { path?: string; sha8?: string }> }
      const info = meta.datasets?.[BG_DATASET]
      if (typeof info?.path !== 'string' || !BG_PATH.test(info.path)) return
      if (typeof info.sha8 !== 'string' || !/^[0-9a-f]{8}$/.test(info.sha8)) return
      const res = await fetch('https://cdn.steam.tools/' + info.path, { cache: 'default' })
      if (!res.ok) return
      const buf = await res.arrayBuffer()
      if (buf.byteLength > BG_LIMIT) return
      const digest = await crypto.subtle.digest('SHA-256', buf)
      const hex = Array.from(new Uint8Array(digest))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 8)
      if (hex !== info.sha8) return
      const data = JSON.parse(new TextDecoder().decode(buf)) as Record<string, unknown>
      for (const [name, ref] of Object.entries(data)) {
        if (typeof ref !== 'string' || !ICON_ID.test(ref)) continue
        if (!name.startsWith('753/')) continue
        let decoded = name.slice(4)
        try {
          decoded = decodeURIComponent(decoded)
        } catch {
          decoded = name.slice(4)
        }
        const hit = wanted['753/' + decoded]
        if (hit) bgSupplement[hit] = ref
      }
    } catch {
      // 忽略：回退清单失败时界面显示占位
    } finally {
      bgCheckedAt = Date.now()
      bgLoading = null
    }
  })()
  return bgLoading
}
