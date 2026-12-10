<template>
  <div class="device-page">
    <div class="page-head">
      <h1 class="page-title">{{ t('pages.device.title') }}</h1>
      <div class="dv-actions">
        <button type="button" class="dv-btn" @click="copyAll">
          <!-- 图标取自 Element Plus 官方图标集（DocumentCopy） -->
          <svg viewBox="0 0 1024 1024" fill="currentColor" aria-hidden="true">
            <path d="M128 320v576h576V320zm-32-64h640a32 32 0 0 1 32 32v640a32 32 0 0 1-32 32H96a32 32 0 0 1-32-32V288a32 32 0 0 1 32-32M960 96v704a32 32 0 0 1-32 32h-96v-64h64V128H384v64h-64V96a32 32 0 0 1 32-32h576a32 32 0 0 1 32 32M256 672h320v64H256zm0-192h320v64H256z" />
          </svg>
          {{ t('device.actions.copyAll') }}
        </button>
        <button type="button" class="dv-btn" @click="exportJson">
          <!-- Download -->
          <svg viewBox="0 0 1024 1024" fill="currentColor" aria-hidden="true">
            <path d="M160 832h704a32 32 0 1 1 0 64H160a32 32 0 1 1 0-64m384-253.696 236.288-236.352 45.248 45.248L508.8 704 192 387.2l45.248-45.248L480 584.704V128h64z" />
          </svg>
          {{ t('device.actions.export') }}
        </button>
        <button
          type="button"
          class="dv-btn"
          :disabled="detecting"
          @click="redetect"
        >
          <!-- Refresh -->
          <svg
            viewBox="0 0 1024 1024"
            fill="currentColor"
            aria-hidden="true"
            :class="{ 'is-spin': detecting }"
          >
            <path d="M771.776 794.88A384 384 0 0 1 128 512h64a320 320 0 0 0 555.712 216.448H654.72a32 32 0 1 1 0-64h149.056a32 32 0 0 1 32 32v148.928a32 32 0 1 1-64 0v-50.56zM276.288 295.616h92.992a32 32 0 0 1 0 64H220.16a32 32 0 0 1-32-32V178.56a32 32 0 0 1 64 0v50.56A384 384 0 0 1 896.128 512h-64a320 320 0 0 0-555.776-216.384z" />
          </svg>
          {{ detecting ? t('device.actions.detecting') : t('device.actions.redetect') }}
        </button>
      </div>
    </div>

    <!-- 设备信息只在浏览器端可得，服务端不渲染内容，避免水合不一致 -->
    <ClientOnly>
      <div class="dv-hud">
        <span class="dv-led" :class="online ? 'is-on' : 'is-off'" aria-hidden="true"></span>
        <span class="dv-hud-item dv-mono">{{ online ? t('device.hud.online') : t('device.hud.offline') }}</span>
        <span class="dv-sep" aria-hidden="true">/</span>
        <span class="dv-hud-item dv-mono">{{ clock }}</span>
        <span class="dv-sep" aria-hidden="true">/</span>
        <span class="dv-hud-item">{{ t('device.hud.uptime') }} <b class="dv-mono">{{ uptime }}</b></span>
        <span class="dv-hud-gap"></span>
        <span class="dv-hud-fps dv-mono">{{ t('device.hud.peak') }} <b>{{ maxFps || 0 }}</b> FPS</span>
      </div>

      <div v-if="!ready" class="dv-grid">
        <div v-for="n in 4" :key="n" class="dv-panel dv-skeleton">
          <span class="dv-skel-bar" style="width: 42%"></span>
          <span class="dv-skel-bar" style="width: 78%"></span>
          <span class="dv-skel-bar" style="width: 64%"></span>
          <span class="dv-skel-bar" style="width: 71%"></span>
          <span class="dv-skel-bar" style="width: 55%"></span>
        </div>
      </div>

      <div v-else class="dv-grid">
      <section v-for="panel in panels" :key="panel.key" class="dv-panel" :class="{ 'dv-wide': panel.wide }">
        <div class="dv-head">
          <h2 class="dv-title">
            <span class="dv-mark" aria-hidden="true"></span>
            {{ panel.title }}
          </h2>
          <span class="dv-tag dv-mono">{{ panel.tag }}</span>
        </div>

        <!-- 帧率采样图紧跟标题，进页面第一眼就能看到实时曲线 -->
        <figure v-if="panel.key === 'display'" class="dv-spark">
          <div class="dv-spark-head">
            <span class="dv-spark-cap dv-mono">{{ t('device.hud.signal') }}</span>
            <span class="dv-spark-live dv-mono">
              <b>{{ fps }}</b> FPS
            </span>
          </div>
          <svg :ref="bindSpark" :viewBox="`0 0 ${sparkW} ${sparkH}`" aria-hidden="true">
            <defs>
              <linearGradient id="dv-spark-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--nuxt)" stop-opacity="0.28" />
                <stop offset="100%" stop-color="var(--nuxt)" stop-opacity="0" />
              </linearGradient>
            </defs>
            <polygon v-if="sparkArea" :points="sparkArea" fill="url(#dv-spark-fill)" />
            <polyline :points="sparkPoints" />
            <circle v-if="sparkDot" :cx="sparkDot.x" :cy="sparkDot.y" r="2.6" class="dv-spark-dot" />
          </svg>
        </figure>

        <dl class="dv-rows">
          <div
            v-for="row in panel.rows"
            :key="row.label"
            class="dv-row"
            :class="{
              'is-long': row.long,
              'is-tags': !!row.tags && row.tags.length > 0,
            }"
            :title="t('device.actions.copyHint')"
            role="button"
            tabindex="0"
            @click="onRowClick(row)"
            @keydown.enter.prevent="onRowClick(row)"
            @keydown.space.prevent="onRowClick(row)"
          >
            <dt>{{ row.label }}</dt>
            <dd>
              <span v-if="!row.tags">{{ row.value }}</span>
              <!-- 语言 / 字体这类短词列表用标签展示，比空格分隔更易扫读 -->
              <span v-else class="dv-tags">
                <span v-for="tag in row.tags" :key="tag" class="dv-tag-item">{{ tag }}</span>
              </span>
              <span v-if="row.bar !== undefined" class="dv-bar" aria-hidden="true">
                <i :style="{ width: barWidth(row.bar) }"></i>
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <section class="dv-panel dv-wide">
        <div class="dv-head">
          <h2 class="dv-title">
            <span class="dv-mark" aria-hidden="true"></span>
            {{ t('device.groups.features') }}
          </h2>
          <span class="dv-tag dv-mono">{{ onCount }}/{{ features.length }}</span>
        </div>

        <ul class="dv-chips">
          <li
            v-for="feature in features"
            :key="feature.name"
            class="dv-chip dv-mono"
            :class="feature.on ? 'is-on' : 'is-off'"
          >
            <i aria-hidden="true"></i>{{ feature.name }}
          </li>
        </ul>
      </section>

      <section v-if="fonts.length" class="dv-panel dv-wide">
        <div class="dv-head">
          <h2 class="dv-title">
            <span class="dv-mark" aria-hidden="true"></span>
            {{ t('device.groups.fonts') }}
          </h2>
          <span class="dv-tag dv-mono">{{ fonts.length }}</span>
        </div>
        <dl class="dv-rows dv-rows-single">
          <div class="dv-row is-tags" role="group">
            <dd>
              <span class="dv-tags dv-tags-wide">
                <span
                  v-for="font in fonts"
                  :key="font"
                  class="dv-tag-item is-accent"
                  role="button"
                  tabindex="0"
                  :title="t('device.actions.copyHint')"
                  @click.stop="copyValue(font)"
                  @keydown.enter.prevent="copyValue(font)"
                  @keydown.space.prevent="copyValue(font)"
                >{{ font }}</span>
              </span>
            </dd>
          </div>
        </dl>
      </section>
      </div>
    </ClientOnly>

    <transition name="dv-toast">
      <div v-if="toast" class="dv-toast dv-mono" role="status" aria-live="polite">
        <span class="dv-led" :class="toast.ok ? 'is-on' : 'is-off'" aria-hidden="true"></span>
        {{ toast.message }}
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n()

