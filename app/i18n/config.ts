/**
 * 语言配置：与构建期（nuxt.config / modules）和运行期共用。
 * 这里只放纯数据与纯函数，不能引用 JSON 语言包或 Vue API，
 * 否则会被打进构建期上下文。
 */

export type LocaleCode = 'zh-CN' | 'en-US'
export type LangParam = 'zh' | 'en'

export interface LocaleOption {
  code: LocaleCode
  /** URL 前缀段。默认语言挂在根路径，不使用该段 */
  param: LangParam
  /** 完整名称，用于提示 */
  label: string
  /** 短名称，用于紧凑按钮 */
  short: string
}

export const localeOptions: [LocaleOption, ...LocaleOption[]] = [
  { code: 'zh-CN', param: 'zh', label: '中文', short: '中' },
  { code: 'en-US', param: 'en', label: 'English', short: 'EN' }
]

export const defaultLocale: LocaleCode = 'zh-CN'

/** URL 段 → 语言代码 */
export const langToLocale: Record<LangParam, LocaleCode> = {
  zh: 'zh-CN',
  en: 'en-US'
}

/** 语言代码 → URL 段 */
export const localeToLang: Record<LocaleCode, LangParam> = {
  'zh-CN': 'zh',
  'en-US': 'en'
}

export const supportedLangs = Object.keys(langToLocale) as LangParam[]

/** 非默认语言才会出现在 URL 前缀里 */
export const prefixedLocales = localeOptions.filter(option => option.code !== defaultLocale)

/** 去掉部署子路径前缀（NUXT_APP_BASE_URL），把地址还原成站内路径 */
export function stripBase(path: string, baseURL = '/'): string {
  if (!baseURL || baseURL === '/') return path
  const base = baseURL.endsWith('/') ? baseURL.slice(0, -1) : baseURL
  if (path === base) return '/'
  if (path.startsWith(`${base}/`)) return path.slice(base.length)
  return path
}

/**
 * 从站内路径读取语言段：只看第一段，`/en/x` → `en`，`/` 或 `/zh/x` 之外的段返回 null。
 * 语言由 URL 决定，所以这里是全站唯一的语言来源。
 */
export function readLangFromPath(path: string, baseURL = '/'): LangParam | null {
  const [first] = stripBase(path.split(/[?#]/)[0] || '/', baseURL).split('/').filter(Boolean)
  return first && supportedLangs.includes(first as LangParam) ? (first as LangParam) : null
}

/** 站内路径 → 目标语言的规范地址：默认语言去掉前缀，其余语言补上前缀 */
export function buildLocalePath(path: string, code: LocaleCode): string {
  const bare = path.replace(/^\/(?:zh|en)(?=\/|$)/, '') || '/'
  if (code === defaultLocale) return bare
  const param = localeToLang[code]
  return bare === '/' ? `/${param}` : `/${param}${bare}`
}