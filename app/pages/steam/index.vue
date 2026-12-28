<template>
  <div>
    <div class="page-head">
      <h1 class="page-title">{{ t('pages.steam.title') }}</h1>
    </div>

    <section id="dream" class="section">
      <div class="section-head">
        <h2 class="section-title">
          {{ t('pages.steam.dream.title') }}
          <a href="#dream" class="anchor-link" :aria-label="t('common.anchor')">#</a>
        </h2>
        <span class="section-desc">{{ t('pages.steam.dream.desc') }}</span>
      </div>

      <ClientOnly>
        <DreamBoard />
        <template #fallback>
          <div class="card sd-fallback">
            <p>{{ t('pages.steam.dream.empty.loading') }}</p>
          </div>
        </template>
      </ClientOnly>
    </section>
  </div>
</template>

<script setup lang="ts">
import DreamBoard from './_components/DreamBoard.vue'

const { t } = useI18n()

useHead(() => ({ title: `${t('pages.steam.title')} · ${t('site.title')}` }))
</script>

<style scoped>
.sd-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 220px;
  color: var(--muted);
  font-size: calc(14px + var(--font-scale));
}
</style>
