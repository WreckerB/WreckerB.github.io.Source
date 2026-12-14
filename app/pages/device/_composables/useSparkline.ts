/** 帧率曲线：按测量到的真实像素坐标绘制，viewBox 与 CSS 尺寸 1:1，线宽与末端圆点不会被压扁 */

const SPARK_PAD = 2

export function useSparkline(history: Ref<number[]>) {
  const sparkEl = ref<SVGSVGElement | null>(null)
  const sparkW = ref(300)
  const sparkH = ref(60)

  let observer: ResizeObserver | undefined

  function measure() {
    const el = sparkEl.value
    if (!el) return
    const box = el.getBoundingClientRect()
    if (box.width > 0) sparkW.value = Math.round(box.width)
    if (box.height > 0) sparkH.value = Math.round(box.height)
  }

  function syncSize() {
    measure()
    observer?.disconnect()
    if (typeof ResizeObserver === 'undefined' || !sparkEl.value) return
    observer = new ResizeObserver(measure)
    observer.observe(sparkEl.value)
  }

  /** v-for 里的元素用函数 ref 绑定，避免 Vue 收成数组 */
  function bind(el: unknown) {
    sparkEl.value = (el as SVGSVGElement | null) ?? null
    syncSize()
  }

  const coords = computed(() => {
    const list = history.value
    if (list.length < 2) return []
    // 刻度上限按实际峰值自适应：固定按 60 算时，低刷屏设备整条曲线会贴在中线看不出波动
    const peak = Math.max(...list)
    const ceiling = Math.max(30, Math.ceil(peak / 15) * 15)
    const innerW = Math.max(sparkW.value - SPARK_PAD * 2, 1)
    const innerH = Math.max(sparkH.value - SPARK_PAD * 2, 1)
    const step = innerW / (list.length - 1)
    return list.map((value, index) => ({
      x: SPARK_PAD + index * step,
      y: SPARK_PAD + innerH - (Math.min(value, ceiling) / ceiling) * innerH
    }))
  })

  const points = computed(() =>
    coords.value.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
  )

  /** 曲线下方的渐变填充，让最新值一目了然 */
  const area = computed(() => {
    if (!coords.value.length) return ''
    const path = coords.value.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
    return `0,${sparkH.value} ${path} ${sparkW.value},${sparkH.value}`
  })

  /** 最新采样点：跟随曲线右端实时移动 */
  const dot = computed(() => {
    const list = coords.value
    if (!list.length) return null
    const last = list[list.length - 1]!
    return { x: last.x.toFixed(1), y: last.y.toFixed(1) }
  })

  onMounted(() => nextTick(syncSize))
  onBeforeUnmount(() => observer?.disconnect())

  return { sparkW, sparkH, bindSpark: bind, sparkPoints: points, sparkArea: area, sparkDot: dot }
}