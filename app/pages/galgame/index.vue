<template>
  <div>
    <div class="page-head">
      <h1 class="page-title">{{ t('pages.galgame.title') }}</h1>
    </div>

    <SiteSection anchor-id="shop" title-key="sections.shop.title" desc-key="sections.shop.desc" :sites="shopSites" />
    <SiteSection anchor-id="tool" title-key="sections.tool.title" desc-key="sections.tool.desc" :sites="toolSites" />
    <SiteSection anchor-id="info" title-key="sections.info.title" desc-key="sections.info.desc" :sites="infoSites" />
    <SiteSection anchor-id="pillow" title-key="sections.pillow.title" desc-key="sections.pillow.desc" :sites="pillowSites" />
  </div>
</template>

<script setup lang="ts">
import { shopSites, toolSites, infoSites, pillowSites } from '~/data/sites'
import SiteSection from './_components/SiteSection.vue'

const { t } = useI18n()

useHead(() => ({ title: `${t('pages.galgame.title')} · ${t('site.title')}` }))
</script>
