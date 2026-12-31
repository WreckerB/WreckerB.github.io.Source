<template>
  <section class="sd-board card" :aria-busy="loading">
    <!-- 顶部：搜索、账号过滤与榜单信息 -->
    <div class="sd-head" :aria-busy="accountLoading">
      <div class="site-search sd-search">
        <el-select
          v-model="column"
          class="scope-select"
          :aria-label="t('pages.steam.dream.sortLabel')"
        >
          <el-option
            v-for="m in MODE_COLUMNS"
            :key="m"
            :label="modeLabel(m)"
            :value="m"
          />
        </el-select>
        <input
          ref="searchEl"
          v-model="term"
          type="search"
          class="sd-search-input"
          :placeholder="t('pages.steam.dream.searchPlaceholder')"
          :aria-label="t('pages.steam.dream.searchPlaceholder')"
          autocomplete="off"
          spellcheck="false"
        />
        <button type="button" class="search-btn sd-search-btn" :aria-label="t('pages.steam.dream.searchAction')" @click="focusSearch">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.2-3.2" />
          </svg>
        </button>
      </div>

      <!-- Steam 账号过滤：读取公开徽章页，隐藏该账号已合成徽章的游戏 -->
      <form class="sd-account-form" @submit.prevent="submitAccount()">
        <span class="sd-account-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c0-3.3 3.6-6 8-6s8 2.7 8 6" />
          </svg>
        </span>
        <input
          ref="accountEl"
          v-model="accountInput"
          class="sd-account-input"
          type="search"
          :placeholder="t('pages.steam.dream.account.placeholder')"
          :aria-label="t('pages.steam.dream.account.placeholder')"
          autocomplete="off"
          spellcheck="false"
          :disabled="accountLoading"
        />
        <button
          type="submit"
          class="sd-account-submit"
          :disabled="accountLoading"
          :aria-label="accountLoading ? t('pages.steam.dream.account.loading') : t('pages.steam.dream.account.action')"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.2-3.2" />
          </svg>
        </button>
      </form>

      <p v-if="accountError" class="sd-account-msg is-error" role="alert">
        {{ t(`pages.steam.dream.account.errors.${accountError}`) }}
      </p>
      <p v-else-if="account" class="sd-account-msg">
        <a
          v-if="account.profileUrl"
          class="sd-account-user"
          :href="account.profileUrl"
          target="_blank"
          rel="noopener noreferrer"
        >{{ account.name }}</a>
        <span v-else class="sd-account-user">{{ account.name }}</span>
        <span class="sd-account-sep" aria-hidden="true">·</span>
        <span>{{ t('pages.steam.dream.account.crafted', { n: account.appIds.length }) }}</span>
        <span class="sd-account-sep" aria-hidden="true">·</span>
        <span>{{ t('pages.steam.dream.account.hiddenBefore') }}<b class="sd-account-hidden">{{ hiddenCount }}</b>{{ t('pages.steam.dream.account.hiddenAfter') }}</span>
      </p>
      <p v-else class="sd-account-msg is-hint">
        {{ t('pages.steam.dream.account.hint') }}
      </p>

      <div class="sd-tools">
        <button
          type="button"
          class="sd-detail-btn sd-icon-btn sd-fav-filter"
          :class="{ 'is-active': favoritesOnly }"
          :aria-label="t('pages.steam.dream.favorites.filter')"
          :aria-pressed="favoritesOnly"
          @click="favoritesOnly = !favoritesOnly"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 3.5l2.63 5.33 5.87.85-4.25 4.14 1 5.85L12 16.9l-5.25 2.77 1-5.85L3.5 9.68l5.87-.85L12 3.5z" />
          </svg>
        </button>

        <button
          v-if="favorites.length > 0"
          type="button"
          class="sd-detail-btn sd-icon-btn sd-fav-clear"
          :aria-label="t('pages.steam.dream.favorites.clear')"
          @click="clearFavorites()"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 6h18" />
            <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            <path d="M10 11v6M14 11v6" />
          </svg>
        </button>

        <button
          type="button"
          class="sd-detail-btn sd-inspect"
          :disabled="!detail || !moreModel"
          @click="openMore"
        >
          {{ t('pages.steam.dream.inspect') }}
        </button>

        <span class="sd-meta">
          <span class="sd-count">
            <b class="sd-count-num">{{ formattedCount }}</b> {{ t('pages.steam.dream.countUnit') }}
          </span>

          <span v-if="updatedText" class="sd-updated-sep" aria-hidden="true">·</span>

          <span v-if="updatedText" class="sd-updated" :title="t('pages.steam.dream.updatedHint')">
            {{ t('pages.steam.dream.updated', { time: updatedText }) }}
          </span>
        </span>
      </div>
    </div>

    <!-- 列表区：表头 + 可滚动榜单 -->
    <div v-if="loading && rowViews.length === 0" class="sd-empty">
      {{ t('pages.steam.dream.empty.loading') }}
    </div>
    <div v-else-if="rowViews.length === 0" class="sd-empty">
      {{ emptyMessage ? t(`pages.steam.dream.empty.${emptyMessage}`) : t('pages.steam.dream.empty.none') }}
    </div>
    <div v-else class="sd-list-wrap">
      <div ref="listEl" class="sd-list" role="table" :aria-label="t('pages.steam.dream.title')" @scroll.passive="onListScroll">
        <div class="sd-grid sd-thead" role="row">
          <span class="sd-th sd-th-rank" role="columnheader">{{ labels.rank }}</span>
          <span class="sd-th sd-th-game" role="columnheader">{{ labels.game }}</span>
          <span class="sd-th" role="columnheader">{{ labels.cost }}</span>
          <button
            type="button"
            class="sd-th sd-th-btn"
            :class="{ 'is-active': saleSide === 0 }"
            role="columnheader"
            @click="saleSide = 0"
          >
            {{ labels.instant }}
          </button>
          <button
            type="button"
            class="sd-th sd-th-btn"
            :class="{ 'is-active': saleSide === 1 }"
            role="columnheader"
            @click="saleSide = 1"
          >
            {{ labels.listed }}
          </button>
          <button
            type="button"
            class="sd-th sd-th-btn"
            :class="{ 'is-active': column === 4 }"
            role="columnheader"
            @click="chooseMode(4)"
          >
            {{ ratioHeader }}{{ column === 4 ? ' ↓' : '' }}
          </button>
          <button
            type="button"
            class="sd-th sd-th-btn"
            :class="{ 'is-active': column === 5 }"
            role="columnheader"
            @click="chooseMode(5)"
          >
            {{ labels.chance }}{{ column === 5 ? ' ↓' : '' }}
          </button>
          <button
            type="button"
            class="sd-th sd-th-btn"
            :class="{ 'is-active': column === 7 }"
            role="columnheader"
            @click="chooseMode(7)"
          >
            {{ lastHeader }}{{ column === 7 ? ' ↓' : '' }}
          </button>
        </div>

        <div
          v-for="(row, ri) in rowViews"
          :key="row.appid"
          class="sd-row"
          :class="{ 'is-selected': current === String(row.appid) }"
          role="row"
        >
          <div class="sd-grid sd-row-head" @click="selectGame(row.appid)">
            <span class="sd-rank" :class="ri < 3 ? `is-top is-top-${ri + 1}` : ''">{{ ri + 1 }}</span>
            <div class="sd-game-wrap">
              <a
                class="sd-game-title"
                :href="row.exchangeUrl"
                target="_blank"
                rel="noopener noreferrer"
                :title="t('pages.steam.dream.viewOnExchange', { name: row.title })"
                @click.stop
              >{{ row.title }}</a>
              <span v-if="row.anyHit" class="sd-anyhit">{{ t('pages.steam.dream.anyHit', { pct: row.anyHit }) }}</span>
              <button
                type="button"
                class="sd-fav-btn"
                :class="{ 'is-active': isFavorite(row.appid) }"
                :aria-label="isFavorite(row.appid) ? t('pages.steam.dream.favorites.remove', { name: row.title }) : t('pages.steam.dream.favorites.add', { name: row.title })"
                :aria-pressed="isFavorite(row.appid)"
                @click.stop="toggleFavorite(row.appid)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 3.5l2.63 5.33 5.87.85-4.25 4.14 1 5.85L12 16.9l-5.25 2.77 1-5.85L3.5 9.68l5.87-.85L12 3.5z" />
                </svg>
              </button>
            </div>
          </div>

          <div
            v-for="(tg, si) in row.targets"
            :key="tg.key"
            class="sd-grid sd-target"
            :class="{ 'is-slot': current === String(row.appid) && slot === si }"
            role="row"
            @click="selectTarget(row.appid, si)"
          >
            <span class="sd-col-rank" aria-hidden="true"></span>
            <div class="sd-item">
              <ArtThumb
                :item-key="tg.key"
                :src="tg.art ? tg.art.primary : null"
                :alt="tg.short"
                :emote="tg.art ? isEmote(tg.art.primary) : false"
                :pending="tg.artPending"
                :preview-list="row.previews"
                :preview-index="tg.previewIndex"
                @broken="reportArtBroken"
              />
              <span class="sd-badge" :class="`tone-${tg.tone}`">{{ tg.badge }}</span>
              <a
                class="sd-item-name"
                :class="{ 'is-active': current === String(row.appid) && slot === si }"
                :href="tg.steamUrl"
                target="_blank"
                rel="noopener noreferrer"
                :title="t('pages.steam.dream.viewOnSteam', { name: tg.short })"
                @click.stop="selectTarget(row.appid, si)"
              >
                {{ tg.name }}
              </a>
            </div>

            <div class="sd-cell sd-cell-cost" :data-label="labels.cost">
              <span class="sd-val" :class="cellClass(tg.cost)">{{ tg.cost.text }}</span>
            </div>
            <div class="sd-cell sd-cell-instant" :data-label="labels.instant">
              <span class="sd-val" :class="cellClass(tg.instant)">{{ tg.instant.text }}</span>
              <span v-if="tg.instant.age" class="sd-age">{{ tg.instant.age }}</span>
            </div>
            <div class="sd-cell sd-cell-listed" :data-label="labels.listed">
              <span class="sd-val" :class="cellClass(tg.listed)">{{ tg.listed.text }}</span>
              <span v-if="tg.listed.age" class="sd-age">{{ tg.listed.age }}</span>
            </div>
            <div class="sd-cell sd-cell-ratio" :data-label="ratioHeader">
              <span class="sd-val" :class="cellClass(tg.ratio)">{{ tg.ratio.text }}</span>
            </div>
            <div class="sd-cell sd-cell-chance" :data-label="labels.chance">
              <span class="sd-val" :class="cellClass(tg.chance)">{{ tg.chance.text }}</span>
            </div>
            <div v-if="column === 7" class="sd-cell sd-cell-risk" :data-label="lastHeader">
              <template v-if="tg.risk !== undefined">
                <span class="sd-risk-val">{{ tg.risk }}</span>
                <span v-if="tg.riskNote" class="sd-risk-note">{{ tg.riskNote }}</span>
              </template>
            </div>
            <div v-else class="sd-cell sd-cell-volume" :data-label="lastHeader">
              <span v-if="tg.last" class="sd-val" :class="cellClass(tg.last)">{{ tg.last.text }}</span>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        class="sd-top"
        :class="{ 'is-visible': showTop }"
        :aria-label="t('pages.steam.dream.backTop')"
        :title="t('pages.steam.dream.backTop')"
        :aria-hidden="!showTop"
        :tabindex="showTop ? 0 : -1"
        @click="scrollToTop"
      >
        <svg class="sd-top-ring" viewBox="0 0 40 40" aria-hidden="true">
          <circle class="sd-top-track" cx="20" cy="20" r="18" />
          <circle ref="ringEl" class="sd-top-bar" cx="20" cy="20" r="18" stroke-dasharray="113.1" stroke-dashoffset="113.1" />
        </svg>
        <svg class="sd-top-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 19V5" />
          <path d="m5 12 7-7 7 7" />
        </svg>
      </button>
    </div>

    <!-- 底部详情栏 -->
    <div class="sd-footer">
      <div class="sd-detail">
        <template v-if="detail">
          <p class="sd-detail-hit">{{ t('pages.steam.dream.detail.hit', { name: detail.name }) }}</p>
          <p class="sd-detail-quotes">
            <span>{{ t('pages.steam.dream.detail.instantPrefix') }}{{ detail.buyResult }}</span>
            <span class="sd-detail-sep" aria-hidden="true">·</span>
            <span>{{ t('pages.steam.dream.detail.listedPrefix') }}{{ detail.sellResult }}</span>
          </p>
        </template>
        <p v-else class="sd-detail-hit sd-detail-placeholder">—</p>
      </div>

      <div class="sd-detail sd-detail-mid">
        <template v-if="detail && detail.avg">
          <p class="sd-detail-avg">{{ detail.avg }}</p>
          <p class="sd-detail-five">{{ detail.five }}</p>
        </template>
        <p v-else-if="detail && detail.pending" class="sd-detail-pending">
          {{ t('pages.steam.dream.detail.pendingProfit') }}
        </p>
      </div>

      <div class="sd-detail sd-detail-side">
        <p v-if="detail" class="sd-detail-status">{{ detail.quoteStatus }}</p>
        <a
          class="sd-credit"
          href="https://tastyrock.com/"
          target="_blank"
          rel="noopener noreferrer"
        >Data by TastyRock</a>
      </div>
    </div>

    <!-- 核验明细弹层 -->
    <Teleport to="body">
      <div v-if="moreOpen && moreModel" class="sd-modal" role="dialog" aria-modal="true" :aria-label="moreModel.title">
        <div class="sd-modal-backdrop" @click="moreOpen = false"></div>
        <div class="sd-modal-panel">
          <div class="sd-modal-head">
            <h2 class="sd-modal-title">{{ moreModel.title }}</h2>
            <button type="button" class="sd-modal-close" :aria-label="t('pages.steam.dream.close')" @click="moreOpen = false">
              ×
            </button>
          </div>
          <pre class="sd-modal-body">{{ moreModel.body }}</pre>
          <div v-if="moreModel.credit" class="sd-modal-foot">
            <a
              class="sd-credit"
              href="https://tastyrock.com/"
              target="_blank"
              rel="noopener noreferrer"
            >Data by TastyRock</a>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ArtThumb from './ArtThumb.vue'
