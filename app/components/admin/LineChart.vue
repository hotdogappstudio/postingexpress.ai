<script setup lang="ts">
/**
 * One number over time as a smooth line, with the period before as a lighter dotted line behind it, point for point.
 * Drawn as plain SVG, so no chart library is needed. Hover or tap to read both numbers.
 */
const props = withDefaults(defineProps<{
  /** Short names under the chart, one per point. */
  labels: string[]
  /** Full names for the pop-up. Left out, the short ones are used. */
  titles?: string[]
  values: number[]
  /** The period before. Its first point sits under this period's first point, and so on. */
  previous?: number[]
  previousTitles?: string[]
  name: string
  previousName?: string
  /** How many points have begun. The rest lie in the future and are not drawn. All of them when left out. */
  started?: number
  /** The last point that has begun is still running (today, this hour), so the line into it is dotted. */
  open?: boolean
  format?: (n: number) => string
  color?: string
  previousColor?: string
  height?: number
  /** What the chart shows, for screen readers. */
  label: string
}>(), {
  titles: () => [], previous: () => [], previousTitles: () => [], previousName: '', started: undefined, open: false,
  format: (n: number) => n.toLocaleString('en'), color: '#6c47ff', previousColor: '#b9a6ff', height: 220
})

const W = 800
const PAD_L = 52
const PAD_R = 14
const n = computed(() => props.labels.length)
const shown = computed(() => Math.max(0, Math.min(props.started ?? n.value, n.value, props.values.length)))
const cur = computed(() => props.values.slice(0, shown.value).map(v => Math.max(0, v)))
const prev = computed(() => props.previous.slice(0, n.value).map(v => Math.max(0, v)))

const step = computed(() => (n.value > 1 ? (W - PAD_L - PAD_R) / (n.value - 1) : 0))
const x = (i: number) => (n.value > 1 ? PAD_L + i * step.value : (PAD_L + W - PAD_R) / 2)

// A tidy scale: steps of 1, 2 or 5 times a power of ten, never less than one, so whole numbers stay whole.
const peak = computed(() => Math.max(0, ...cur.value, ...prev.value))
const tick = computed(() => {
  const rough = Math.max(1, peak.value / 5)
  const pow = 10 ** Math.floor(Math.log10(rough))
  return [1, 2, 5, 10].map(m => m * pow).find(m => m >= rough)!
})
const top = computed(() => Math.max(1, Math.ceil(peak.value / tick.value)) * tick.value)
const y = (v: number) => props.height - v / top.value * props.height
const ticks = computed(() => Array.from({ length: Math.round(top.value / tick.value) + 1 }, (_, i) => ({ value: i * tick.value, y: y(i * tick.value) })))

type Point = [number, number]
const at = (values: number[]) => values.map((v, i): Point => [x(i), y(v)])
const f = (v: number) => v.toFixed(1)

/**
 * The curve from each point to the next. The slope at a point is zero at a peak or a dip and otherwise the harmonic
 * mean of the slopes on both sides, which keeps the line from swinging past the numbers (never below zero).
 */
function curves(pts: Point[]): string[] {
  const k = pts.length
  if (k < 2) return []
  const slope = pts.slice(1).map((p, i) => (p[1] - pts[i]![1]) / (p[0] - pts[i]![0]))
  const tan = pts.map((_, i) => {
    if (i === 0) return slope[0]!
    if (i === k - 1) return slope[k - 2]!
    const a = slope[i - 1]!
    const b = slope[i]!
    return a * b <= 0 ? 0 : 2 * a * b / (a + b)
  })
  return slope.map((_, i) => {
    const [x0, y0] = pts[i]!
    const [x1, y1] = pts[i + 1]!
    const d = (x1 - x0) / 3
    return `C${f(x0 + d)},${f(y0 + tan[i]! * d)} ${f(x1 - d)},${f(y1 - tan[i + 1]! * d)} ${f(x1)},${f(y1)}`
  })
}
/** The part of a line from point `a` to point `b`. */
const path = (pts: Point[], segs: string[], a: number, b: number) => (b > a ? `M${f(pts[a]![0])},${f(pts[a]![1])}${segs.slice(a, b).join('')}` : '')

const curPts = computed(() => at(cur.value))
const curSegs = computed(() => curves(curPts.value))
// Everything up to the last finished point is solid. The stretch into a point that is still running is dotted.
const solidEnd = computed(() => (props.open ? Math.max(0, shown.value - 2) : shown.value - 1))
const solid = computed(() => path(curPts.value, curSegs.value, 0, solidEnd.value))
const dotted = computed(() => path(curPts.value, curSegs.value, solidEnd.value, shown.value - 1))
const prevPts = computed(() => at(prev.value))
const prevPath = computed(() => path(prevPts.value, curves(prevPts.value), 0, prev.value.length - 1))
const isEmpty = computed(() => peak.value === 0)

