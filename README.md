# WreckerB

> 面向 Galgame 玩家的轻量导航站 —— 通贩站点、工具站点、资料站点，一页直达。

[![Nuxt](https://img.shields.io/badge/Nuxt-4-00DC82?logo=nuxt.js&logoColor=white)](https://nuxt.com)
[![Vue](https://img.shields.io/badge/Vue-3-42b883?logo=vuedotjs&logoColor=white)](https://vuejs.org)

| | |
|---|---|
| 在线地址 | <https://wreckerb.github.io/> |
| 源码仓库 | <https://github.com/WreckerB/WreckerB.github.io.Source> |
| 产物仓库 | <https://github.com/WreckerB/WreckerB.github.io> |

---

## 这是什么

一个**纯静态、公开访问、无需登录**的 Galgame 资源导航页。把找游戏需要的通贩店铺、代购比价工具、评分资料库收拢到三个页面里，点开就走。

- **关于** `/` —— 项目介绍与站点导航（默认落地页）
- **旮旯** `/galgame` —— 通贩站点、工具站点、资料站点、抱枕站点四组入口
- **设备** `/device` —— 浏览器与设备信息检测

英文版挂在 `/en` 前缀下（`/en`、`/en/galgame`、`/en/device`），与中文版一一对应；`/zh/*` 作为等价别名可直接访问。

## 设计目标

| 目标 | 做法 |
|---|---|
| 极致轻量 | 没有 UI 框架、没有 `@nuxtjs/i18n`、没有状态库、没有图标库。样式与交互以原生 CSS + Vue 为主，仅少量弹层/开关组件用 Element Plus 按需引入。 |
| 访问速度快 | 静态预渲染，无运行时 API 请求。页面级 CSS 以 `_nuxt/*.css` 外链由 `<head>` 直接加载，不依赖 JS 才拿到样式。图片懒加载。 |
| 移动端适配 | 纯 CSS 媒体查询，断点 900px / 720px / 420px。375px 视口下已实测无横向滚动。 |
| 中英双语 | 自研轻量 i18n，**语言由 URL 决定**：默认语言挂在根路径，英文挂在 `/en`。每种语言各自预渲染成独立 HTML，首屏即是正确语言，无闪烁、可被索引。语言包按需加载为独立 chunk。 |
| 路由与预渲染自动化 | 页面只在 `app/pages/` 写一份，`modules/locale-routes.ts` 按 `app/i18n/config.ts` 自动克隆语言前缀路由并推导预渲染清单，新增页面或语言无需改路由/配置。 |
| 暗色模式 | CSS 变量 + `html.dark`。首屏前置脚本在绘制前定色，**无闪烁**；图标切换纯 CSS，不抖动。 |

## 技术栈

Nuxt 4（SSR / 预渲染）、Vue 3、TypeScript、原生 CSS，Element Plus 仅用于少量弹层组件（经 `@element-plus/nuxt` 按需引入）。

包管理器使用 **pnpm**，锁文件为 `pnpm-lock.yaml`（务必提交）。CI 用 `pnpm install --frozen-lockfile`，本地改依赖后记得把锁文件一起提交，否则 CI 会因锁文件过期而失败。

## 目录结构

```
.
├── app/
│   ├── app.vue                  # html[lang] 同步、主题初始化
│   ├── error.vue                # 404 / 错误页
│   ├── layouts/default.vue      # 顶栏 + 内容 + 页脚
│   ├── pages/                   # 一个目录一个页面：pages/<name>/index.vue
│   │   ├── index/               # 关于（默认落地页）
│   │   │   ├── index.vue
│   │   │   └── _components/     # 仅本页使用的组件（下划线开头，不参与路由）
│   │   ├── galgame/
│   │   │   ├── index.vue
│   │   │   └── _components/{SiteCard,SiteSection}.vue
│   │   └── device/
│   │       ├── index.vue
│   │       └── _composables/{useDeviceInfo,useSparkline}.ts
│   ├── i18n/
│   │   ├── config.ts            # ★ 语言列表与路径换算（构建期与运行期共用）
│   │   ├── preference.ts        # 语言偏好的本地读写
│   │   └── locales/
│   │       ├── zh-CN.json       # ★ 中文文案
│   │       └── en-US.json       # ★ 英文文案
│   ├── data/                    # 静态数据（非文案）
│   │   ├── sites.ts             # ★ 站点数据（增删站点改这里）
│   │   ├── quotes.ts            # 首页随机句子
│   │   └── eucjp.ts             # EUC-JP 编码（秋葉原トレーダー 用）
│   ├── components/              # 跨页面共用组件
│   │   ├── AppHeader.vue        # 顶部导航栏
│   │   ├── AppFooter.vue
│   │   └── SettingsMenu.vue     # 设置面板：语言、明暗、字体、背景
│   ├── composables/             # 跨页面共用逻辑
│   │   ├── useI18n.ts           # 轻量 i18n（语言由 route.path 判定）
│   │   ├── useTheme.ts
│   │   ├── useFont.ts
│   │   └── useBackground.ts
│   ├── plugins/
│   │   ├── i18n.ts
│   │   └── locale-preference.client.ts
│   └── assets/css/main.css      # 全局样式与设计令牌
├── modules/
│   └── locale-routes.ts         # ★ 语言前缀路由 + 预渲染清单自动生成
├── public/
│   ├── favicon.svg              # 全站图标（Nuxt 官方默认图标）
│   ├── fonts/                   # 本地字体子集
│   ├── images/
│   └── .nojekyll                # 必需：避免 Jekyll 忽略 _nuxt 目录
└── .github/workflows/deploy.yml # 自动构建并推送产物
```

`modules/` 必须放在项目根目录（不是 `app/modules/`）：Nuxt 默认只从 `rootDir/modules` 加载本地模块，`tsconfig.node.json` 也只包含该路径。

## 本地开发

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

| 命令 | 说明 |
|---|---|
| `pnpm dev` | 开发服务器 |
| `pnpm build` | 构建 SSR 版本 |
| `pnpm generate` | 生成静态站点到 `.output/public`（部署用） |
| `pnpm preview` | 预览生产构建 |
| `pnpm typecheck` | vue-tsc 类型检查 |

> **环境要求**：Node `^22.19.0 || ^24.11.0 || >=26.0.0`，pnpm `10.13.1`（版本由 `package.json` 的 `packageManager` 字段锁定，CI 与本地一致）。

## 部署

采用**双仓库**方案：

- **源码仓库** `WreckerB/WreckerB.github.io.Source` —— 本项目代码
- **产物仓库** `WreckerB/WreckerB.github.io` —— 构建后的静态文件，GitHub Pages 从这里发布

### 一次性配置

1. 在源码仓库添加 Secret `PAGES_DEPLOY_TOKEN`：
   创建 classic PAT，勾选 `repo`（或对 `WreckerB/WreckerB.github.io` 有 Contents: write 权限）。
2. 在产物仓库 `WreckerB/WreckerB.github.io` 设置 **Settings → Pages → Source → Deploy from a branch**，选 `main` 分支、根目录 `/`。
3. 把源码推送到 `main` 分支即可。

之后每次推送 `main`，[`deploy.yml`](.github/workflows/deploy.yml) 会自动：类型检查 → 构建 → 清空产物仓库旧文件 → 提交新产物 → 推送。

### 部署到子路径

若以后改为部署在 `https://wreckerb.github.io/WreckerB/` 这样的子路径，构建时设置环境变量即可，无需改代码：

```bash
NUXT_APP_BASE_URL=/WreckerB/ pnpm generate
```

## 维护指南

### 新增一个页面

1. 新建 `app/pages/<name>/index.vue`，路径即 `/name`
2. 只有本页用到的组件放 `app/pages/<name>/_components/`，逻辑放 `_composables/`（下划线开头的目录被 `pages.pattern` 排除，不会变成路由）
3. 在 `app/components/AppHeader.vue` 的 `navItems` 里加一条导航项，并在语言包补对应 `nav.*` 文案

`/en/<name>` 路由与预渲染清单由 `modules/locale-routes.ts` 自动生成，`nuxt.config.ts` 与路由文件都不需要改。

### 新增一个站点

站点图标是**在线获取**的（`https://favicon.im/{域名}`），不需要准备任何图片文件。

1. 在 [`app/data/sites.ts`](app/data/sites.ts) 追加一条记录：

```ts
{
  id: 'example',
  name: 'Example Store',
  url: 'https://example.com',
  category: 'shop',
  descKey: 'sites.example.desc',
  search: {
    options: [{ value: 'global', labelKey: 'scopes.global' }],
    build: (kw, option) => `https://example.com/search?q=${encodeURIComponent(kw)}`
  }
}
```

2. 在 `app/i18n/locales/zh-CN.json` 与 `en-US.json` 的 `sites` 段各加一条 `sites.example.desc`
3. 归入哪个分组取决于记录的 `category`（`shop` / `tool` / `info` / `pillow`），[`app/pages/galgame/index.vue`](app/pages/galgame/index.vue) 会按组渲染

> 图标取不到时（favicon.im 返回 404，或 5 秒内未加载完）卡片会自动回退为首字母文字徽章，无需额外字段。

### 修改文案

所有文案在 `app/i18n/locales/{zh-CN,en-US}.json`。两个文件的 key 必须保持一致。`{name}` 是占位符，用 `t('common.count', { n: 12 })` 传入。

### 新增一种语言

语言由 URL 前缀决定。现在只需要动两处：

1. `app/i18n/config.ts`：在 `localeOptions`、`langToLocale`、`localeToLang` 各加一条（如 `ja` → `ja-JP`）
2. 新建 `app/i18n/locales/ja-JP.json`，并在 `app/composables/useI18n.ts` 的 `localeLoaders` 里登记

路由克隆与预渲染清单都由 `modules/locale-routes.ts` 从 `localeOptions` 推导，不需要改 `nuxt.config.ts`，也不需要新建 `pages/[lang]/` 之类的页面副本。

站内链接一律用 `localePath('/galgame')` 生成为宜，不要手写带语言前缀的路径。

### 主题

颜色一律走 `app/assets/css/main.css` 顶部的 CSS 变量，明暗两套定义在 `:root` 和 `html.dark` 下，新增样式不要写死颜色。语言与明暗偏好由顶栏设置面板管理，点选即时生效并写入 `localStorage`，再次访问会自动读取；明暗支持「自动」跟随系统。

## 站点图标说明

卡片上的站点图标**不存本地**，全部在线加载：

- 来源：`https://favicon.im/{站点域名}`，由 [favicon.im](https://favicon.im) 代理抓取目标站的 favicon 并缓存
- 全部图标同源，浏览器复用同一条 HTTP/2 连接；`nuxt.config.ts` 里加了 `preconnect` 提前建连
- 加载失败或超时自动回退为首字母文字徽章（请求带 `?throw-error-on-404=true`，站点没有图标时直接返回 404 以触发回退）

各站点 favicon 的版权归原权利人所有，此处仅用于标识对应站点。

## License

MIT