import { MODE_COLUMNS, useDreamBoard } from '../_composables/useDreamBoard'
import type { ModeColumn } from '../_composables/useDreamBoard'
import type { CellView } from '../_lib/boardDisplay'
import { cnDateTime } from '../_lib/boardDisplay'

const { t } = useI18n()

const {
  loading,
  term,
  column,
  saleSide,
  current,
  slot,
  rowViews,
  generated,
  detail,
  moreModel,
  emptyMessage,
  accountInput,
  account,
  accountLoading,
  accountError,
  hiddenCount,
  queryAccount,
  favorites,
  favoritesOnly,
  isFavorite,
  toggleFavorite,
  clearFavorites,
  selectGame,
  selectTarget,
  reportArtBroken
} = useDreamBoard()

const moreOpen = ref(false)
const searchEl = ref<HTMLInputElement | null>(null)
const accountEl = ref<HTMLInputElement | null>(null)

const listEl = ref<HTMLElement | null>(null)
const ringEl = ref<SVGCircleElement | null>(null)
const showTop = ref(false)

const RING_LEN = 2 * Math.PI * 18
const RING_GAP = 0.35
const ringLen = RING_LEN - RING_GAP

/** 当前已滚动的比例（0~1），驱动按钮圆环进度；普通变量，不进响应式 */
let scrollRatio = 0

