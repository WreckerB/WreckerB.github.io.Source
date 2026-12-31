import pkg from './package.json'

// 部署到子路径（如 https://user.github.io/WreckerB/）时，用 NUXT_APP_BASE_URL=/WreckerB/ 覆盖
const baseURL = process.env.NUXT_APP_BASE_URL || '/'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',

  // modules/ 下的本地模块会被自动加载（locale-routes 负责语言前缀路由）
  modules: ['@element-plus/nuxt'],

  elementPlus: {
    importStyle: 'css',
    themes: ['dark'],
    defaultLocale: 'zh-cn',
    installMethods: ['ElLoading', 'ElMessage', 'ElMessageBox', 'ElNotification']
  },

  devtools: { enabled: false },

  devServer: { host: '0.0.0.0' },

  // 关闭 Nuxt 内置实验特性与遥测，保持最简
  telemetry: false,

  css: ['~/assets/css/main.css'],

  app: {
    baseURL,
    head: {
      title: 'WreckerB',
      htmlAttrs: { lang: 'zh-CN' },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#6d4aff', media: '(prefers-color-scheme: light)' },
        { name: 'theme-color', content: '#0d1017', media: '(prefers-color-scheme: dark)' }
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        // 站点 favicon 统一来自该域名，提前建连可省掉 TLS 握手
        { rel: 'preconnect', href: 'https://favicon.im', crossorigin: '' }
      ],
      script: [
        {
          // 首屏前置执行：在样式生效前读取本地主题偏好，避免主题闪烁
          innerHTML:
            "(function(){try{var t=null;try{t=localStorage.getItem('wrecker-theme')}catch(e){}" +
            "var d=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);" +
            "document.documentElement.classList.toggle('dark',d);" +
            "document.documentElement.style.colorScheme=d?'dark':'light';}catch(e){}})()",
          tagPosition: 'head'
        },
        {
          // 字体开关：已开启过就先套用字体栈，样式表仍由 useFont 在挂载后注入，
          // 因此不会为「从未开启过」的访客下载任何字体文件
          innerHTML:
            "(function(){try{if(localStorage.getItem('wrecker-font')==='on'){" +
            "document.documentElement.classList.add('font-fancy');" +
            "localStorage.removeItem('wrecker-font-weight')}}catch(e){}})()",
          tagPosition: 'head'
        },
        {
          // 背景开关：地址在开启时已抽好并存下，这里首屏直接挂上，刷新时不会先白一下再出图
          innerHTML:
            "(function(){try{if(localStorage.getItem('wrecker-bg')==='on'){var u=localStorage.getItem('wrecker-bg-src');" +
            "if(u){var r=document.documentElement;r.style.setProperty('--bg-art-url','url(\"'+u.replace(/\"/g,'%22')+'\")');" +
            "r.classList.add('bg-art')}}}catch(e){}})()",
          tagPosition: 'head'
        }
      ]
    }
  },

  runtimeConfig: {
    public: {
      version: pkg.version,
      buildTime: new Date().toISOString(),
      // 追梦数据源地址（Cloudflare Worker 边缘代理）；留空则只读同源静态快照
      // 可用环境变量 NUXT_PUBLIC_DREAM_FEED_BASE 覆盖
      dreamFeedBase: process.env.NUXT_PUBLIC_DREAM_FEED_BASE || 'https://dream-feed.wreckerb.workers.dev',
      // Steam 徽章页跨域中转前缀：目标页面地址会直接拼在后面
      // 默认可用的公共 CORS 中转，可用环境变量 NUXT_PUBLIC_DREAM_BADGE_PROXY 换成自有 Worker
      dreamBadgeProxy: process.env.NUXT_PUBLIC_DREAM_BADGE_PROXY || 'https://proxy.cors.dev/'
    }
  },

  // 页面只写一份在 pages/ 下，_ 开头的私有目录（_components / _composables）不参与路由
  pages: {
    pattern: ['**/*.vue', '!**/_*/**/*.vue']
  },

  nitro: {
    compressPublicAssets: true,
    // 预渲染清单由 modules/locale-routes.ts 按路由表自动推导
    prerender: {
      crawlLinks: true
    }
  },

  features: {
    // 关闭 SSR 样式内联：页面级 CSS 仍输出为 _nuxt/*.css 外链，
    // 由 <head> 里的 link 直接命中，避免首屏等待 JS chunk 才拿到样式。
    inlineStyles: false
  },

  experimental: {
    payloadExtraction: true
  }
})
