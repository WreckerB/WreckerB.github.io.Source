/**
 * 通过 Steam 社区公开徽章页读取账号已合成的游戏徽章。
 * Steam 官方接口没有开放跨域，静态站点不能直接请求，
 * 因此统一交给可配置的跨域中转前缀转发目标页面地址。
 */

export type SteamBadgeErrorCode = 'invalid' | 'notFound' | 'private' | 'network'

export interface SteamBadgeLookup {
  /** 用户原始输入（用于回填输入框） */
  query: string
  /** 徽章页上的昵称 */
  name: string
  /** 个人资料主页地址 */
  profileUrl: string
  /** 游戏徽章已满级（合成 5 套，无法继续合成）的 appid */
  appIds: number[]
  fetchedAt: number
}

export class SteamBadgeError extends Error {
  code: SteamBadgeErrorCode

  constructor(code: SteamBadgeErrorCode) {
    super(code)
    this.name = 'SteamBadgeError'
    this.code = code
  }
}

interface SteamTarget {
  profileUrl: string
  badgesUrl: string
}

const PROFILE_BASE = 'https://steamcommunity.com'
const STEAM_ID64_OFFSET = 76561197960265728n
const PAGE_SIZE = 150
const MAX_PAGES = 40
const PAGE_TIMEOUT = 25000
/** 普通游戏卡牌徽章最多合成 5 套（满级 5 级） */
const MAX_BADGE_LEVEL = 5

const accountIdToId64 = (accountId: bigint): string => (STEAM_ID64_OFFSET + accountId).toString()

/** 支持 SteamID64、好友代码（账号 ID）、SteamID2/3、自定义 ID 与个人资料链接 */
export function parseSteamTarget(input: string): SteamTarget | null {
  const text = input.trim()
  if (!text) return null

  const fromId64 = (id: string): SteamTarget => ({
    profileUrl: `${PROFILE_BASE}/profiles/${id}`,
    badgesUrl: `${PROFILE_BASE}/profiles/${id}/badges/`
  })
  const fromVanity = (vanity: string): SteamTarget | null => {
    if (!/^[A-Za-z0-9_.-]{1,64}$/.test(vanity)) return null
    const part = encodeURIComponent(vanity)
    return {
      profileUrl: `${PROFILE_BASE}/id/${part}`,
      badgesUrl: `${PROFILE_BASE}/id/${part}/badges/`
    }
  }

  // 完整链接或省略协议的 steamcommunity.com/...
  let urlText = text
  if (/^(?:www\.)?steamcommunity\.com\//i.test(urlText)) urlText = 'https://' + urlText
  try {
    const url = new URL(urlText)
    if (/(?:^|\.)steamcommunity\.com$/i.test(url.hostname)) {
      const profile = /^\/profiles\/(\d{17})(?:\/|$)/.exec(url.pathname)
      if (profile) return fromId64(profile[1] as string)
      const vanity = /^\/id\/([^/]+)(?:\/|$)/.exec(url.pathname)
      if (vanity) {
        try {
          return fromVanity(decodeURIComponent(vanity[1] as string))
        } catch {
          return null
        }
      }
    }
  } catch {
    // 不是链接，继续按 ID 解析
  }

  if (/^\d{17}$/.test(text)) return fromId64(text)
  // Steam 好友代码即账号 ID
  if (/^\d{1,10}$/.test(text)) return fromId64(accountIdToId64(BigInt(text)))

  const id2 = /^STEAM_[0-5]:([01]):(\d+)$/i.exec(text)
  if (id2) {
    const accountId = BigInt(id2[2] as string) * 2n + BigInt(id2[1] as string)
    return fromId64(accountIdToId64(accountId))
  }
  const id3 = /^\[U:1:(\d+)\]$/i.exec(text)
  if (id3) return fromId64(accountIdToId64(BigInt(id3[1] as string)))

  return fromVanity(text)
}

function buildProxyUrl(proxyBase: string, targetUrl: string): string {
  const base = proxyBase.endsWith('/') ? proxyBase : proxyBase + '/'
  return base + targetUrl
}

async function fetchHtml(url: string): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PAGE_TIMEOUT)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      credentials: 'omit',
      cache: 'no-store',
      headers: { Accept: 'text/html' }
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.text()
  } finally {
    clearTimeout(timer)
  }
}

