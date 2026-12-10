<template>
  <div class="home-widgets">
    <article class="home-card quote-card">
      <div class="home-card-head">
        <span class="home-card-label">{{ t('about.quote.label') }}</span>
        <button type="button" class="home-card-action" @click="nextQuote">
          {{ t('about.quote.next') }}
        </button>
      </div>

      <blockquote class="quote-body" aria-live="polite">
        <p>{{ quoteText }}</p>
      </blockquote>
    </article>

    <article class="home-card random-card">
      <div class="home-card-head">
        <span class="home-card-label">{{ t('about.random.label') }}</span>
        <button type="button" class="home-card-action" @click="shuffleSite">
          {{ t('about.random.shuffle') }}
        </button>
      </div>

      <div class="random-site" aria-live="polite">
        <div class="random-title-row">
          <h3 class="random-name">{{ randomSite.name }}</h3>
          <span class="random-category">{{ categoryLabel }}</span>
        </div>
        <p class="random-desc">{{ t(randomSite.descKey) }}</p>
      </div>

      <a class="random-link" :href="randomSite.url" target="_blank" rel="noopener noreferrer">
        {{ t('about.random.visit') }}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M7 17 17 7M9 7h8v8" />
        </svg>
      </a>
    </article>
  </div>
</template>

<script setup lang="ts">
import { infoSites, pillowSites, shopSites, toolSites } from '~/utils/sites'
import { quotes } from '~/utils/quotes'

const { t, locale } = useI18n()

// 覆盖站点页的全部条目，旮旯页里展示的站点都能被随机到
const allSites = [...shopSites, ...toolSites, ...infoSites, ...pillowSites]

/** 用 useState 让服务端选中的内容随 payload 一起下发，避免 hydration 不一致 */
const quoteIndex = useState('home-quote-index', () => Math.floor(Math.random() * quotes.length))
const siteIndex = useState('home-random-site-index', () => Math.floor(Math.random() * allSites.length))

const quote = computed(() => quotes[quoteIndex.value] ?? quotes[0]!)
const quoteText = computed(() => (locale.value === 'en-US' ? quote.value.en : quote.value.zh))

const randomSite = computed(() => allSites[siteIndex.value] ?? allSites[0]!)
const categoryLabel = computed(() => t(`sections.${randomSite.value.category}.title`))

const nextQuote = () => {
  quoteIndex.value = (quoteIndex.value + 1) % quotes.length
}

const shuffleSite = () => {
  if (allSites.length < 2) return
  let next = siteIndex.value
  while (next === siteIndex.value) next = Math.floor(Math.random() * allSites.length)
  siteIndex.value = next
}
</script>