useHead(() => ({ title: `${t('pages.device.title')} · ${t('site.title')}` }))

interface Row {
  label: string
  value: string
  bar?: number
  long?: boolean
  /** 值的标签列表：按 el-tag 的形态展示，每项可单独复制 */
  tags?: string[]
}

interface Panel {
  key: string
  title: string
  tag: string
  /** 宽面板在瀑布流中独占整行，用于内容较多或需要横向读的字段组 */
  wide?: boolean
  rows: Row[]
}

type DeviceKind = 'desktop' | 'tablet' | 'mobile'

/** 每次探测前都从空白状态重建，避免旧值残留（例如重测后设备数变了） */
function blankState() {
  return {
    deviceKind: '' as DeviceKind | '',
    os: '',
    platformVersion: '',
    browser: '',
    engine: '',
    vendor: '',
    platform: '',
    arch: '',
    mainLang: '',
    languages: '',
    timezone: '',
    tzOffset: '',
    ua: '',
    pdf: '',
    cookie: '',
    dnt: '',
    cores: '',
    memory: '',
    deviceBrand: '',
    deviceModel: '',
    touch: '',
    pointer: '',
    hover: '',
    gpuVendor: '',
    gpuRenderer: '',
    gpuRaw: '',
    glType: '',
    glVersion: '',
    glsl: '',
    maxTexture: '',
    maxRenderbuffer: '',
    maxViewport: '',
    webgpu: '',
    heap: '',
    screen: '',
    avail: '',
    availOffset: '',
    depth: '',
    gamut: '',
    hdr: '',
    dpr: '',
    physical: '',
    zoom: '',
    viewport: '',
    orientation: '',
    orientationAngle: '',
    netType: '',
    netKind: '',
    downlink: '',
    rtt: '',
    saveData: '',
    protocol: '',
    localIp: '',
    quota: '',
    usage: '',
    usageRatio: undefined as number | undefined,
    localStore: '',
    sessStore: '',
    idb: '',
    cache: '',
    sw: '',
    secure: '',
    cams: '',
    mics: '',
    speakers: '',
    sampleRate: '',
    channels: '',
    codecs: [] as { name: string; support: string }[],
    dark: '',
    motion: '',
    gamepads: '',
    bluetooth: false,
    usb: false,
    hid: false,
    serial: false,
    batteryLevel: undefined as number | undefined,
    charging: '',
    chargeTime: '',
    dischargeTime: ''
  }
}

const state = reactive(blankState())

const online = ref(true)
const ready = ref(false)
const clock = ref('--:--:--')
const uptime = ref('00:00')
const fps = ref(0)
const maxFps = ref(0)
const fpsHistory = ref<number[]>([])
const features = ref<{ name: string; on: boolean }[]>([])
const fonts = ref<string[]>([])
const toast = ref<{ message: string; ok: boolean } | null>(null)
const detecting = ref(false)

