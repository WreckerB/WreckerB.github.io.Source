/** 全局背景：默认关闭，开启后从多个二次元图源取一张壁纸，任一图源失联则自动换下一个 */

const BG_STORAGE_KEY = 'wrecker-bg'
const BG_SRC_KEY = 'wrecker-bg-src'
const HTML_CLASS = 'bg-art'

/**
 * 横屏图源：桌面优先取横版壁纸，顺序会被打乱以分散各站点的压力。
 * 都是免费公共接口，不保证长期可用，因此保留多个来源互为备份。
 */
const LANDSCAPE_SOURCES = [
  // LoliApi 电脑横图，多为 2048×1152 的插画
  'https://www.loliapi.com/acg/pc/',
  // 栗次元 PC 横图
  'https://t.alcy.cc/pc',
  // 栗次元自适应图（桌面给横图、手机给竖图）
  'https://t.alcy.cc/ycy',
  // 栗次元萌版横图
  'https://t.alcy.cc/moe'
]

/** 竖屏图源：手机上换成竖版壁纸，避免横图被裁掉大半 */
const PORTRAIT_SOURCES = [
  'https://www.loliapi.com/acg/pe/',
  'https://t.alcy.cc/mp',
  'https://t.alcy.cc/moemp'
]

/** 动漫图源都没抽到时的兜底：通用壁纸站，风格偏二次元风景 */
const FALLBACK_SOURCES = ['https://api.paugram.com/wallpaper/?type=pc']

/** 单次请求的等待上限：超时即判定该图源不可用，直接换下一个 */
const ATTEMPT_TIMEOUT_MS = 5000
/** 整轮尝试的总预算：所有图源都失联时也要尽快收场，不能让遮罩一直挂着 */
const TOTAL_BUDGET_MS = 12000

/** 超过这个时长还没抽到图才显示遮罩，命中缓存时几乎瞬间完成，不必闪一下 */
const LOADING_DELAY_MS = 500
/** 遮罩一旦出现至少停留这么久，避免「刚出现就消失」的闪动 */
const LOADING_MIN_VISIBLE_MS = 320

function readStoredEnabled(): boolean {
  if (!import.meta.client) return false
  try {
    return localStorage.getItem(BG_STORAGE_KEY) === 'on'
  } catch {
    return false
  }
}

function readStoredSrc(): string {
  if (!import.meta.client) return ''
  try {
    return localStorage.getItem(BG_SRC_KEY) ?? ''
  } catch {
    return ''
  }
}

/**
 * 保存开关状态与图片地址。
 * 关闭时只把开关置为 off，图片地址要留着——下次打开先复原这张，
 * 只有用户主动「换一张」才抽新的，否则每次开关都在换图，观感上很跳。
 */
function savePref(enabled: boolean, src?: string) {
  if (!import.meta.client) return
  try {
    if (enabled) localStorage.setItem(BG_STORAGE_KEY, 'on')
    else localStorage.removeItem(BG_STORAGE_KEY)
    if (src) localStorage.setItem(BG_SRC_KEY, src)
  } catch {
    /* 本地缓存不可用时仅当前会话生效 */
  }
}

function sleep(ms: number) {
  return new Promise<void>(resolve => setTimeout(resolve, ms))
}

/** 超时即拒绝，避免某个图源挂住时整轮尝试一直等下去 */
function raceTimeout<T>(task: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms)
    task.then(
      value => {
        clearTimeout(timer)
        resolve(value)
      },
      error => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

/** 洗牌：每次开启都换一个起手图源，单个站点不可用时也只是多试一次 */
function shuffle(list: readonly string[]): string[] {
  const next = [...list]
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = next[i]!
    next[i] = next[j]!
    next[j] = tmp
  }
  return next
}

/** 按当前视口方向选图源，并让各站点轮流当第一顺位 */
function buildSources(): string[] {
  const portrait = window.matchMedia('(orientation: portrait)').matches
  const primary = portrait ? PORTRAIT_SOURCES : LANDSCAPE_SOURCES
  return [...shuffle(primary), ...FALLBACK_SOURCES]
}

/** 请求更小的图：按视口宽度与像素比估算目标宽度，图源支持就省流量（不支持也无害） */
function withTargetWidth(url: string): string {
  const width = Math.min(1920, Math.round(window.innerWidth * Math.min(window.devicePixelRatio || 1, 2)))
  const sep = url.includes('?') ? '&' : '?'
  // 顺带加一个随机参数，避免浏览器把同一接口的响应固定成同一张图
  return `${url}${sep}w=${width}&_=${Date.now()}`
}

