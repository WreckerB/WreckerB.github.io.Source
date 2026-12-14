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
              'is-bar': row.bar !== undefined,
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
import { useDeviceInfo } from './_composables/useDeviceInfo'
import { useSparkline } from './_composables/useSparkline'

const { t } = useI18n()

useHead(() => ({ title: `${t('pages.device.title')} · ${t('site.title')}` }))

const {
  panels,
  features,
  fonts,
  onCount,
  online,
  clock,
  uptime,
  fps,
  fpsHistory,
  maxFps,
  ready,
  detecting,
  redetect,
  barWidth
} = useDeviceInfo()

const { sparkW, sparkH, bindSpark, sparkPoints, sparkArea, sparkDot } = useSparkline(fpsHistory)

/* ---------- 复制与导出 ---------- */

const toast = ref<{ message: string; ok: boolean } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | undefined

function showToast(message: string, ok = true) {
  toast.value = { message, ok }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 2200)
}

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
})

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

type Row = (typeof panels.value)[number]['rows'][number]

function copyRow(item: Row) {
  void writeClipboard(item.value).then(ok => {
    showToast(ok ? `${t('device.actions.copied')} ${item.label}` : t('device.actions.copyFail'), ok)
  })
}

/** 标签里的单个词也能直接复制 */
function copyValue(value: string) {
  void writeClipboard(value).then(ok => {
    showToast(ok ? `${t('device.actions.copied')} ${value}` : t('device.actions.copyFail'), ok)
  })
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