// About eight names under the chart, however many points there are.
const labelStep = computed(() => Math.max(1, Math.ceil(n.value / 8)))
const anchor = (i: number) => (n.value > 1 && i === n.value - 1 ? 'end' : 'middle')

const active = ref<number | null>(null)
const tip = computed(() => {
  const i = active.value
  if (i === null || i >= n.value) return null
  const pos = x(i) / W * 100
  return {
    x: x(i),
    title: props.titles[i] ?? props.labels[i],
    value: i < shown.value ? cur.value[i]! : null,
    y: i < shown.value ? curPts.value[i]![1] : null,
    previousTitle: props.previousTitles[i] ?? props.previousName,
    previous: i < prev.value.length ? prev.value[i]! : null,
    previousY: i < prev.value.length ? prevPts.value[i]![1] : null,
    // Keep the pop-up inside the chart at both ends.
    style: pos < 25 ? { left: `${pos}%` } : pos > 75 ? { right: `${100 - pos}%` } : { left: `${pos}%`, transform: 'translateX(-50%)' }
  }
})
</script>

<template>
  <div>
    <div class="relative" @mouseleave="active = null">
      <svg :viewBox="`0 -10 ${W} ${height + 36}`" class="h-auto w-full" role="img" :aria-label="label">
        <g v-for="t in ticks" :key="t.value">
          <line :x1="PAD_L" :x2="W - PAD_R" :y1="t.y" :y2="t.y" stroke="#f1ece4" />
          <text :x="PAD_L - 10" :y="t.y + 4" text-anchor="end" font-size="11" fill="#8a8494">{{ format(t.value) }}</text>
        </g>
        <path v-if="prevPath" :d="prevPath" fill="none" :stroke="previousColor" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round" />
        <path v-if="solid" :d="solid" fill="none" :stroke="color" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        <path v-if="dotted" :d="dotted" fill="none" :stroke="color" stroke-width="2.5" stroke-dasharray="2 5" stroke-linecap="round" />
        <!-- A lone point has no line to draw, so it gets a dot. -->
        <circle v-if="prev.length === 1" :cx="prevPts[0]![0]" :cy="prevPts[0]![1]" r="3.5" :fill="previousColor" />
        <circle v-if="shown === 1" :cx="curPts[0]![0]" :cy="curPts[0]![1]" r="4" :fill="color" />
        <template v-for="(l, i) in labels" :key="`l${i}`">
          <text v-if="i % labelStep === 0" :x="x(i)" :y="height + 20" :text-anchor="anchor(i)" font-size="11" fill="#8a8494">{{ l }}</text>
        </template>
        <g v-if="tip" pointer-events="none">
          <line :x1="tip.x" :x2="tip.x" y1="-10" :y2="height" stroke="#d4d0da" stroke-dasharray="3 3" />
          <circle v-if="tip.previousY !== null" :cx="tip.x" :cy="tip.previousY" r="4" fill="#fff" :stroke="previousColor" stroke-width="2" />
          <circle v-if="tip.y !== null" :cx="tip.x" :cy="tip.y" r="4.5" :fill="color" stroke="#fff" stroke-width="2" />
        </g>
        <!-- One invisible column per point catches the pointer. -->
        <rect v-for="(_, i) in labels" :key="`h${i}`" :x="n > 1 ? x(i) - step / 2 : PAD_L" y="-10" :width="n > 1 ? step : W - PAD_L - PAD_R" :height="height + 10" fill="transparent" @mouseenter="active = i" @click="active = i" />
      </svg>
      <p v-if="isEmpty" class="pointer-events-none absolute inset-0 grid place-items-center pb-8 text-sm font-semibold text-muted-foreground">Nothing in this period yet</p>
      <div v-if="tip" class="pointer-events-none absolute top-0 z-10 w-max min-w-44 max-w-64 rounded-xl border border-border bg-white p-3 text-xs shadow-soft" :style="tip.style">
        <p class="flex items-center justify-between gap-4">
          <span class="flex items-center gap-1.5 font-extrabold"><span class="h-2 w-2 rounded-full" :style="{ background: color }" />{{ tip.title }}</span>
          <span class="font-extrabold tabular-nums">{{ tip.value === null ? 'not yet' : format(tip.value) }}</span>
        </p>
        <p v-if="tip.previous !== null" class="mt-1.5 flex items-center justify-between gap-4 text-muted-foreground">
          <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full" :style="{ background: previousColor }" />{{ tip.previousTitle }}</span>
          <span class="font-bold tabular-nums">{{ format(tip.previous) }}</span>
        </p>
      </div>
    </div>
    <div class="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs font-semibold text-muted-foreground">
      <span class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full" :style="{ background: color }" />{{ name }}</span>
      <span v-if="previousName && prev.length" class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full" :style="{ background: previousColor }" />{{ previousName }}</span>
    </div>
  </div>
</template>
