import { defineNuxtModule } from 'nuxt/kit'
import { defaultLocale, localeOptions } from '../app/i18n/config'

interface PageLike {
  path: string
  name?: string
  file?: string
  alias?: string | string[]
  children?: PageLike[]
}

const nonDefaultLocales = localeOptions.filter(option => option.code !== defaultLocale)
const defaultParam = localeOptions.find(option => option.code === defaultLocale)!.param
const prefixedSegments: string[] = nonDefaultLocales.map(option => option.param)

/** 只有静态叶子路由参与语言克隆；带 :param 的页面交给调用方显式跳转 */
function isStaticLeaf(page: PageLike) {
  return !!page.file && !page.children?.length && !page.path.includes(':')
}

/** 克隆出来的路由以语言段开头，用于把「源页面」与「克隆」区分开 */
function isLocalizedClone(page: PageLike) {
  const [, first] = page.path.split('/')
  return !!first && prefixedSegments.includes(first)
}

/** 路由名要唯一：把路径里非单词字符压成连字符 */
function cloneName(param: string, page: PageLike) {
  const slug = page.path === '/' ? 'index' : page.path.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '')
  return `${param}-${slug}`
}

/**
 * 语言前缀路由：页面只在 pages/ 下写一份，构建期按 i18n/config.ts 的 localeOptions 克隆出带前缀的路由。
 *
 * 新增页面、增删语言都不需要改这里或 nuxt.config.ts：
 *   pages/galgame/index.vue  →  /galgame、/en/galgame（/zh/galgame 作为等价别名）
 * 预渲染清单同样由解析后的路由表推导，不再手写。
 */
export default defineNuxtModule({
  meta: { name: 'locale-routes' },
  setup(_options, nuxt) {
    let prerenderRoutes: string[] = []

    nuxt.hook('pages:extend', (pages) => {
      const list = pages as PageLike[]
      const sources = list.filter(isStaticLeaf)

      const clones = sources.flatMap(page =>
        nonDefaultLocales.map(option => ({
          name: cloneName(option.param, page),
          path: page.path === '/' ? `/${option.param}` : `/${option.param}${page.path}`,
          file: page.file
        }))
      )

      // 默认语言挂在根路径，显式前缀作为等价别名存在，保证 /zh/xxx 直连不 404 也不产出重复页面
      for (const page of sources) {
        const existing = page.alias === undefined ? [] : (Array.isArray(page.alias) ? page.alias : [page.alias])
        const alias = page.path === '/' ? `/${defaultParam}` : `/${defaultParam}${page.path}`
        page.alias = [...existing, alias]
      }

      list.push(...clones)
    })

    nuxt.hook('pages:resolved', (pages) => {
      const routes = new Set<string>()
      const walk = (list: PageLike[]) => {
        for (const page of list) {
          if (page.children?.length) {
            walk(page.children)
            continue
          }
          if (!page.file || page.path.includes(':')) continue
          // 克隆路由自带语言前缀，已与源页面成对，这里只处理源页面
          if (isLocalizedClone(page)) continue
          routes.add(page.path)
          routes.add(page.path === '/' ? `/${defaultParam}` : `/${defaultParam}${page.path}`)
        }
      }
      walk(pages as PageLike[])
      prerenderRoutes = [...routes]
    })

    // 预渲染清单在 nitro 构建前追加：此时路由表已解析完毕，
    // 而 prerenderer 还没开始跑（nitro:init 早于 pages:resolved，不能在那里加）
    nuxt.hook('nitro:build:before', (nitro) => {
      if (nuxt.options.dev || !prerenderRoutes.length) return
      const routes = (nitro.options.prerender.routes ||= [])
      for (const route of prerenderRoutes) if (!routes.includes(route)) routes.push(route)
    })
  }
})