interface ParsedBadgePage {
  appIds: number[]
  name: string
  profileUrl: string
  pages: number
}

/** 从徽章行读取等级；兼容 "Level 5" 与中文 "5 级" 两种 Steam 文案 */
function badgeLevelOf(row: Element): number | null {
  const description = row.querySelector('.badge_info_description')
  if (!description) return null
  const text = Array.from(description.children)
    .filter(
      el =>
        !el.classList.contains('badge_info_title') &&
        !el.classList.contains('badge_info_unlocked')
    )
    .map(el => el.textContent ?? '')
    .join(' ')
  const match = /(?:level|lvl|lv)\.?\s*(\d+)|(\d+)\s*[级級]/i.exec(text)
  if (!match) return null
  const level = Number(match[1] ?? match[2])
  return Number.isFinite(level) ? level : null
}

function parseBadgePage(html: string): ParsedBadgePage {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const bodyText = doc.body?.textContent ?? ''

  if (/could not be found|no such profile/i.test(bodyText)) throw new SteamBadgeError('notFound')
  // 私密资料页文案会随浏览器语言本地化，优先看稳定的 DOM 标记
  if (
    doc.body?.classList.contains('private_profile') ||
    doc.querySelector('.profile_private_info') ||
    /profile is private|profile is not public|this profile is private|此个人资料是私密的/i.test(bodyText)
  ) {
    throw new SteamBadgeError('private')
  }

  const appIds = new Set<number>()
  for (const row of Array.from(doc.querySelectorAll('.badge_row'))) {
    const href = row.querySelector('a.badge_row_overlay')?.getAttribute('href') ?? ''
    const match = /\/gamecards\/(\d+)\/?(?:\?.*)?$/.exec(href)
    if (!match) continue
    // 徽章页也会列出尚未合成的游戏；已合成的行带有解锁时间
    if (!row.querySelector('.badge_info_unlocked')) continue
    // 只排除已经合成满 5 套的徽章，未满级仍可继续合成的游戏保留
    const level = badgeLevelOf(row)
    if (level === null || level < MAX_BADGE_LEVEL) continue
    appIds.add(Number(match[1]))
  }

  const nameLink = doc.querySelector('.profile_small_header_name a')
  const name = (nameLink?.textContent ?? '').trim()
  const profileUrl = nameLink?.getAttribute('href') ?? ''

  let pages = 1
  const totalMatch = /Showing\s+\d+\s*-\s*\d+\s+of\s+([\d,]+)\s+badges/i.exec(bodyText)
  if (totalMatch) {
    const total = parseInt((totalMatch[1] as string).replace(/,/g, ''), 10)
    if (Number.isFinite(total) && total > PAGE_SIZE) pages = Math.ceil(total / PAGE_SIZE)
  }
  for (const link of Array.from(doc.querySelectorAll('.pagelink'))) {
    const pm = /[?&]p=(\d+)/.exec(link.getAttribute('href') ?? '')
    if (pm) pages = Math.max(pages, Number(pm[1]))
  }

  return { appIds: Array.from(appIds), name, profileUrl, pages: Math.min(pages, MAX_PAGES) }
}

export async function fetchSteamBadges(input: string, proxyBase: string): Promise<SteamBadgeLookup> {
  const target = parseSteamTarget(input)
  if (!target) throw new SteamBadgeError('invalid')

  const loadPage = async (page: number): Promise<string> => {
    const url = new URL(target.badgesUrl)
    url.searchParams.set('l', 'english')
    if (page > 1) url.searchParams.set('p', String(page))
    url.searchParams.set('_', String(Date.now()))
    try {
      return await fetchHtml(buildProxyUrl(proxyBase, url.toString()))
    } catch {
      throw new SteamBadgeError('network')
    }
  }

  const firstPage = parseBadgePage(await loadPage(1))
  const all = new Set<number>(firstPage.appIds)

  if (firstPage.pages > 1) {
    const rest = await Promise.all(
      Array.from({ length: firstPage.pages - 1 }, (_, i) => loadPage(i + 2))
    )
    for (const html of rest) {
      for (const appid of parseBadgePage(html).appIds) all.add(appid)
    }
  }

  return {
    query: input.trim(),
    name: firstPage.name || input.trim(),
    profileUrl: firstPage.profileUrl || target.profileUrl,
    appIds: Array.from(all).sort((a, b) => a - b),
    fetchedAt: Date.now()
  }
}
