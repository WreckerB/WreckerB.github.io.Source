import { buildLocalePath, readLangFromPath } from '~/i18n/config'
import { readSavedLang } from '~/i18n/preference'

/**
 * 读取本地缓存的语言偏好：
 * 访问不带语言前缀的地址时自动切到保存的语言，
 * 带 /en 等前缀的链接保持访问者的明确选择。
 */
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:mounted', () => {
    const saved = readSavedLang()
    if (!saved || saved === 'zh') return

    const route = nuxtApp.$router.currentRoute.value
    if (readLangFromPath(route.path, useRuntimeConfig().app.baseURL)) return

    navigateTo(buildLocalePath(route.path, 'en-US'), { replace: true })
  })
})