function updateScroll() {
  const el = listEl.value
  if (!el) {
    scrollRatio = 0
    showTop.value = false
    return
  }
  const max = el.scrollHeight - el.clientHeight
  scrollRatio = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0
  showTop.value = el.scrollTop > 160 && max > 0
}

function syncRing() {
  const ring = ringEl.value
  if (!ring) return
  ring.style.strokeDasharray = `${ringLen} ${RING_LEN}`
  ring.style.strokeDashoffset = String(ringLen * (1 - scrollRatio))
}

/** 滚动时直接写 SVG 描边，避免整表重渲染，圆环跟手更新 */
function onListScroll() {
  updateScroll()
  syncRing()
}

function scrollToTop() {
  listEl.value?.scrollTo({ top: 0, behavior: 'smooth' })
  showTop.value = false
}

// 搜索/切换排序后内容变短、滚动位置被重置时同步收掉按钮
watch(rowViews, () => {
  updateScroll()
  syncRing()
}, { flush: 'post' })

onMounted(() => {
  updateScroll()
  syncRing()
})

function isEmote(url: string): boolean {
  return url.includes('/emoticon/')
}

function modeLabel(mode: ModeColumn): string {
  return t(`pages.steam.dream.modes.${mode}`)
}

function chooseMode(mode: ModeColumn) {
  column.value = mode
}

