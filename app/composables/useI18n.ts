import {
  buildLocalePath,
  defaultLocale,
  langToLocale,
  localeOptions,
  readLangFromPath
} from '~/i18n/config'
import type { LangParam, LocaleCode } from '~/i18n/config'

type Dict = Record<string, any>

const localeLoaders: Record<LocaleCode, () => Promise<{ default: Dict }>> = {
  'zh-CN': () => import('~/i18n/locales/zh-CN.json'),
  'en-US': () => import('~/i18n/locales/en-US.json')
}

function messagesState() {
  return useState<Record<LocaleCode, Dict>>('i18n-messages', () => ({}) as any)
}

/** 按需加载语言包（各语言独立成 chunk，首屏只下载当前语言） */
export async function ensureLocaleLoaded(code: LocaleCode) {
  const messages = messagesState()
  if (messages.value[code]) return
  const mod = await localeLoaders[code]()
  messages.value[code] = mod.default
}

export function useI18n() {
  const route = useRoute()
  const { app } = useRuntimeConfig()
  const messages = messagesState()

  const baseURL = app.baseURL

  /** 语言完全由 URL 决定：/ 为默认语言，/en 为英文 */
  const lang = computed<LangParam | null>(() => readLangFromPath(route.path, baseURL))
  const locale = computed<LocaleCode>(() => (lang.value ? langToLocale[lang.value] : defaultLocale))

  /** 翻译：支持 'a.b.c' 路径与 {name} 占位符 */
  function t(key: string, params?: Record<string, string | number>): string {
    const dict = messages.value[locale.value]
    if (!dict) return key
    const value = key.split('.').reduce<any>((acc, part) => (acc == null ? acc : acc[part]), dict)
    if (typeof value !== 'string') return key
    if (!params) return value
    return value.replace(/\{(\w+)\}/g, (match, name) =>
      name in params ? String(params[name]) : match
    )
  }

  /**
   * 把站内绝对路径转换为目标语言的 URL。
   * 默认语言去掉语言前缀，其余语言补上前缀，保证每种语言只有一个规范地址。
   */
  function localePath(path: string, code: LocaleCode = locale.value): string {
    return buildLocalePath(path, code)
  }

  /** 切换语言：先加载语言包再跳转，避免目标页短暂显示 key */
  async function setLocale(code: LocaleCode) {
    if (code === locale.value) return
    await ensureLocaleLoaded(code)
    await navigateTo(localePath(route.path, code))
  }

  return { locale, messages, t, load: ensureLocaleLoaded, setLocale, localePath, localeOptions }
}

export { localeOptions, localeOptions as locales, defaultLocale, langToLocale }
export type { LangParam, LocaleCode }