/** <img> 探测：CSS 背景不受跨域限制，这里只关心图片能否真的解码出来 */
function decodeImage(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve()
    img.onerror = () => reject(new Error(`背景图加载失败：${url}`))
    img.src = url
  })
}

/**
 * 解析出可直接引用的图片地址。
 * 优先走 fetch 拿到重定向后的直链：该地址内容固定且能长缓存，刷新页面时不会重新抽图，
 * 也就不会出现「每次刷新背景都变」和闪烁；跨域头缺失时退回 <img> 探测。
 */
async function resolveImage(url: string): Promise<string> {
  try {
    const res = await fetch(url, { cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer' })
    const type = res.headers.get('content-type') ?? ''
    if (!res.ok || !type.startsWith('image/')) throw new Error('响应不是图片')
    // 读完正文让浏览器把图片落进 HTTP 缓存，随后 CSS 直接复用，不再重复下载
    await res.blob()
    return res.url || url
  } catch {
    await decodeImage(url)
    return url
  }
}

/** 依次尝试各图源，第一个成功的地址即为本轮背景 */
async function pickImage(): Promise<string> {
  const deadline = Date.now() + TOTAL_BUDGET_MS
  for (const source of buildSources()) {
    if (Date.now() >= deadline) break
    try {
      return await raceTimeout(resolveImage(withTargetWidth(source)), ATTEMPT_TIMEOUT_MS, '背景图加载超时')
    } catch {
      /* 这个图源不可用，换下一个，全程不需要用户感知 */
    }
  }
  throw new Error('所有背景图源都不可用')
}

/** 背景层由 CSS 变量驱动，类名负责切换 body 的半透明底色 */
function toCssUrl(url: string) {
  // 地址里可能带括号等字符，统一用引号包裹，避免 url() 被截断
  return `url("${url.replace(/"/g, '%22')}")`
}

function applyArt(url: string) {
  if (!import.meta.client) return
  const root = document.documentElement
  root.style.setProperty('--bg-art-url', toCssUrl(url))
  root.classList.add(HTML_CLASS)
}

/** 交叉淡化的时长，与 main.css 里 ::after 的 transition 保持一致 */
const SWAP_MS = 500
let fadeTimer: number | null = null
let cleanupTimer: number | null = null

/** 收起换图上层：先把过渡关掉再改状态，否则它会带着一张旧图慢慢淡出，反而更显眼 */
function resetSwapLayer() {
  if (!import.meta.client) return
  if (fadeTimer !== null) {
    window.clearTimeout(fadeTimer)
    fadeTimer = null
  }
  if (cleanupTimer !== null) {
    window.clearTimeout(cleanupTimer)
    cleanupTimer = null
  }
  const root = document.documentElement
  root.classList.add('bg-art-instant')
  root.classList.remove('bg-art-swap')
  root.style.removeProperty('--bg-art-next')
  // 读一次布局，让"关掉过渡"立刻落到 opacity 上，再恢复过渡能力
  void root.offsetWidth
  root.classList.remove('bg-art-instant')
}

/**
 * 预解码：把图片交给浏览器解码器。换图那一帧若还没有可用位图，
 * 背景会是空的，看起来就是一闪。
 */
async function ensureDecoded(url: string): Promise<void> {
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    if (typeof img.decode === 'function') await img.decode()
    else await decodeImage(url)
  } catch {
    /* 解码失败也照常往下走，CSS 背景自己会再取一次 */
  }
}

/**
 * 换图时的交叉淡化：新图先叠在上层（body::after）淡入，旧图仍在主背景（body::before）上，
 * 任何一帧都有完整画面，不需要盖全屏遮罩。
 *
 * 收尾顺序是关键：先把主背景换成新图，再让上层淡出。此时两层是同一张图，
 * 淡出过程完全看不见；等淡出结束才摘掉上层的图片地址，否则它只剩一层遮罩色，
 * 会在整屏上闪一块半透明白。
 */
function crossFadeArt(url: string) {
  if (!import.meta.client) return
  const root = document.documentElement
  const quoted = toCssUrl(url)

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce || typeof window.setTimeout !== 'function') {
    applyArt(url)
    return
  }

  resetSwapLayer()
  // 上层先以 opacity:0 拿到新图；强制一次样式重算，让浏览器先记住这个起点，
  // 随后再把透明度提到 1，过渡才会真的产生（不依赖 rAF，后台标签页也不会卡住）
  root.style.setProperty('--bg-art-next', quoted)
  void document.body.offsetWidth

  root.classList.add('bg-art-swap')
  fadeTimer = window.setTimeout(() => {
    fadeTimer = null
    // 先把主背景换成同一张图：此后两层完全重合，接下来的淡出看不出任何变化
    root.style.setProperty('--bg-art-url', quoted)
    root.classList.remove('bg-art-swap')
    // 等上层彻底透明后再摘地址，否则它只剩一层遮罩色，会在整屏闪一块半透明白
    cleanupTimer = window.setTimeout(() => {
      cleanupTimer = null
      root.style.removeProperty('--bg-art-next')
    }, SWAP_MS + 80)
  }, SWAP_MS)
}