function focusSearch() {
  searchEl.value?.focus()
}

function submitAccount() {
  if (!accountInput.value.trim()) {
    accountEl.value?.focus()
    return
  }
  void queryAccount()
}

function cellClass(cell: CellView): string[] {
  return [
    `size-${cell.size}`,
    cell.muted ? 'is-muted' : '',
    cell.accent ? 'is-accent' : ''
  ].filter(Boolean)
}

const formattedCount = computed(() => rowViews.value.length.toLocaleString('en-US'))

/** 榜单生成时间（北京时间 MM-DD HH:MM），未加载到数据时不显示 */
const updatedText = computed(() => (generated.value > 0 ? cnDateTime(generated.value) : ''))

const labels = computed(() => ({
  rank: t('pages.steam.dream.headers.rank'),
  game: t('pages.steam.dream.headers.game'),
  cost: t('pages.steam.dream.headers.cost'),
  instant: t('pages.steam.dream.headers.instant'),
  listed: t('pages.steam.dream.headers.listed'),
  chance: t('pages.steam.dream.headers.chance'),
  volume: t('pages.steam.dream.headers.volume'),
  avgReturn: t('pages.steam.dream.headers.avgReturn')
}))

const ratioHeader = computed(() =>
  t(saleSide.value === 0 ? 'pages.steam.dream.headers.ratioInstant' : 'pages.steam.dream.headers.ratioAsk')
)
const lastHeader = computed(() =>
  column.value === 7 ? labels.value.avgReturn : labels.value.volume
)

