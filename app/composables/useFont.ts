/** 字体偏好：默认关闭走系统字体，开启后中文用霞鹜文楷、英文用 Ropa Sans，统一加粗 */

const FONT_STORAGE_KEY = 'wrecker-font'
const LEGACY_WEIGHT_KEY = 'wrecker-font-weight'
const HTML_CLASS = 'font-fancy'

/** 字体资源自托管在 public/fonts 下，不依赖第三方 CDN；只保留加粗字重 */
const LXGW_BOLD_CSS = 'fonts/lxgw-wenkai-lite/lxgwwenkailite-bold.css'
const ROPA_LATIN = 'fonts/ropa-sans/files/ropa-sans-latin-400-normal.woff2'
const ROPA_LATIN_EXT = 'fonts/ropa-sans/files/ropa-sans-latin-ext-400-normal.woff2'

/** 与 @fontsource 分片一致的 unicode-range，浏览器只会下载实际用到的西文分片 */
const ROPA_LATIN_RANGE =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
const ROPA_LATIN_EXT_RANGE =
  'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'

/** 读取本地缓存的字体偏好 */
function readStoredEnabled(): boolean {
  if (!import.meta.client) return false
  try {
    return localStorage.getItem(FONT_STORAGE_KEY) === 'on'
  } catch {
    return false
  }
}

function savePref(enabled: boolean) {
  if (!import.meta.client) return
  try {
    if (enabled) localStorage.setItem(FONT_STORAGE_KEY, 'on')
    else localStorage.removeItem(FONT_STORAGE_KEY)
    // 旧版本的字重开关已取消，顺手清掉残留键
    localStorage.removeItem(LEGACY_WEIGHT_KEY)
  } catch {
    /* 本地缓存不可用时仅当前会话生效 */
  }
}

/** 超时即拒绝，避免样式请求悬挂时遮罩一直不消失 */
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

/** 超时即放行，用于字形下载：慢网络下也要让页面恢复可读 */
function raceSettle<T>(task: Promise<T>, ms: number): Promise<void> {
  return Promise.race([
    task.then(() => undefined, () => undefined),
    new Promise<void>(resolve => setTimeout(resolve, ms))
  ])
}

/** 注入字体样式表：同一地址只注入一次，重复开启时直接复用 */
function injectStylesheet(href: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const selector = `link[data-wrecker-font="${href}"]`
    const existing = document.querySelector<HTMLLinkElement>(selector)
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve()
        return
      }
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error(`字体样式加载失败：${href}`)), { once: true })
      return
    }

    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = href
    link.dataset.wreckerFont = href
    link.addEventListener(
      'load',
      () => {
        link.dataset.loaded = 'true'
        resolve()
      },
      { once: true }
    )
    link.addEventListener(
      'error',
      () => {
        link.remove()
        reject(new Error(`字体样式加载失败：${href}`))
      },
      { once: true }
    )
    document.head.appendChild(link)
  })
}

/** 霞鹜文楷按 unicode-range 切成 97 个分片，注入样式后仅下载页面用到的分片 */
function loadStyleSheets(base: string) {
  return injectStylesheet(`${base}${LXGW_BOLD_CSS}`)
}

/** Ropa Sans 只覆盖西文，直接走 FontFace 注册，失败时由霞鹜文楷兜底西文字形 */
async function loadRopaFaces(base: string) {
  if (typeof FontFace === 'undefined' || !document.fonts) return
  const faces = [
    new FontFace('Ropa Sans', `local("Ropa Sans"), url("${base}${ROPA_LATIN}") format("woff2")`, {
      weight: '400',
      style: 'normal',
      display: 'swap',
      unicodeRange: ROPA_LATIN_RANGE
    }),
    new FontFace('Ropa Sans', `local("Ropa Sans"), url("${base}${ROPA_LATIN_EXT}") format("woff2")`, {
      weight: '400',
      style: 'normal',
      display: 'swap',
      unicodeRange: ROPA_LATIN_EXT_RANGE
    })
  ]
  const results = await Promise.allSettled(faces.map(face => face.load()))
  results.forEach(result => {
    if (result.status === 'fulfilled') document.fonts.add(result.value)
  })
}

