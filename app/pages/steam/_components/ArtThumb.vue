<template>
  <div
    ref="host"
    class="sd-art"
    :class="{ 'is-emote': emote, 'is-previewable': previewable }"
    :title="alt"
    @click="onContainerClick"
  >
    <div v-if="pending" class="sd-art-wait" aria-hidden="true">
      <span class="sd-art-spinner"></span>
    </div>
    <el-image
      v-else-if="active"
      ref="imageRef"
      class="sd-art-img"
      :src="displaySrc"
      :fit="emote ? 'contain' : 'cover'"
      :alt="alt"
      :preview-src-list="previewable ? previewList : []"
      :initial-index="previewIndex"
      :hide-on-click-modal="true"
      show-progress
      preview-teleported
      @load="onLoad"
      @error="onError"
    >
      <template #placeholder>
        <span class="sd-art-spinner" aria-hidden="true"></span>
      </template>
    </el-image>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps<{
  itemKey: string
  src: string | null
  alt: string
  emote: boolean
  pending: boolean
  previewList: string[]
  previewIndex: number
}>()

const emit = defineEmits<{ (e: 'broken', key: string): void }>()

/** 6 秒未加载完成按失败处理 */
const TIMEOUT_MS = 6000
/** 无图 / 超时占位：无效 data URL，由 el-image 呈现默认加载失败状态 */
const FAILED_SRC = 'data:image/png;base64,'

const host = ref<HTMLElement | null>(null)
const imageRef = ref<{ showPreview: () => void } | null>(null)
const visible = ref(false)
const loaded = ref(false)
const timedOut = ref(false)

let timer: ReturnType<typeof setTimeout> | undefined
let observer: IntersectionObserver | undefined

const placeholder = computed(() => !props.src || timedOut.value || props.pending)
const displaySrc = computed(() => (placeholder.value ? FAILED_SRC : (props.src as string)))
const active = computed(() => visible.value || loaded.value)
const previewable = computed(() => Boolean(props.src) && !props.pending && props.previewList.length > 0)

/** 整个图片框都是点击预览热区：点框内空白/表情周围也能打开预览（点图片本身由 el-image 内部处理） */
function onContainerClick(event: MouseEvent) {
  if (!previewable.value) return
  const target = event.target as Element | null
  if (target && target.closest('.el-image__inner')) return
  imageRef.value?.showPreview()
}

function clearTimer() {
  if (timer !== undefined) {
    clearTimeout(timer)
    timer = undefined
  }
}

function arm() {
  clearTimer()
  if (!props.src || props.pending || loaded.value || timedOut.value || !visible.value) return
  timer = setTimeout(() => {
    if (loaded.value) return
    timedOut.value = true
    emit('broken', props.itemKey)
  }, TIMEOUT_MS)
}

function onLoad() {
  loaded.value = true
  clearTimer()
}

function onError() {
  // 占位地址触发的 error 不再上报，避免循环
  if (placeholder.value) return
  clearTimer()
  emit('broken', props.itemKey)
}

watch(
  () => props.src,
  () => {
    loaded.value = false
    timedOut.value = false
    arm()
  }
)

onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') {
    visible.value = true
    arm()
    return
  }
  observer = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        visible.value = entry.isIntersecting
        if (entry.isIntersecting) arm()
        else if (!loaded.value) clearTimer()
      }
    },
    { rootMargin: '120px' }
  )
  if (host.value) observer.observe(host.value)
})

onBeforeUnmount(() => {
  clearTimer()
  observer?.disconnect()
})
</script>

<style scoped>
.sd-art {
  --sd-art-bg: #eef0f5;

  position: relative;
  flex-shrink: 0;
  width: 90px;
  height: 55px;
  border-radius: 8px;
  /* 统一铺一层很浅的灰底，白色/透明图也能分辨出缩略图范围 */
  background: var(--sd-art-bg);
  overflow: hidden;
}

:global(html.dark .sd-art) {
  --sd-art-bg: #2a2b36;
}

.sd-art.is-previewable {
  cursor: pointer;
}

.sd-art-img {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  overflow: hidden;
}

.sd-art-img :deep(.el-image__inner) {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: inherit;
}

/* 与「旮旯」站点图标一致的加载占位：空白底 + 旋转圆环 */
.sd-art-img :deep(.el-image__wrapper) {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--sd-art-bg);
}

.sd-art-img :deep(.el-image__error) {
  background: var(--sd-art-bg);
  color: var(--muted);
  font-size: calc(11px + var(--font-scale));
}

.sd-art.is-emote .sd-art-img {
  display: flex;
  align-items: center;
  justify-content: center;
}

.sd-art.is-emote .sd-art-img :deep(.el-image__inner) {
  width: 36px;
  height: 36px;
  object-fit: contain;
  image-rendering: pixelated;
}

.sd-art-wait {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  background: var(--sd-art-bg);
}

.sd-art-spinner {
  display: block;
  width: 18px;
  height: 18px;
  border: 2px solid var(--border-strong);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: sd-art-spin 0.7s linear infinite;
}

@keyframes sd-art-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 1024px) {
  .sd-art {
    width: 72px;
    height: 44px;
  }

  .sd-art.is-emote .sd-art-img :deep(.el-image__inner) {
    width: 30px;
    height: 30px;
  }
}

@media (max-width: 860px) {
  .sd-art {
    width: 60px;
    height: 37px;
    border-radius: 6px;
  }

  .sd-art.is-emote .sd-art-img :deep(.el-image__inner) {
    width: 24px;
    height: 24px;
  }
}

@media (max-width: 720px) {
  .sd-art {
    width: 90px;
    height: 55px;
    border-radius: 8px;
  }

  .sd-art.is-emote .sd-art-img :deep(.el-image__inner) {
    width: 36px;
    height: 36px;
  }
}
</style>