function openMore() {
  if (!detail.value || !moreModel.value) return
  moreOpen.value = true
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && moreOpen.value) moreOpen.value = false
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.sd-board,
.sd-modal {
  --sd-accent: var(--primary);
  --sd-accent-soft: var(--primary-soft);
  --sd-accent-line: color-mix(in srgb, var(--primary) 20%, transparent);
  --sd-selected: color-mix(in srgb, var(--primary) 8%, transparent);
  --sd-row-line: var(--border);
  --sd-head-bg: var(--surface-2);
  --sd-cell-muted: var(--muted);
  --sd-risk-note: var(--muted);
  --sd-badge-rare-bg: #ffd0d0;
  --sd-badge-rare-fg: #93201f;
  --sd-badge-uncommon-bg: #d3edc2;
  --sd-badge-uncommon-fg: #2f5f1c;
  --sd-badge-common-bg: #cdd2e0;
  --sd-badge-common-fg: #2f313c;
  --sd-rank-1: #ffda93;
  --sd-rank-2: #ced3e1;
  --sd-rank-3: #e3aa94;
  --sd-fav: #e59a00;
  --sd-fav-soft: color-mix(in srgb, #e59a00 12%, transparent);
  --sd-fav-line: color-mix(in srgb, #e59a00 45%, transparent);
  --sd-danger: #c2413f;
  --sd-danger-soft: color-mix(in srgb, #c2413f 10%, transparent);
  --sd-danger-line: color-mix(in srgb, #c2413f 50%, transparent);
}

.sd-board {
  position: relative;
}

:global(html.dark .sd-board),
:global(html.dark .sd-modal) {
  --sd-selected: color-mix(in srgb, var(--primary) 16%, transparent);
  --sd-row-line: #2c2b35;
  --sd-head-bg: #20212a;
  --sd-cell-muted: #c5c0cf;
  --sd-risk-note: #a79fba;
  --sd-fav: #ffc857;
  --sd-fav-soft: color-mix(in srgb, #ffc857 16%, transparent);
  --sd-fav-line: color-mix(in srgb, #ffc857 45%, transparent);
  --sd-danger: #ff9d98;
  --sd-danger-soft: color-mix(in srgb, #ff9d98 14%, transparent);
  --sd-danger-line: color-mix(in srgb, #ff9d98 50%, transparent);
}

/* 壁纸模式下工具栏、表头、底部栏保持一致的浅玻璃色调；
   表头需要盖住滚动内容，所以比工具栏/底栏更实（几乎不透明）+ 毛玻璃 */
:global(html.bg-art .sd-head),
:global(html.bg-art .sd-footer) {
  background: color-mix(in srgb, var(--surface) 85%, transparent);
}

:global(html.bg-art .sd-thead) {
  background: color-mix(in srgb, var(--surface) 98%, transparent);
  backdrop-filter: blur(12px) saturate(1.05);
}

/* ---------- 顶部（搜索 / 账号过滤 / 榜单信息） ---------- */
.sd-head {
  display: grid;
  grid-template-columns: minmax(0, 440px) minmax(0, 1fr);
  align-items: center;
  gap: 10px 14px;
  padding: 14px 18px 12px;
  border-bottom: 1px solid var(--sd-row-line);
}

.sd-tools {
  grid-column: 2;
  grid-row: 1;
  justify-self: end;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 4px 12px;
  min-width: 0;
}

.sd-meta {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 2px 5px;
  min-width: 0;
}

.sd-updated-sep {
  color: var(--muted);
  font-size: calc(12.5px + var(--font-scale));
  opacity: 0.65;
}

.sd-account-form {
  grid-column: 1;
  grid-row: 2;
  display: flex;
  width: 100%;
  align-items: stretch;
  min-width: 0;
  min-height: 38px;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  transition: border-color 0.18s var(--ease), background-color 0.18s var(--ease),
    box-shadow 0.18s var(--ease);
}

.sd-account-form:hover {
  border-color: var(--border-strong);
}

.sd-account-form:focus-within {
  border-color: var(--sd-accent);
  background: var(--surface);
  box-shadow: 0 0 0 3px var(--sd-accent-soft);
}

.sd-account-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: 0 0 0 12px;
  color: var(--muted);
  transition: color 0.18s var(--ease);
}

.sd-account-form:focus-within .sd-account-icon {
  color: var(--sd-accent);
}

.sd-account-icon svg {
  width: 15px;
  height: 15px;
}

.sd-account-input {
  flex: 1 1 0;
  width: auto;
  min-width: 0;
  padding: 0 8px 0 8px;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: var(--card-input-font-size);
  -webkit-appearance: none;
  appearance: none;
}

.sd-account-input::placeholder {
  color: var(--muted);
  font-size: var(--card-control-font-size);
}

.sd-account-input::-webkit-search-cancel-button {
  cursor: pointer;
}

.sd-account-input:disabled {
  cursor: wait;
}

.sd-account-submit {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 13px;
  border: 0;
  background: var(--sd-accent);
  color: var(--primary-contrast);
  cursor: pointer;
  transition: background-color 0.15s var(--ease);
}

.sd-account-submit svg {
  width: 15px;
  height: 15px;
}

.sd-account-submit:hover:not(:disabled) {
  background: var(--primary-hover);
}

.sd-account-submit:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.sd-account-msg {
  grid-column: 2;
  grid-row: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: flex-end;
  gap: 4px 5px;
  min-width: 0;
  max-width: 100%;
  margin: 0;
  color: var(--muted);
  font-size: calc(12.5px + var(--font-scale));
  font-variant-numeric: tabular-nums;
  line-height: 1.45;
  text-align: right;
}

.sd-account-msg.is-error {
  color: #c2413f;
  font-weight: 600;
}

:global(html.dark .sd-account-msg.is-error) {
  color: #ff9d98;
}

.sd-account-user {
  max-width: 220px;
  overflow: hidden;
  color: inherit;
  font-weight: inherit;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

a.sd-account-user:hover {
  color: var(--sd-accent);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.sd-account-sep {
  opacity: 0.65;
}

.sd-account-hidden {
  color: var(--nuxt);
  font-weight: 700;
}

/* 搜索 + 排序下拉复用检索组合框（.site-search + .scope-select + .search-btn），
   只按榜单场景调整宽度与字号 */
.sd-board {
  --card-control-font-size: calc(13px + var(--font-scale));
  --card-input-font-size: calc(13px + var(--font-scale));
  --card-select-width: 200px;
}

.sd-search {
  position: relative;
  grid-column: 1;
  grid-row: 1;
  width: 100%;
  min-width: 0;
  min-height: 36px;
  margin-top: 0;
}

.sd-search .sd-search-input {
  flex: 1 1 0;
  width: auto;
  min-width: 0;
  padding: 0 8px 0 12px;
  border: 0;
  border-radius: 0;
  outline: none;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: var(--card-input-font-size);
  -webkit-appearance: none;
  appearance: none;
}

.sd-search .sd-search-input::placeholder {
  color: var(--muted);
}

/* 隐藏浏览器自带的 search 清除按钮，改用自定义 × */
/* 浏览器原生 search 清除图标，补上指针手型 */
.sd-search .sd-search-input::-webkit-search-cancel-button {
  cursor: pointer;
}

.sd-search-btn {
  padding: 0 13px;
}

.sd-search-btn svg {
  width: 15px;
  height: 15px;
}

.sd-count {
  color: var(--muted);
  font-size: calc(12.5px + var(--font-scale));
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.sd-count-num {
  color: var(--nuxt);
  font-weight: 700;
}

.sd-updated {
  color: var(--muted);
  font-size: calc(12.5px + var(--font-scale));
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* ---------- 空态 ---------- */
.sd-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 260px;
  padding: 24px;
  color: var(--muted);
  font-size: calc(14px + var(--font-scale));
  text-align: center;
}

/* ---------- 表格网格 ---------- */
.sd-grid {
  display: grid;
  grid-template-columns: 44px minmax(190px, 1fr) 86px 104px 104px 92px 92px 108px;
  column-gap: 8px;
  align-items: center;
}

.sd-list-wrap {
  position: relative;
}

.sd-list {
  max-height: clamp(320px, 66vh, 760px);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--border-strong) transparent;
}

/* 列表右下角悬浮的返回顶部按钮（只滚动榜单内部，不动整页）。
   外圈圆环随滚动位置描出进度，直观提示当前在列表中的位置 */
.sd-top {
  position: absolute;
  right: 14px;
  bottom: 14px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  padding: 0;
  border: 1px solid var(--sd-accent-line);
  border-radius: 50%;
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  color: var(--sd-accent);
  box-shadow: var(--shadow-sm);
  backdrop-filter: blur(8px);
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transform: translateY(6px);
  transition:
    opacity 0.16s var(--ease),
    transform 0.16s var(--ease),
    border-color 0.15s var(--ease),
    background-color 0.15s var(--ease);
}

.sd-top.is-visible {
  opacity: 1;
  pointer-events: auto;
  transform: translateY(0);
}

.sd-top:hover {
  border-color: var(--sd-accent);
  background: var(--surface);
}

.sd-top-ring {
  position: absolute;
  inset: -3px;
  width: calc(100% + 6px);
  height: calc(100% + 6px);
  transform: rotate(-90deg);
  overflow: visible;
  pointer-events: none;
}

.sd-top-track,
.sd-top-bar {
  fill: none;
  stroke-width: 2.6;
  stroke-linecap: round;
}

.sd-top-track {
  stroke: var(--sd-accent-line);
}

.sd-top-bar {
  stroke: var(--sd-accent);
  transition: stroke-dashoffset 0.08s linear;
}

.sd-top-icon {
  position: relative;
  z-index: 1;
  width: 16px;
  height: 16px;
}

.sd-list::-webkit-scrollbar {
  width: 9px;
}

.sd-list::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 999px;
  background-clip: padding-box;
  background-color: var(--border-strong);
}

.sd-thead {
  position: sticky;
  top: 0;
  z-index: 2;
  min-height: 38px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--sd-row-line);
  background: var(--sd-head-bg);
}

.sd-th {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: calc(12px + var(--font-scale));
  font-weight: 650;
  white-space: nowrap;
}

.sd-th-rank {
  justify-content: center;
}

.sd-th-game {
  justify-content: flex-start;
}

.sd-th-btn {
  cursor: pointer;
  transition: color 0.15s var(--ease);
}

.sd-th-btn:hover,
.sd-th-btn.is-active {
  color: var(--sd-accent);
}

.sd-row {
  border-bottom: 1px solid var(--sd-row-line);
  border-left: 4px solid transparent;
  transition: background-color 0.12s var(--ease);
}

.sd-row:last-child {
  border-bottom: 0;
}

.sd-row.is-selected {
  background: var(--sd-selected);
  border-left-color: var(--sd-accent);
}

.sd-row-head {
  min-height: 34px;
  padding: 6px 12px 0 8px;
  cursor: pointer;
}

.sd-rank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  margin: 0 auto;
  border-radius: 50%;
  color: var(--muted);
  font-size: calc(13px + var(--font-scale));
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.sd-rank.is-top {
  color: #1c1c23;
  font-size: calc(14px + var(--font-scale));
}

.sd-rank.is-top-1 {
  background: var(--sd-rank-1);
}

.sd-rank.is-top-2 {
  background: var(--sd-rank-2);
}

.sd-rank.is-top-3 {
  background: var(--sd-rank-3);
}

.sd-game-wrap {
  grid-column: 2 / -1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  min-width: 0;
}

.sd-game-title {
  margin: 0;
  color: var(--text);
  font-size: calc(15px + var(--font-scale));
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
  text-decoration: none;
  cursor: pointer;
  transition: color 0.15s var(--ease);
}

.sd-game-title:hover {
  color: var(--sd-accent);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.sd-anyhit {
  color: var(--sd-accent);
  font-size: calc(12px + var(--font-scale));
  font-weight: 700;
  white-space: nowrap;
}

.sd-fav-btn {
  position: relative;
  flex-shrink: 0;
  align-self: center;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  margin-left: -4px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition: color 0.15s var(--ease), background-color 0.15s var(--ease), transform 0.1s var(--ease);
}

/* 花体字下文字视觉中心略偏上，星标按钮同步上移 1px 保持观感对齐 */
:global(html.font-fancy .sd-board .sd-fav-btn) {
  top: -1px;
}

.sd-fav-btn svg {
  width: 17px;
  height: 17px;
}

.sd-fav-btn:hover {
  color: var(--sd-fav);
  background: var(--sd-fav-soft);
}

.sd-fav-btn:active {
  transform: scale(0.9);
}

.sd-fav-btn.is-active {
  color: var(--sd-fav);
}

.sd-fav-btn.is-active svg {
  fill: currentColor;
}

.sd-target {
  min-height: 36px;
  padding: 4px 12px 4px 8px;
  cursor: pointer;
}

.sd-target:last-child {
  padding-bottom: 8px;
}

.sd-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

/* 产物配图由 ArtThumb.vue 负责（el-image 缩略图 + 预览 + 统一失败占位） */
.sd-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: 58px;
  height: 21px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: calc(11.5px + var(--font-scale));
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}

.sd-badge.tone-rare {
  background: var(--sd-badge-rare-bg);
  color: var(--sd-badge-rare-fg);
}

.sd-badge.tone-uncommon {
  background: var(--sd-badge-uncommon-bg);
  color: var(--sd-badge-uncommon-fg);
}

.sd-badge.tone-common {
  background: var(--sd-badge-common-bg);
  color: var(--sd-badge-common-fg);
}

.sd-item-name {
  min-width: 0;
  color: var(--sd-cell-muted);
  font-size: calc(13px + var(--font-scale));
  font-weight: 700;
  line-height: 1.35;
  text-decoration: none;
  overflow-wrap: anywhere;
}

.sd-item-name:hover {
  color: var(--sd-accent);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.sd-item-name.is-active {
  color: var(--sd-accent);
}

.sd-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  min-width: 0;
  text-align: center;
}

.sd-val {
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
  white-space: nowrap;
}

.sd-val.size-lg {
  font-size: calc(15.5px + var(--font-scale));
  font-weight: 700;
}

.sd-val.size-md {
  font-size: calc(13.5px + var(--font-scale));
  font-weight: 700;
}

.sd-val.size-sm {
  font-size: calc(12.5px + var(--font-scale));
  font-weight: 700;
}

.sd-val.is-muted {
  color: var(--sd-cell-muted);
  font-weight: 600;
}

.sd-val.is-accent {
  color: var(--sd-accent);
}

.sd-age {
  color: var(--sd-cell-muted);
  font-size: calc(10.5px + var(--font-scale));
  line-height: 1.2;
  white-space: nowrap;
}

.sd-risk-val {
  color: var(--sd-accent);
  font-size: calc(14.5px + var(--font-scale));
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
  white-space: nowrap;
}

.sd-risk-note {
  color: var(--sd-risk-note);
  font-size: calc(10.5px + var(--font-scale));
  line-height: 1.2;
  white-space: nowrap;
}

/* ---------- 底部详情 ---------- */
.sd-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 24px;
  padding: 14px 18px;
  border-top: 1px solid var(--sd-row-line);
  border-radius: 0 0 var(--radius-lg) var(--radius-lg);
  background: var(--surface-2);
}

.sd-detail {
  min-width: 0;
}

.sd-detail-hit {
  margin: 0 0 4px;
  color: var(--text);
  font-size: calc(15px + var(--font-scale));
  font-weight: 700;
  line-height: 1.3;
}

.sd-detail-placeholder {
  color: var(--muted);
  font-weight: 600;
}

.sd-detail-quotes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin: 0;
  color: var(--sd-accent);
  font-size: calc(13px + var(--font-scale));
  font-weight: 700;
}

.sd-detail-sep {
  opacity: 0.7;
}

.sd-detail-mid {
  flex: 1 1 220px;
}

.sd-detail-avg {
  margin: 0 0 4px;
  color: var(--text);
  font-size: calc(14px + var(--font-scale));
  font-weight: 700;
}

.sd-detail-five,
.sd-detail-pending {
  margin: 0;
  color: var(--muted);
  font-size: calc(11.5px + var(--font-scale));
}

.sd-detail-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  margin-left: auto;
  text-align: right;
}

.sd-detail-status {
  margin: 0;
  font-size: calc(12px + var(--font-scale));
  color: var(--muted);
}

.sd-credit {
  color: var(--sd-accent);
  font-size: calc(11.5px + var(--font-scale));
  font-weight: 600;
  text-decoration: none;
}

.sd-credit:hover {
  text-decoration: underline;
  text-underline-offset: 2px;
}

.sd-inspect {
  flex-shrink: 0;
}

.sd-detail-btn.sd-icon-btn {
  width: 34px;
  height: 34px;
  padding: 0;
}

.sd-detail-btn.sd-icon-btn svg {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}

.sd-detail-btn.sd-fav-filter.is-active,
.sd-detail-btn.sd-fav-filter.is-active:hover:not(:disabled) {
  color: var(--sd-fav);
  border-color: var(--sd-fav-line);
  background: var(--sd-fav-soft);
}

.sd-detail-btn.sd-fav-filter.is-active svg {
  fill: currentColor;
}

.sd-detail-btn.sd-fav-clear:hover:not(:disabled) {
  color: var(--sd-danger);
  border-color: var(--sd-danger-line);
  background: var(--sd-danger-soft);
}

.sd-detail-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 34px;
  padding: 0 13px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface-2);
  color: var(--text-2);
  font: inherit;
  font-size: calc(12.5px + var(--font-scale));
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: color 0.18s var(--ease), border-color 0.18s var(--ease), background-color 0.18s var(--ease);
}

.sd-detail-btn:hover:not(:disabled) {
  color: var(--primary);
  border-color: var(--primary);
  background: var(--primary-soft);
}

.sd-detail-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.sd-detail-btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

/* ---------- 核验明细弹层 ---------- */
.sd-modal {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.sd-modal-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(10, 11, 16, 0.55);
  backdrop-filter: blur(3px);
}

.sd-modal-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(760px, 100%);
  max-height: min(82vh, 720px);
  max-height: min(82dvh, 720px);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}

.sd-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--border);
}