function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[index]}`
}

function fmtDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  if (hours > 0) return `${hours}h ${minutes % 60}m`
  return `${minutes}m ${Math.round(seconds % 60)}s`
}

function fmtUptime(ms: number): string {
  const total = Math.floor(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  const s = total % 60
  const m = Math.floor(total / 60) % 60
  const h = Math.floor(total / 3600)
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

const yesNo = (value: boolean) => (value ? t('device.value.yes') : t('device.value.no'))
const text = (key: string) => t(`device.value.${key}`)

/** SSR 阶段没有 navigator：所有能力探测都先确认运行在浏览器里 */
const has = (key: string) => typeof navigator !== 'undefined' && key in navigator

/* ---------- 探测 ---------- */

function detectBrowser(ua: string, nav: any): { name: string; vendor: string } {
  const tests: [RegExp, string][] = [
    [/Edg(?:e|A|iOS)?\/([\d.]+)/, 'Edge'],
    [/OPR\/([\d.]+)/, 'Opera'],
    [/Firefox\/([\d.]+)/, 'Firefox'],
    [/Chrome\/([\d.]+)/, 'Chrome'],
    [/Version\/([\d.]+).*Safari/, 'Safari']
  ]
  let name = ''
  for (const [pattern, label] of tests) {
    const match = pattern.exec(ua)
    if (match) {
      name = `${label} ${match[1]}`
      break
    }
  }
  const brands: any[] = nav.userAgentData?.brands ?? []
  const real = brands.find((b) => !/Not.?A.?Brand|Chromium/i.test(b.brand))
  return { name, vendor: real?.brand ? `${real.brand}` : nav.vendor || '' }
}

/**
 * UA 里的浏览器版本被 Chrome 冻结成 0.0.0（形如 Chrome/158.0.0.0），
 * 真实版本只能通过 User-Agent Client Hints 的 fullVersionList 拿到。
 */
function fullVersionFromList(list: any[] | undefined, brandPattern: RegExp): string {
  if (!Array.isArray(list)) return ''
  const hit = list.find((item) => item?.brand && brandPattern.test(item.brand))
  return hit?.version ? String(hit.version) : ''
}

/** 用高熵版本号替换 UA 解析出的冻结版本，例如 Chrome 158.0.0.0 → Chrome 158.0.8127.89 */
function applyFullVersion(name: string, list: any[] | undefined): string {
  if (!name) return name
  const label = name.split(' ')[0]!
  const patterns: Record<string, RegExp> = {
    Chrome: /^Google Chrome$/i,
    Edge: /^Microsoft Edge$/i,
    Opera: /^Opera$/i,
    Firefox: /^Firefox$/i,
    Safari: /^Safari$/i
  }
  const version = fullVersionFromList(list, patterns[label] ?? new RegExp(label, 'i'))
  if (!version) return name
  return `${label} ${version}`
}

/** UA 版本被冻结成 x.0.0.0 时（Chromium 的 UA 缩减），退而用低熵 brands 里的大版本号 */
function looksFrozen(version: string): boolean {
  const parts = version.split('.')
  return parts.length >= 4 && parts.slice(1).every((part) => part === '0')
}

function upgradeFrozenVersion(name: string, brands: any[] | undefined): string {
  const [label, version] = name.split(' ')
  if (!label || !version || !looksFrozen(version)) return name
  const major = fullVersionFromList(brands, /^Google Chrome$|^Microsoft Edge$|^Opera$/i).split('.')[0]
  const own = brands?.find((b) => b?.brand && new RegExp(`^${label}$`, 'i').test(b.brand))?.version
  const resolved = own || major
  return resolved ? `${label} ${version.replace(/^[^.]+/, resolved.split('.')[0]!)}` : name
}

/**
 * 非安全上下文（http 内网地址）拿不到 User-Agent Client Hints，
 * 冻结后的 x.0.0.0 无法还原；此时只保留主版本号，避免显示成残缺的 158.0.0.0。
 */
function tidyVersion(name: string): string {
  const [label, version] = name.split(' ')
  if (!label || !version || !looksFrozen(version)) return name
  return `${label} ${version.split('.')[0]}`
}

function detectEngine(ua: string): string {
  if (/Edg\//.test(ua) || /Chrome\//.test(ua) || /OPR\//.test(ua)) return 'Blink'
  if (/Firefox\//.test(ua)) return 'Gecko'
  if (/Safari\//.test(ua)) return 'WebKit'
  return ''
}

function detectOs(ua: string): string {
  const win = /Windows NT ([\d.]+)/.exec(ua)
  if (win) {
    const versions: Record<string, string> = { '10.0': '10 / 11', '6.3': '8.1', '6.2': '8', '6.1': '7' }
    return `Windows ${versions[win[1]!] ?? win[1]}`
  }
  const android = /Android ([\d.]+)/.exec(ua)
  if (android) return `Android ${android[1]}`
  const ios = /(?:iPhone )?OS (\d+)[_.](\d+)(?:[_.](\d+))? like Mac OS X/.exec(ua)
  if (ios) return `iOS ${ios[1]}.${ios[2]}`
  const mac = /Mac OS X (\d+)[_.](\d+)(?:[_.](\d+))?/.exec(ua)
  if (mac) return `macOS ${mac[1]}.${mac[2]}`
  if (/CrOS/.test(ua)) return 'ChromeOS'
  if (/Linux/.test(ua)) return 'Linux'
  return ''
}

function detectArch(ua: string, platform: string): string {
  if (/arm64|aarch64/i.test(ua) || /arm64/i.test(platform)) return 'ARM64'
  if (/Win64|x86_64|WOW64|Intel Mac/i.test(ua)) return 'x86-64'
  if (/arm/i.test(platform)) return 'ARM'
  return ''
}

function detectKind(ua: string, touch: number): DeviceKind {
  if (/Mobi|iPhone|Android.*Mobile/i.test(ua)) return 'mobile'
  const iPadOS = /Macintosh/.test(ua) && touch > 1
  if (iPadOS || /iPad|Tablet/i.test(ua)) return 'tablet'
  if (touch > 1 && Math.min(window.screen.width, window.screen.height) < 900) return 'tablet'
  return 'desktop'
}

function readGpu() {
  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null
  try {
    const canvas = document.createElement('canvas')
    gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null
  } catch {
    gl = null
  }
  if (!gl) return

  const isGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const vendor = debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR)
  const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)

  state.glType = isGL2 ? 'WebGL 2.0' : 'WebGL 1.0'
  state.glVersion = String(gl.getParameter(gl.VERSION) ?? '')
  state.glsl = String(gl.getParameter(gl.SHADING_LANGUAGE_VERSION) ?? '')
  state.gpuRaw = String(renderer ?? '')
  state.gpuVendor = String(vendor ?? '')

  // 渲染器串通常形如 "ANGLE (Intel, Intel(R) UHD Graphics 630 ..., D3D11)"，提取中间的型号
  const match = /^ANGLE \(([^,]+),\s*([^,]+?)(?:,\s*[^)]*)?\)$/.exec(state.gpuRaw)
  state.gpuRenderer = match ? match[2]!.trim() : state.gpuRaw
  if (match && !state.gpuVendor) state.gpuVendor = match[1]!.trim()

  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  const maxRenderbuffer = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)
  const maxView = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array | null
  state.maxTexture = maxTexture ? `${maxTexture} px` : ''
  state.maxRenderbuffer = maxRenderbuffer ? `${maxRenderbuffer} px` : ''
  state.maxViewport = maxView ? `${maxView[0]} × ${maxView[1]}` : ''

  gl.getExtension('WEBGL_lose_context')?.loseContext()
}

function readWebGpu() {
  const gpu = (navigator as any).gpu
  if (!gpu) return
  state.webgpu = text('probing')
  gpu
    .requestAdapter()
    .then((adapter: any) => {
      if (!adapter) {
        state.webgpu = text('noAdapter')
        return
      }
      const info = adapter.info ?? {}
      state.webgpu = info.vendor || info.architecture ? `${info.vendor ?? ''} ${info.architecture ?? ''}`.trim() : text('available')
    })
    .catch(() => {
      state.webgpu = text('noAdapter')
    })
}

function readDisplay() {
  const s = screen as any
  state.screen = `${screen.width} × ${screen.height} px`
  state.avail = `${screen.availWidth} × ${screen.availHeight} px`
  state.availOffset = s.availLeft != null ? `${s.availLeft}, ${s.availTop}` : ''
  state.depth = `${screen.colorDepth} bit`
  state.dpr = `${window.devicePixelRatio || 1}×`
  state.physical = `${Math.round(screen.width * (window.devicePixelRatio || 1))} × ${Math.round(
    screen.height * (window.devicePixelRatio || 1)
  )} px`
  state.zoom = `${Number((window.outerWidth / window.innerWidth).toFixed(2))}×`
  state.viewport = `${window.innerWidth} × ${window.innerHeight} px`
  state.gamut = matchMedia('(color-gamut: rec2020)').matches
    ? 'rec2020'
    : matchMedia('(color-gamut: p3)').matches
      ? 'display-p3'
      : 'sRGB'
  state.hdr = matchMedia('(dynamic-range: high)').matches ? text('hdrHigh') : text('hdrSdr')
  state.orientation = screen.orientation?.type ?? (window.innerHeight >= window.innerWidth ? 'portrait' : 'landscape')
  state.orientationAngle = screen.orientation?.angle != null ? `${screen.orientation.angle}°` : ''
  state.dark = matchMedia('(prefers-color-scheme: dark)').matches ? text('darkOn') : text('darkOff')
  state.motion = matchMedia('(prefers-reduced-motion: reduce)').matches ? text('yes') : text('no')
}

function readNetwork() {
  const nav = navigator as any
  const conn = nav.connection || nav.mozConnection || nav.webkitConnection
  state.netType = conn?.effectiveType ? String(conn.effectiveType).toUpperCase() : ''
  state.netKind = conn?.type && conn.type !== 'none' ? String(conn.type) : ''
  state.downlink = conn?.downlink ? `${conn.downlink} Mbps` : ''
  state.rtt = conn?.rtt != null ? `${conn.rtt} ms` : ''
  state.saveData = conn?.saveData ? text('enabled') : text('disabled')
  state.protocol = location.protocol.replace(':', '').toUpperCase()
}

/** WebRTC 收集候选地址，仅用于展示本机内网 IP（多数浏览器会返回 .local） */
function readLocalIp() {
  const pc = (window as any).RTCPeerConnection
  if (!pc) return
  try {
    const peer = new pc({ iceServers: [] })
    const done = () => {
      try {
        peer.close()
      } catch {
        /* noop */
      }
    }
    peer.onicecandidate = (event: any) => {
      if (!event.candidate) {
        done()
        return
      }
      const match = /(\d{1,3}(?:\.\d{1,3}){3}|[a-f0-9]{4}:[a-f0-9:]+)/i.exec(event.candidate.candidate)
      if (match && !state.localIp) {
        state.localIp = match[1]!
        done()
      }
    }
    peer.createDataChannel('probe')
    peer
      .createOffer()
      .then((offer: any) => peer.setLocalDescription(offer))
      .catch(() => done())
    setTimeout(done, 2500)
  } catch {
    /* WebRTC 被禁用时忽略 */
  }
}

function testStorage(kind: 'localStorage' | 'sessionStorage'): boolean {
  try {
    const store = window[kind]
    store.setItem('__dv_probe__', '1')
    store.removeItem('__dv_probe__')
    return true
  } catch {
    return false
  }
}

function readStorageEnv() {
  state.localStore = testStorage('localStorage') ? text('available') : text('unavailable')
  state.sessStore = testStorage('sessionStorage') ? text('available') : text('unavailable')
  state.idb = 'indexedDB' in window ? text('supported') : text('unsupported')
  state.cache = 'caches' in window ? text('supported') : text('unsupported')
  state.sw = 'serviceWorker' in navigator ? text('supported') : text('unsupported')
  state.secure = window.isSecureContext ? text('secure') : text('insecure')

  navigator.storage
    ?.estimate?.()
    .then((estimate) => {
      if (!estimate?.quota) return
      const quota = estimate.quota
      const usage = estimate.usage ?? 0
      state.quota = fmtBytes(quota)
      state.usage = fmtBytes(usage)
      state.usageRatio = quota > 0 ? usage / quota : undefined
    })
    .catch(() => {
      /* 隐私模式下可能拒绝估算 */
    })
}

function readBattery() {
  const getBattery = (navigator as any).getBattery
  if (typeof getBattery !== 'function') return

  getBattery
    .call(navigator)
    .then((battery: any) => {
      const sync = () => {
        state.batteryLevel = typeof battery.level === 'number' ? battery.level : undefined
        state.charging = battery.charging ? text('charging') : text('discharging')
        state.chargeTime = battery.chargingTime === Infinity ? '' : fmtDuration(battery.chargingTime)
        state.dischargeTime = battery.dischargingTime === Infinity ? '' : fmtDuration(battery.dischargingTime)
      }
      sync()
      for (const event of ['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange']) {
        battery.addEventListener(event, sync)
      }
    })
    .catch(() => {
      /* 权限拒绝时隐藏电源面板 */
    })
}

function readMedia() {
  // 设备枚举依赖安全上下文，但音频采样率不需要：两者分开探测，避免 HTTP 下一整行都拿不到
  if (navigator.mediaDevices?.enumerateDevices) {
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        const count = (kind: MediaDeviceKind) => devices.filter((d) => d.kind === kind).length
        state.cams = String(count('videoinput'))
        state.mics = String(count('audioinput'))
        state.speakers = String(count('audiooutput'))
      })
      .catch(() => {
        /* 未授权时忽略 */
      })
  }

  try {
    const AudioCtor = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioCtor) return
    const ctx = new AudioCtor()
    // maxChannelCount 在部分实现里恒为 1，优先用实际输出声道数
    const channels = ctx.destination.maxChannelCount || ctx.destination.channelCount || 1
    state.sampleRate = `${ctx.sampleRate} Hz`
    state.channels = String(channels)
    ctx.close?.()
  } catch {
    /* 无音频设备时忽略 */
  }
}

function readCodecs() {
  const video = document.createElement('video')
  const audio = document.createElement('audio')
  const tests: { name: string; el: HTMLMediaElement; type: string }[] = [
    { name: 'H.264', el: video, type: 'video/mp4; codecs="avc1.42E01E"' },
    { name: 'H.265', el: video, type: 'video/mp4; codecs="hvc1.1.6.L93.B0"' },
    { name: 'VP9', el: video, type: 'video/webm; codecs="vp9"' },
    { name: 'AV1', el: video, type: 'video/mp4; codecs="av01.0.05M.08"' },
    { name: 'AAC', el: audio, type: 'audio/mp4; codecs="mp4a.40.2"' },
    { name: 'Opus', el: audio, type: 'audio/ogg; codecs="opus"' },
    { name: 'FLAC', el: audio, type: 'audio/flac' }
  ]
  state.codecs = tests.map((test) => ({
    name: test.name,
    support: test.el.canPlayType(test.type) ? text('supported') : text('unsupported')
  }))
}

/** 用 Canvas 量度字宽，对比基准字体判断本机是否安装了抽样字体 */
function detectFonts() {
  const candidates = [
    'Microsoft YaHei',
    'PingFang SC',
    'Noto Sans SC',
    'Source Han Sans SC',
    'SimSun',
    'SimHei',
    'Arial',
    'Times New Roman',
    'Courier New',
    'Helvetica',
    'Verdana',
    'Tahoma',
    'Calibri',
    'Consolas',
    'Segoe UI',
    'Menlo',
    'Monaco',
    'Roboto',
    'Ubuntu',
    'Cantarell'
  ]
  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const baseline = ['monospace', 'sans-serif', 'serif']
    const measure = (font: string) => {
      ctx.font = `72px ${font}`
      return ctx.measureText('mmmmmmmmmmlli1W@#').width
    }
    const reference = new Map(baseline.map((family) => [family, measure(family)]))
    fonts.value = candidates.filter((font) => {
      return baseline.some((family) => Math.abs(measure(`"${font}", ${family}`) - reference.get(family)!) > 0.5)
    })
  } catch {
    fonts.value = []
  }
}

const FEATURES: { name: string; test: () => boolean }[] = [
  { name: 'WebAssembly', test: () => typeof WebAssembly !== 'undefined' },
  {
    name: 'WebGL 2',
    test: () => {
      try {
        return Boolean(document.createElement('canvas').getContext('webgl2'))
      } catch {
        return false
      }
    }
  },
  { name: 'WebGPU', test: () => has('gpu') },
  { name: 'WebRTC', test: () => 'RTCPeerConnection' in window },
  { name: 'SharedArrayBuffer', test: () => (window as any).crossOriginIsolated === true && 'SharedArrayBuffer' in window },
  { name: 'Bluetooth', test: () => has('bluetooth') },
  { name: 'WebUSB', test: () => has('usb') },
  { name: 'Web Serial', test: () => has('serial') },
  { name: 'Web HID', test: () => has('hid') },
  { name: 'Gamepad', test: () => has('getGamepads') },
  { name: 'Wake Lock', test: () => has('wakeLock') },
  { name: 'Clipboard', test: () => has('clipboard') },
  { name: 'Web Share', test: () => has('share') },
  { name: 'Vibration', test: () => has('vibrate') },
  { name: 'Notification', test: () => 'Notification' in window },
  { name: 'Geolocation', test: () => has('geolocation') },
  { name: 'Web Audio', test: () => 'AudioContext' in window || 'webkitAudioContext' in window },
  { name: 'WebAuthn', test: () => 'PublicKeyCredential' in window },
  { name: 'FS Access', test: () => 'showOpenFilePicker' in window },
  { name: 'Idle Detect', test: () => 'IdleDetector' in window },
  { name: 'Speech Synth', test: () => 'speechSynthesis' in window },
  { name: 'Background Sync', test: () => 'SyncManager' in window }
]

function readFeatures() {
  features.value = FEATURES.map((feature) => {
    let on = false
    try {
      on = feature.test()
    } catch {
      on = false
    }
    return { name: feature.name, on }
  })
}

function readHighEntropy() {
  const uaData = (navigator as any).userAgentData
  if (typeof uaData?.getHighEntropyValues !== 'function') return
  uaData
    .getHighEntropyValues([
      'architecture',
      'bitness',
      'platformVersion',
      'model',
      'platform',
      'fullVersionList'
    ])
    .then((values: any) => {
      // 浏览器完整版本只在这里可得，同步回填后再显示
      const full = applyFullVersion(state.browser, values?.fullVersionList)
      if (full) state.browser = full
      if (values?.architecture) {
        state.arch = `${values.architecture}${values.bitness ? ` · ${values.bitness}-bit` : ''}`
      }
      if (values?.platformVersion) state.platformVersion = `v${String(values.platformVersion).split('.').slice(0, 3).join('.')}`
      if (values?.model) state.deviceModel = values.model
    })
    .catch(() => {
      /* 浏览器可能拒绝提供高熵信息 */
    })
}

function detect() {
  const nav = navigator as any
  const ua = nav.userAgent || ''
  state.ua = ua

  const browser = detectBrowser(ua, nav)
  state.browser = tidyVersion(upgradeFrozenVersion(browser.name, nav.userAgentData?.brands))
  state.vendor = browser.vendor || nav.vendor || ''
  state.engine = detectEngine(ua)
  state.os = detectOs(ua)
  state.platform = nav.userAgentData?.platform || nav.platform || ''
  state.arch = detectArch(ua, nav.platform || '')
  state.mainLang = nav.language || ''
  state.languages = nav.languages?.length ? nav.languages.join(' ') : ''
  state.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  const offset = -new Date().getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  const abs = Math.abs(offset)
  state.tzOffset = `UTC${sign}${Math.floor(abs / 60)}${abs % 60 ? `:${String(abs % 60).padStart(2, '0')}` : ''}`
  state.pdf = nav.pdfViewerEnabled === undefined ? '' : yesNo(nav.pdfViewerEnabled)
  state.cookie = nav.cookieEnabled ? t('device.value.enabled') : t('device.value.disabled')
  state.dnt = nav.doNotTrack === '1' ? t('device.value.enabled') : t('device.value.unset')

  const touch = Number(nav.maxTouchPoints) || 0
  state.deviceKind = detectKind(ua, touch)
  state.touch = String(touch)
  state.pointer = matchMedia('(pointer: coarse)').matches
    ? 'coarse'
    : matchMedia('(pointer: fine)').matches
      ? 'fine'
      : 'none'
  state.hover = matchMedia('(hover: hover)').matches ? t('device.value.supported') : t('device.value.unsupported')
  state.cores = nav.hardwareConcurrency ? `${nav.hardwareConcurrency}` : ''
  state.memory = nav.deviceMemory ? `${nav.deviceMemory} GB` : ''

  readGpu()
  readWebGpu()

  const memory = (performance as any).memory
  state.heap = memory ? `${fmtBytes(memory.usedJSHeapSize)} / ${fmtBytes(memory.jsHeapSizeLimit)}` : ''

  readDisplay()
  readNetwork()
  readLocalIp()
  readStorageEnv()
  readBattery()
  readMedia()
  readCodecs()
  readFeatures()
  detectFonts()
  readHighEntropy()

  state.gamepads = nav.getGamepads ? String(Array.from(nav.getGamepads()).filter(Boolean).length) : ''
  state.bluetooth = has('bluetooth')
  state.usb = has('usb')
  state.hid = has('hid')
  state.serial = has('serial')
}

/** 就地重新采集：清空旧值后重跑整条探测流程，无需刷新页面 */
async function redetect() {
  if (detecting.value) return
  detecting.value = true
  frames = 0
  windowStart = 0
  fpsHistory.value = []
  maxFps.value = 0
  Object.assign(state, blankState())

  await nextTick()
  try {
    detect()
    // 异步探测（WebGPU / 存储估算 / 电池 / 设备枚举 / 高熵 UA）需要一点时间落地
    await new Promise((resolve) => setTimeout(resolve, 350))
    showToast(t('device.actions.redetected'))
  } finally {
    detecting.value = false
  }
}

/* ---------- 实时循环 ---------- */

let frameId = 0
let clockTimer: ReturnType<typeof setInterval> | undefined
let frames = 0
let windowStart = 0

function frameTick(now: number) {
  frames += 1
  if (!windowStart) windowStart = now
  const elapsed = now - windowStart
  if (elapsed >= 600) {
    const sample = Math.round((frames * 1000) / elapsed)
    fps.value = sample
    maxFps.value = Math.max(maxFps.value, sample)
    const next = [...fpsHistory.value, sample]
    fpsHistory.value = next.length > 40 ? next.slice(next.length - 40) : next
    frames = 0
    windowStart = now
  }
  frameId = requestAnimationFrame(frameTick)
}

function tickClock() {
  clock.value = new Date().toLocaleTimeString(undefined, { hour12: false })
  uptime.value = fmtUptime(performance.now())
}

function onResize() {
  state.viewport = `${window.innerWidth} × ${window.innerHeight} px`
  state.dpr = `${window.devicePixelRatio || 1}×`
}

function onOnline() {
  online.value = true
  readNetwork()
}

function onOffline() {
  online.value = false
}

onMounted(() => {
  online.value = navigator.onLine
  detect()
  tickClock()
  clockTimer = setInterval(tickClock, 1000)
  frameId = requestAnimationFrame(frameTick)

  window.addEventListener('resize', onResize, { passive: true })
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)

  ready.value = true
  nextTick(syncSparkSize)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frameId)
  if (clockTimer) clearInterval(clockTimer)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('online', onOnline)
  window.removeEventListener('offline', onOffline)
  sparkObserver?.disconnect()
})

/* ---------- 渲染数据 ---------- */

/**
 * 折线按测量到的真实像素坐标绘制：viewBox 与 CSS 尺寸 1:1，
 * 线宽和末端的圆点都不会被非等比缩放压扁成椭圆。
 */
const sparkEl = ref<SVGSVGElement | null>(null)
const sparkW = ref(300)
const sparkH = ref(60)
const SPARK_PAD = 2

/** v-for 里的元素用函数 ref 绑定，避免 Vue 收成数组 */
function bindSpark(el: unknown) {
  sparkEl.value = (el as SVGSVGElement | null) ?? null
  syncSparkSize()
}

function syncSparkSize() {
  measureSpark()
  sparkObserver?.disconnect()
  if (typeof ResizeObserver === 'undefined' || !sparkEl.value) return
  sparkObserver = new ResizeObserver(measureSpark)
  sparkObserver.observe(sparkEl.value)
}

function measureSpark() {
  const el = sparkEl.value
  if (!el) return
  const box = el.getBoundingClientRect()
  if (box.width > 0) sparkW.value = Math.round(box.width)
  if (box.height > 0) sparkH.value = Math.round(box.height)
}

let sparkObserver: ResizeObserver | undefined

const sparkCoords = computed(() => {
  const history = fpsHistory.value
  if (history.length < 2) return []
  // 刻度上限按实际峰值自适应：固定按 60 算时，低刷屏设备整条曲线会贴在中线看不出波动
  const peak = Math.max(...history)
  const ceiling = Math.max(30, Math.ceil(peak / 15) * 15)
  const innerW = Math.max(sparkW.value - SPARK_PAD * 2, 1)
  const innerH = Math.max(sparkH.value - SPARK_PAD * 2, 1)
  const step = innerW / (history.length - 1)
  return history.map((value, index) => ({
    x: SPARK_PAD + index * step,
    y: SPARK_PAD + innerH - (Math.min(value, ceiling) / ceiling) * innerH
  }))
})

const sparkPoints = computed(() =>
  sparkCoords.value.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
)

/** 曲线下方的渐变填充，让最新值一目了然 */
const sparkArea = computed(() => {
  const coords = sparkCoords.value
  if (!coords.length) return ''
  const path = coords.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
  return `0,${sparkH.value} ${path} ${sparkW.value},${sparkH.value}`
})

/** 最新采样点：跟随曲线右端实时移动 */
const sparkDot = computed(() => {
  const coords = sparkCoords.value
  if (!coords.length) return null
  const last = coords[coords.length - 1]!
  return { x: last.x.toFixed(1), y: last.y.toFixed(1) }
})

const onCount = computed(() => features.value.filter((feature) => feature.on).length)

const barWidth = (ratio: number) => `${Math.min(100, Math.max(0, ratio * 100)).toFixed(1)}%`

/** 只保留有真实取值的行：浏览器拿不到的字段直接不渲染，避免满屏占位符 */
function rows(list: (Row | '' | false | null | undefined)[]): Row[] {
  return list.filter((row): row is Row => Boolean(row && (row as Row).value))
}

function row(labelKey: string, value: string | undefined, extra: Partial<Row> = {}): Row | '' {
  if (!value) return ''
  const label = labelKey.startsWith('raw:')
    ? labelKey.slice(4)
    : t(`device.fields.${labelKey}`)
  return { label, value, ...extra }
}

/** 列表型取值（语言、字体）用标签展示，同时保留一份可复制的纯文本 */
function tagRow(labelKey: string, list: string[]): Row | '' {
  if (!list.length) return ''
  return {
    label: t(`device.fields.${labelKey}`),
    value: list.join(', '),
    tags: list
  }
}

const panels = computed<Panel[]>(() => {
  const list: Panel[] = []

  list.push({
    key: 'display',
    title: t('device.groups.display'),
    tag: 'DSP',
    wide: true,
    rows: rows([
      row('screen', state.screen),
      row('avail', state.avail),
      row('availOffset', state.availOffset),
      row('depth', state.depth),
      row('gamut', state.gamut),
      row('hdr', state.hdr),
      row('dpr', state.dpr),
      row('physical', state.physical),
      row('zoom', state.zoom),
      row('viewport', state.viewport),
      row('orientation', state.orientation),
      row('orientationAngle', state.orientationAngle),
      row('refresh', maxFps.value ? `${maxFps.value} Hz` : '')
    ])
  })

  list.push({
    key: 'browser',
    title: t('device.groups.browser'),
    tag: 'UA',
    wide: true,
    rows: rows([
      row('browser', state.browser),
      row('engine', state.engine),
      row('vendor', state.vendor),
      row('mainLang', state.mainLang),
      tagRow('languages', state.languages.split(' ').filter(Boolean)),
      row('cookie', state.cookie),
      row('dnt', state.dnt),
      row('online', online.value ? t('device.value.online') : t('device.value.offline')),
      row('pdf', state.pdf),
      row('ua', state.ua, { long: true })
    ])
  })

  list.push({
    key: 'os',
    title: t('device.groups.os'),
    tag: 'OS',
    rows: rows([
      row('os', state.os),
      row('platformVersion', state.platformVersion),
      row('platform', state.platform),
      row('arch', state.arch),
      row('timezone', state.timezone),
      row('tzOffset', state.tzOffset),
      row('systemLang', state.mainLang)
    ])
  })

  list.push({
    key: 'hardware',
    title: t('device.groups.hardware'),
    tag: 'HW',
    rows: rows([
      row('cores', state.cores ? `${state.cores}` : ''),
      row('memory', state.memory),
      row('deviceKind', state.deviceKind ? t(`device.value.${state.deviceKind}`) : ''),
      row('brand', state.deviceBrand),
      row('model', state.deviceModel),
      row('touch', state.touch),
      row('pointer', state.pointer),
      row('hover', state.hover),
      row('heap', state.heap)
    ])
  })

  list.push({
    key: 'gpu',
    title: t('device.groups.gpu'),
    tag: 'GPU',
    wide: true,
    rows: rows([
      row('gpuVendor', state.gpuVendor),
      row('gpuRenderer', state.gpuRenderer, { long: true }),
      row('gpuRaw', state.gpuRaw, { long: true }),
      row('glType', state.glType),
      row('glsl', state.glsl, { long: true }),
      row('webgpu', state.webgpu),
      row('maxTexture', state.maxTexture),
      row('maxRenderbuffer', state.maxRenderbuffer),
      row('maxViewport', state.maxViewport)
    ])
  })

  list.push({
    key: 'network',
    title: t('device.groups.network'),
    tag: 'NET',
    rows: rows([
      row('netType', state.netType),
      row('netKind', state.netKind),
      row('downlink', state.downlink),
      row('rtt', state.rtt),
      row('saveData', state.saveData),
      row('protocol', state.protocol),
      row('localIp', state.localIp)
    ])
  })

  list.push({
    key: 'storage',
    title: t('device.groups.storage'),
    tag: 'STG',
    rows: rows([
      row('quota', state.quota),
      row('usage', state.usage),
      row('usageRatio', state.usageRatio !== undefined ? `${(state.usageRatio * 100).toFixed(2)}%` : '', {
        bar: state.usageRatio
      }),
      row('localStore', state.localStore),
      row('sessStore', state.sessStore),
      row('idb', state.idb),
      row('cache', state.cache),
      row('sw', state.sw),
      row('secure', state.secure)
    ])
  })

  list.push({
    key: 'media',
    title: t('device.groups.media'),
    tag: 'MDIA',
    rows: rows([
      row('devices', [state.cams, state.mics, state.speakers].every(Boolean)
        ? `${t('device.value.cams')} ${state.cams} · ${t('device.value.mics')} ${state.mics} · ${t('device.value.speakers')} ${state.speakers}`
        : ''),
      row('audioFormat', state.sampleRate ? `${state.sampleRate} / ${state.channels} ${t('device.value.channels')}` : ''),
      ...state.codecs.map((codec) => row(`raw:${codec.name}`, codec.support))
    ])
  })

  list.push({
    key: 'prefs',
    title: t('device.groups.prefs'),
    tag: 'PREF',
    rows: rows([
      row('appearance', state.dark),
      row('motion', state.motion),
      row('gamepads', state.gamepads ? `${state.gamepads}` : ''),
      // 外设接口逐个列出是否可用，比一串 ✓ 更易读
      row('bluetooth', yesNo(state.bluetooth)),
      row('usb', yesNo(state.usb)),
      row('hid', yesNo(state.hid)),
      row('serial', yesNo(state.serial))
    ])
  })

  if (state.batteryLevel !== undefined || state.charging) {
    list.push({
      key: 'battery',
      title: t('device.groups.battery'),
      tag: 'PWR',
      rows: rows([
        row('batteryLevel',
          state.batteryLevel !== undefined ? `${Math.round(state.batteryLevel * 100)}%` : '',
          { bar: state.batteryLevel }
        ),
        row('chargeStatus', state.charging),
        row('chargeTime', state.chargeTime),
        row('dischargeTime', state.dischargeTime)
      ])
    })
  }

  const visible = list.filter((panel) => panel.rows.length > 0)

  // 半宽面板是奇数个时，最后一块补成整宽，网格右侧不会留下空洞
  const half = visible.filter((panel) => !panel.wide)
  if (half.length % 2 === 1) half[half.length - 1]!.wide = true

  return visible
})

/* ---------- 复制与导出 ---------- */

function plainText(): string {
  const lines: string[] = [
    `${t('pages.device.title')} · ${t('site.title')}`,
    `${t('device.hud.captured')} ${new Date().toLocaleString()}`
  ]
  for (const panel of panels.value) {
    lines.push('', `## ${panel.title}`)
    for (const item of panel.rows) lines.push(`${item.label}: ${item.value}`)
  }
  lines.push('', `## ${t('device.groups.features')}`)
  lines.push(
    features.value
      .map((feature) => `${feature.name}: ${feature.on ? '✓' : '✗'}`)
      .join('  ')
  )
  if (fonts.value.length) {
    lines.push('', `## ${t('device.groups.fonts')}`)
    lines.push(fonts.value.join(', '))
  }
  return lines.join('\n')
}

