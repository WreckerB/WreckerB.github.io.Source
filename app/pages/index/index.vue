<template>
  <div>
    <section class="hero">
      <div class="hero-copy">
        <h1 class="hero-title">{{ t('about.hero.title') }}</h1>
        <p class="hero-lead">{{ t('about.hero.lead') }}</p>
        <ul class="point-list">
          <li v-for="point in points" :key="point">{{ t(point) }}</li>
        </ul>
      </div>

      <figure class="hero-art">
        <!-- 社区梗图：蓝色大肥鱼顶不锈钢盆，版权归原作者
             来源：https://github.com/EDMOK/blue-fish-archive -->
        <img
          src="/images/blue-fish-basin.webp"
          :alt="t('about.hero.imageAlt')"
          class="hero-mascot"
          width="196"
          height="230"
          decoding="async"
        />
      </figure>
    </section>

    <HomeWidgets />

    <section id="info" class="section">
      <div class="section-head">
        <h2 class="section-title">
          {{ t('about.info.title') }}
          <a href="#info" class="anchor-link" :aria-label="t('common.anchor')">#</a>
        </h2>
        <span class="section-desc">{{ t('about.info.desc') }}</span>
      </div>

      <div class="card about-card">
        <dl class="info-grid">
          <div class="info-item">
            <dt>{{ t('about.info.buildTime') }}</dt>
            <dd><time :datetime="config.public.buildTime">{{ buildTime }}</time></dd>
          </div>
          <div class="info-item">
            <dt>{{ t('about.info.stack') }}</dt>
            <dd>
              <a href="https://nuxt.com/" target="_blank" rel="noopener noreferrer">Nuxt 4</a>
              <span aria-hidden="true"> · </span>
              <a href="https://vuejs.org/" target="_blank" rel="noopener noreferrer">Vue 3</a>
              <span aria-hidden="true"> · </span>
              <a href="https://element-plus.org/" target="_blank" rel="noopener noreferrer">Element Plus</a>
            </dd>
          </div>
          <div class="info-item">
            <dt>{{ t('about.info.source') }}</dt>
            <dd>
              <!-- GitHub 源码仓库入口 -->
              <a
                class="github-link"
                href="https://github.com/WreckerB/WreckerB.github.io.Source"
                target="_blank"
                rel="noopener noreferrer"
                :title="t('about.info.source')"
                :aria-label="t('about.info.source')"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                </svg>
                <span>GitHub</span>
              </a>
            </dd>
          </div>
        </dl>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import HomeWidgets from './_components/HomeWidgets.vue'

const { t, locale } = useI18n()
const config = useRuntimeConfig()

useHead(() => ({ title: `${t('pages.about.title')} · ${t('site.title')}` }))

const points = ['about.hero.point1', 'about.hero.point2', 'about.hero.point3']

// 构建时间由服务端生成（UTC），挂载后按访问者设备时区与语言换算展示
const buildTime = ref('')
const formatBuildTime = () => {
  buildTime.value = new Date(config.public.buildTime).toLocaleString(locale.value, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short'
  })
}
onMounted(formatBuildTime)
watch(locale, formatBuildTime)
</script>
