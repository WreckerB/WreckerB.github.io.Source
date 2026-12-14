<template>
  <div ref="root" class="settings">
    <button
      type="button"
      class="icon-btn"
      :title="t('settings.title')"
      :aria-label="t('settings.title')"
      :aria-expanded="open"
      aria-haspopup="dialog"
      @click="togglePanel"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="3.2" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.9 19.3a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.7 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9.1a1.7 1.7 0 0 0 1-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9.1a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.56 1z" />
      </svg>
    </button>

    <div v-if="open" class="settings-panel" role="dialog" :aria-label="t('settings.title')">
      <div class="settings-group">
        <span class="settings-label">{{ t('settings.language') }}</span>
        <div class="settings-options">
          <button
            v-for="option in localeOptions"
            :key="option.code"
            type="button"
            class="settings-option"
            :class="{ 'is-selected': option.code === locale }"
            @click="selectLanguage(option.param, option.code)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>

      <div class="settings-group">
        <span class="settings-label">{{ t('settings.theme') }}</span>
        <div class="settings-options settings-options-3">
          <button
            v-for="option in themeOptions"
            :key="option.value"
            type="button"
            class="settings-option"
            :class="{ 'is-selected': mode === option.value }"
            @click="setMode(option.value)"
          >
            {{ t(option.labelKey) }}
          </button>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-switch-row">
          <span class="settings-switch-name">{{ t('settings.font') }}</span>
          <ElSwitch
            class="settings-switch"
            :model-value="fontBusy ? fontSwitchPreview : fontEnabled"
            :loading="fontLoading"
            :aria-label="t('settings.font')"
            @change="onFontSwitch"
          />
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-switch-row">
          <span class="settings-switch-name">{{ t('settings.background') }}</span>
          <ElSwitch
            class="settings-switch"
            :model-value="bgBusy ? bgSwitchPreview : bgEnabled"
            :loading="bgLoading"
            :aria-label="t('settings.background')"
            @change="onBgSwitch"
          />
        </div>
        <button
          type="button"
          class="settings-action"
          :disabled="!bgEnabled || bgRefreshing"
          @click="onBgRefresh"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            :class="{ 'is-spinning': bgRefreshing }"
          >
            <path d="M21 12a9 9 0 1 1-3.2-6.9" />
            <path d="M21 4v5h-5" />
          </svg>
          {{ bgRefreshing ? t('settings.bgRefreshing') : t('settings.bgRefresh') }}
        </button>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="maskText" class="ui-loading-mask" role="status" aria-live="polite">
        <span class="ui-loading-spinner" aria-hidden="true"></span>
        <span class="ui-loading-text">{{ maskText }}</span>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import type { LangParam, LocaleCode } from '~/composables/useI18n'
import { saveLangPref } from '~/composables/useI18n'
import type { ThemeMode } from '~/composables/useTheme'

const { t, locale, localeOptions, setLocale } = useI18n()
const { mode, setMode } = useTheme()
const { enabled: fontEnabled, loading: fontLoading, busy: fontBusy, setEnabled: setFontEnabled } = useFont()
const { enabled: bgEnabled, loading: bgLoading, busy: bgBusy, refreshing: bgRefreshing, setEnabled: setBgEnabled, refresh: refreshBg } = useBackground()

/** 遮罩延迟显示期间开关也要立刻给出反馈，先按点击后的目标状态显示 */
const fontSwitchPreview = ref(false)
const bgSwitchPreview = ref(false)

const onFontSwitch = (value: string | number | boolean) => {
  const next = Boolean(value)
  fontSwitchPreview.value = next
  void setFontEnabled(next).finally(() => {
    fontSwitchPreview.value = false
  })
}

const onBgSwitch = (value: string | number | boolean) => {
  const next = Boolean(value)
  bgSwitchPreview.value = next
  void setBgEnabled(next)
    .then(() => {
      // 图源全被墙掉时不静默失败，否则用户只会看到开关自己弹回去
      if (next && !bgEnabled.value) ElMessage.warning(t('settings.bgFailed'))
    })
    .finally(() => {
      bgSwitchPreview.value = false
    })
}

/** 换一张：不动开关、不盖遮罩，失败时仅提示，当前这张继续留着 */
const onBgRefresh = () => {
  void refreshBg().then(ok => {
    if (!ok && bgEnabled.value) ElMessage.warning(t('settings.bgFailed'))
  })
}

/** 两种加载共用同一张遮罩；同时进行时以先触发的字体为准，避免叠两层 */
const maskText = computed(() => {
  if (fontLoading.value) return t('settings.fontLoading')
  if (bgLoading.value) return t('settings.bgLoading')
  return ''
})

const open = ref(false)
const root = ref<HTMLElement | null>(null)

const themeOptions: { value: ThemeMode; labelKey: string }[] = [
  { value: 'auto', labelKey: 'settings.auto' },
  { value: 'light', labelKey: 'settings.light' },
  { value: 'dark', labelKey: 'settings.dark' }
]

const togglePanel = () => {
  open.value = !open.value
}

const selectLanguage = (param: LangParam, code: LocaleCode) => {
  saveLangPref(param)
  if (code !== locale.value) setLocale(code)
}

const onDocumentClick = (event: MouseEvent) => {
  if (open.value && root.value && !root.value.contains(event.target as Node)) {
    open.value = false
  }
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') open.value = false
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onKeydown)
})
</script>