async function writeClipboard(content: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(content)
      return true
    }
  } catch {
    /* 非安全上下文或权限被拒绝，退回 execCommand */
  }
  // HTTP 页面没有 navigator.clipboard，只能靠 execCommand：必须让 textarea 真正获得焦点
  const area = document.createElement('textarea')
  area.value = content
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '-1000px'
  area.style.opacity = '0'
  document.body.appendChild(area)
  const selection = document.getSelection()
  const previous = selection?.rangeCount ? selection.getRangeAt(0) : null
  try {
    area.focus({ preventScroll: true })
    area.select()
    area.setSelectionRange(0, content.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    if (previous && selection) {
      selection.removeAllRanges()
      selection.addRange(previous)
    }
    return ok
  } catch {
    document.body.removeChild(area)
    return false
  }
}

let toastTimer: ReturnType<typeof setTimeout> | undefined

function showToast(message: string, ok = true) {
  toast.value = { message, ok }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 2200)
}

async function copyRow(item: Row) {
  const ok = await writeClipboard(item.value)
  showToast(ok ? `${t('device.actions.copied')} ${item.label}` : t('device.actions.copyFail'), ok)
}

/** 标签里的单个词也能直接复制 */
async function copyValue(value: string) {
  const ok = await writeClipboard(value)
  showToast(ok ? `${t('device.actions.copied')} ${value}` : t('device.actions.copyFail'), ok)
}

/** 点击任意行都复制该项的值；长文本直接换行完整展示 */
function onRowClick(item: Row) {
  copyRow(item)
}

async function copyAll() {
  const ok = await writeClipboard(plainText())
  showToast(ok ? t('device.actions.copiedAll') : t('device.actions.copyFail'), ok)
}

function download(content: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function exportJson() {
  const snapshot: Record<string, unknown> = {
    capturedAt: new Date().toISOString(),
    locale: navigator.language,
    panels: Object.fromEntries(
      panels.value.map((panel) => [
        panel.tag,
        Object.fromEntries(panel.rows.map((item) => [item.label, item.value]))
      ])
    ),
    features: Object.fromEntries(features.value.map((feature) => [feature.name, feature.on])),
    fonts: fonts.value
  }
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  download(JSON.stringify(snapshot, null, 2), `device-info-${stamp}.json`, 'application/json')
  showToast(t('device.actions.exported'))
}
</script>