.sd-modal-title {
  margin: 0;
  color: var(--text);
  font-size: calc(15px + var(--font-scale));
  font-weight: 700;
}

.sd-modal-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: var(--surface-2);
  color: var(--text-2);
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
}

.sd-modal-close:hover {
  color: var(--primary);
  border-color: var(--primary);
}

.sd-modal-body {
  flex: 1;
  margin: 0;
  padding: 16px 18px;
  overflow: auto;
  color: var(--text);
  font-family: inherit;
  font-size: calc(13px + var(--font-scale));
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.sd-modal-foot {
  padding: 10px 18px;
  border-top: 1px solid var(--border);
}

/* ---------- 移动端 ---------- */
@media (max-width: 860px) {
  .sd-grid {
    grid-template-columns: 40px minmax(150px, 1fr) 78px 94px 94px 86px 82px 92px;
  }
}

@media (max-width: 720px) {
  .sd-head {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px 10px;
    padding: 10px 12px;
  }

  .sd-search {
    grid-column: 1;
    grid-row: 1;
    max-width: none;
    min-height: 38px;
  }

  .sd-account-form {
    grid-column: 1;
    grid-row: 2;
    max-width: none;
  }

  .sd-account-msg {
    grid-column: 1;
    grid-row: 3;
  }

  .sd-tools {
    grid-column: 1;
    grid-row: 4;
    gap: 4px 5px;
  }

  .sd-inspect {
    padding: 0 10px;
  }

  .sd-board {
    --card-select-width: 148px;
    --card-control-font-size: calc(14px + var(--font-scale));
    --card-input-font-size: calc(16px + var(--font-scale));
  }

  .sd-count {
    margin-left: 0;
    font-size: calc(12px + var(--font-scale));
  }

  .sd-updated {
    font-size: calc(12px + var(--font-scale));
  }

  .sd-thead {
    display: none;
  }

  .sd-list {
    max-height: clamp(320px, 62vh, 640px);
    -webkit-overflow-scrolling: touch;
  }

  .sd-row {
    padding: 8px 0 6px;
  }

  .sd-row-head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 0;
    padding: 0 12px;
  }

  .sd-rank {
    flex-shrink: 0;
    width: 24px;
    height: 24px;
    font-size: calc(12px + var(--font-scale));
  }

  .sd-rank.is-top {
    font-size: calc(13px + var(--font-scale));
  }

  .sd-game-wrap {
    display: flex;
    flex: 1 1 auto;
    gap: 4px 8px;
  }

  .sd-game-title {
    font-size: calc(14.5px + var(--font-scale));
  }

  .sd-anyhit {
    font-size: calc(11.5px + var(--font-scale));
  }

  .sd-fav-btn {
    width: 24px;
    height: 24px;
  }

  .sd-fav-btn svg {
    width: 16px;
    height: 16px;
  }

  .sd-row .sd-target {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: start;
    gap: 10px 8px;
    padding: 10px 12px 8px;
  }

  .sd-row .sd-target + .sd-target {
    border-top: 1px dashed color-mix(in srgb, var(--sd-row-line) 65%, transparent);
  }

  .sd-col-rank {
    display: none;
  }

  .sd-item {
    grid-column: 1 / -1;
    padding-left: 0;
  }

  .sd-cell {
    flex: none;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding-left: 0;
    text-align: center;
  }

  .sd-cell::before {
    content: attr(data-label);
    color: var(--muted);
    font-size: 10.5px;
    line-height: 1.2;
    white-space: nowrap;
  }

  .sd-val.size-lg,
  .sd-risk-val {
    font-size: calc(14px + var(--font-scale));
  }

  .sd-val.size-md {
    font-size: calc(12.5px + var(--font-scale));
  }

  .sd-age {
    font-size: calc(10px + var(--font-scale));
  }

  .sd-risk-note {
    white-space: normal;
  }

  .sd-footer {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    padding: 12px;
  }

  .sd-detail-mid {
    flex: none;
  }

  .sd-detail-side {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    margin-left: 0;
    text-align: left;
  }

  .sd-detail-status {
    flex: 1 1 100%;
  }

  .sd-modal {
    padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
  }

  .sd-modal-panel {
    max-height: 86vh;
    max-height: 86dvh;
  }

  .sd-modal-head,
  .sd-modal-foot {
    padding: 12px 14px;
  }

  .sd-modal-body {
    padding: 12px 14px;
  }
}

@media (max-width: 380px) {
  .sd-row-head {
    padding: 0 10px;
  }

  .sd-row .sd-target {
    gap: 8px 6px;
    padding: 8px 10px 6px;
  }

  .sd-cell::before {
    font-size: 10px;
  }
}
</style>