function clearArt() {
  if (!import.meta.client) return
  resetSwapLayer()
  const root = document.documentElement
  root.classList.remove(HTML_CLASS)
  root.style.removeProperty('--bg-art-url')
}

export function useBackground() {
  const enabled = useState<boolean>('bg-enabled', () => false)
  const loading = useState<boolean>('bg-loading', () => false)
  const failed = useState<boolean>('bg-failed', () => false)
  /** 抽图进行中：遮罩延迟显示期间 loading 仍为 false，需要单独的锁防重复触发 */
  const busy = useState<boolean>('bg-busy', () => false)
  /** 换图中的状态，用来让「换一张」按钮转起来；和开启时的遮罩互不影响 */
  const refreshing = useState<boolean>('bg-refreshing', () => false)

  /**
   * 开启：优先复原上次记住的那张，没有记忆或地址已失效时才随机抽一张。
   * 复原命中 HTTP 缓存时几乎是瞬间完成，遮罩不会出现；只有真的要去网络取图，
   * 才会在超过 LOADING_DELAY_MS 后盖上遮罩，避免看到壁纸逐段跳变。
   */
  async function enable() {
    if (busy.value) return
    busy.value = true
    failed.value = false

    let shownAt = 0
    const showTimer = setTimeout(() => {
      shownAt = Date.now()
      loading.value = true
    }, LOADING_DELAY_MS)

    try {
      const remembered = readStoredSrc()
      if (remembered) {
        try {
          await raceTimeout(decodeImage(remembered), ATTEMPT_TIMEOUT_MS, '记忆的背景图已失效')
          applyArt(remembered)
          enabled.value = true
          savePref(true, remembered)
          return
        } catch {
          /* 图源删图或缓存被清，落到下面重新抽 */
        }
      }

      const url = await pickImage()
      applyArt(url)
      enabled.value = true
      savePref(true, url)
    } catch {
      clearArt()
      enabled.value = false
      failed.value = true
      savePref(false)
    } finally {
      clearTimeout(showTimer)
      // 遮罩已经出现但马上就抽完时，补足最小可见时长再收起
      if (shownAt) {
        const remain = LOADING_MIN_VISIBLE_MS - (Date.now() - shownAt)
        if (remain > 0) await sleep(remain)
      }
      loading.value = false
      busy.value = false
    }
  }

  /** 关闭：只摘掉画面与开关状态，图片地址留存给下次开启复原 */
  function disable() {
    clearArt()
    enabled.value = false
    failed.value = false
    refreshing.value = false
    savePref(false)
  }

  /**
   * 换一张：只在已开启时有效。不盖遮罩、不动开关，抽到新图后交叉淡化替换；
   * 失败就保留当前这张，返回 false 让调用方提示，用户最多只是"没换成功"。
   */
  async function refresh(): Promise<boolean> {
    if (!enabled.value || refreshing.value || busy.value) return false
    refreshing.value = true
    try {
      const url = await pickImage()
      // 先解码再切换：图片位图没准备好时切过去，会有一帧是空的
      await ensureDecoded(url)
      crossFadeArt(url)
      savePref(true, url)
      failed.value = false
      return true
    } catch {
      failed.value = true
      return false
    } finally {
      refreshing.value = false
    }
  }

  function setEnabled(next: boolean): Promise<void> {
    if (next) return enable()
    disable()
    return Promise.resolve()
  }

  /**
   * 页面加载时恢复上次的背景：类名与图片地址已由 nuxt.config 的首屏脚本挂上，
   * 这里只做一次可用性校验，地址失效（图源删图）时静默重抽一张。
   */
  function init() {
    if (!import.meta.client) return
    const on = readStoredEnabled()
    const src = readStoredSrc()
    if (!on && !src) return

    enabled.value = on
    if (!on) {
      clearArt()
      return
    }

    void (async () => {
      if (src) {
        try {
          await raceTimeout(decodeImage(src), ATTEMPT_TIMEOUT_MS, '缓存的背景图已失效')
          applyArt(src)
          return
        } catch {
          /* 继续往下重新抽图 */
        }
      }
      try {
        const url = await pickImage()
        applyArt(url)
        savePref(true, url)
      } catch {
        clearArt()
        enabled.value = false
        savePref(false)
      }
    })()
  }

  return { enabled, loading, failed, busy, refreshing, init, setEnabled, refresh }
}