/** 收集当前页面出现的字符，用来触发对应分片下载 */
function pageSampleText(): string {
  const text = document.body?.innerText ?? ''
  return Array.from(new Set(text.replace(/\s+/g, ''))).join('').slice(0, 1200) || '中文Aa'
}

/** 等字形就绪：按页面实际用字触发分片下载，避免遮罩撤掉后仍在换字 */
async function waitForGlyphs() {
  if (!document.fonts) return
  const sample = pageSampleText()
  await Promise.allSettled([
    document.fonts.load('700 15px "LXGW WenKai Lite"', sample),
    document.fonts.load('400 15px "Ropa Sans"', 'AaBbCc0123')
  ])
  await raceSettle(document.fonts.ready, 1500)
}

/** 超过这个时长还没加载完才显示遮罩：本地/命中缓存时加载往往只要几十毫秒，
    立即显示会让遮罩闪一下，反而像卡顿 */
const LOADING_DELAY_MS = 500
/** 遮罩一旦出现至少停留这么久，避免"刚出现就消失"的闪动 */
const LOADING_MIN_VISIBLE_MS = 320

function sleep(ms: number) {
  return new Promise<void>(resolve => setTimeout(resolve, ms))
}

function applyFont(on: boolean) {
  if (!import.meta.client) return
  document.documentElement.classList.toggle(HTML_CLASS, on)
}

export function useFont() {
  const enabled = useState<boolean>('font-enabled', () => false)
  const loading = useState<boolean>('font-loading', () => false)
  const failed = useState<boolean>('font-failed', () => false)
  /** 请求进行中：遮罩延迟显示期间 loading 仍为 false，需要单独的锁防重复触发 */
  const busy = useState<boolean>('font-busy', () => false)

  const { app } = useRuntimeConfig()
  const base = app.baseURL.endsWith('/') ? app.baseURL : `${app.baseURL}/`

  /** 开启：先注入样式，再应用字体，字形就绪后才撤掉遮罩 */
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
      await raceTimeout(loadStyleSheets(base), 12000, '字体样式加载超时')
      await raceSettle(loadRopaFaces(base), 6000)
      applyFont(true)
      enabled.value = true
      savePref(true)
      await raceSettle(waitForGlyphs(), 10000)
    } catch {
      applyFont(false)
      enabled.value = false
      failed.value = true
      savePref(false)
    } finally {
      clearTimeout(showTimer)
      // 遮罩已经出现但马上就加载完时，补足最小可见时长再收起
      if (shownAt) {
        const remain = LOADING_MIN_VISIBLE_MS - (Date.now() - shownAt)
        if (remain > 0) await sleep(remain)
      }
      loading.value = false
      busy.value = false
    }
  }

  function disable() {
    applyFont(false)
    enabled.value = false
    failed.value = false
    savePref(false)
  }

  function setEnabled(next: boolean): Promise<void> {
    if (next) return enable()
    disable()
    return Promise.resolve()
  }

  /**
   * 页面加载时只恢复已保存的偏好：未开启过则不请求任何字体资源。
   * 类名已由 nuxt.config 的首屏脚本挂上，这里补上样式表；注入完成前
   * 字体栈里的自定义字体还不存在，浏览器自然回落到系统字体，无需阻塞渲染。
   */
  function init() {
    if (!import.meta.client || !readStoredEnabled()) return
    enabled.value = true
    void (async () => {
      try {
        await loadStyleSheets(base)
        await raceSettle(loadRopaFaces(base), 6000)
        applyFont(true)
      } catch {
        applyFont(false)
        enabled.value = false
        savePref(false)
      }
    })()
  }

  return { enabled, loading, failed, busy, init, setEnabled }
}