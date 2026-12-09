<template>
  <footer class="site-footer">
    <div class="container footer-inner">
      <span>© {{ year }} {{ t('site.title') }}</span>
      <span>{{ t('footer.slogan') }}</span>
    </div>
  </footer>
</template>

<script setup lang="ts">
const { t } = useI18n()
const year = new Date().getFullYear()
</script>
