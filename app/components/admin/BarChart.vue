<script setup lang="ts">
/**
 * Stacked bars over time (for example new plans + renewals + credits per day), with an optional dashed line for the
 * period before. Drawn as plain SVG, so no chart library is needed. Hover or tap a bar to read its numbers.
 */
interface Series { name: string; color: string; values: number[] }

const props = withDefaults(defineProps<{
  /** Short names under the bars. */
  labels: string[]
  /** Full names for the pop-up. Left out, the short ones are used. */
  titles?: string[]
  series: Series[]
  line?: { name: string; values: number[] } | null
  format?: (n: number) => string
  height?: number
  /** The bars are counts (visits, sign-ups), so the scale only uses whole numbers. */
  whole?: boolean
  /** What the chart shows, for screen readers. */
  label: string
}>(), { titles: () => [], line: null, format: (n: number) => n.toLocaleString('en'), height: 240 })

const W = 800
const PAD_L = 58
const PAD_R = 8
const n = computed(() => props.labels.length)
const plotW = W - PAD_L - PAD_R
const slot = computed(() => (n.value ? plotW / n.value : plotW))
const barW = computed(() => Math.max(2, Math.min(slot.value * 0.68, 40)))

const totals = computed(() => props.labels.map((_, i) => props.series.reduce((sum, s) => sum + Math.max(0, s.values[i] ?? 0), 0)))
const lineValues = computed(() => props.line?.values.slice(0, n.value) ?? [])

/** Rounds the top of the scale up to a tidy number (1, 2, 2.5, 5 or 10 times a power of ten). */
function niceMax(v: number) {
  if (props.whole) return wholeMax(v)
  if (v <= 0) return 1
  const pow = 10 ** Math.floor(Math.log10(v))
  return [1, 2, 2.5, 5, 10].map(m => m * pow).find(m => m >= v) ?? 10 * pow
}
/** The same for counts: a top that splits into four whole steps (4, 8, 12, 16, 20, 24, 32, 40, 60...). */
function wholeMax(v: number) {
  if (v <= 20) return Math.max(4, Math.ceil(v / 4) * 4)
  const pow = 10 ** Math.floor(Math.log10(v))
  return [1, 1.2, 1.6, 2, 2.4, 3.2, 4, 6, 8, 10].map(m => Math.round(m * pow)).find(m => m >= v) ?? 10 * pow
}
const max = computed(() => niceMax(Math.max(0, ...totals.value, ...lineValues.value)))
const isEmpty = computed(() => Math.max(0, ...totals.value, ...lineValues.value) === 0)
const y = (v: number) => props.height - Math.max(0, v) / max.value * props.height
const ticks = computed(() => [0, 1, 2, 3, 4].map(i => ({ value: max.value * i / 4, y: y(max.value * i / 4) })))

const bars = computed(() => props.labels.map((_, i) => {
  let top = 0
  const x = PAD_L + i * slot.value + (slot.value - barW.value) / 2
  return props.series.map((s) => {
    const v = Math.max(0, s.values[i] ?? 0)
    const rect = { x, y: y(top + v), h: v / max.value * props.height, color: s.color }
    top += v
    return rect
  }).filter(r => r.h > 0)
}))

const linePoints = computed(() => lineValues.value.map((v, i) => `${(PAD_L + (i + 0.5) * slot.value).toFixed(1)},${y(v).toFixed(1)}`).join(' '))

// About eight names under the bars, however many bars there are.
const labelStep = computed(() => Math.max(1, Math.ceil(n.value / 8)))

const active = ref<number | null>(null)
const tip = computed(() => {
  const i = active.value
  if (i === null || i >= n.value) return null
  const pos = (PAD_L + (i + 0.5) * slot.value) / W * 100
  return {
    title: props.titles[i] ?? props.labels[i],
    rows: props.series.map(s => ({ name: s.name, color: s.color, value: s.values[i] ?? 0 })),
    total: totals.value[i] ?? 0,
    line: props.line && i < lineValues.value.length ? lineValues.value[i]! : null,
    // Keep the pop-up inside the chart at both ends.
    style: pos < 25 ? { left: `${pos}%` } : pos > 75 ? { right: `${100 - pos}%` } : { left: `${pos}%`, transform: 'translateX(-50%)' }
  }
})
</script>

<template>
  <div>
    <div class="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-muted-foreground">
      <span v-for="s in series" :key="s.name" class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-sm" :style="{ background: s.color }" />{{ s.name }}</span>
      <span v-if="line" class="flex items-center gap-1.5"><span class="w-4 border-t-2 border-dashed border-zinc-400" />{{ line.name }}</span>
    </div>
    <div class="relative" @mouseleave="active = null">
      <svg :viewBox="`0 -8 ${W} ${height + 34}`" class="h-auto w-full" role="img" :aria-label="label">
        <g v-for="t in ticks" :key="t.value">
          <line :x1="PAD_L" :x2="W - PAD_R" :y1="t.y" :y2="t.y" stroke="#f1ece4" />
          <text :x="PAD_L - 8" :y="t.y + 4" text-anchor="end" font-size="11" fill="#8a8494">{{ format(t.value) }}</text>
        </g>
        <g v-for="(stack, i) in bars" :key="i" :opacity="active === null || active === i ? 1 : 0.45">
          <rect v-for="(r, j) in stack" :key="j" :x="r.x" :y="r.y" :width="barW" :height="r.h" :fill="r.color" rx="2" />
        </g>
        <polyline v-if="line && lineValues.length > 1" :points="linePoints" fill="none" stroke="#a1a1aa" stroke-width="2" stroke-dasharray="5 4" stroke-linejoin="round" />
        <template v-for="(l, i) in labels" :key="`l${i}`">
          <text v-if="i % labelStep === 0" :x="PAD_L + (i + 0.5) * slot" :y="height + 20" text-anchor="middle" font-size="11" fill="#8a8494">{{ l }}</text>
        </template>
        <!-- One invisible column per bar catches the pointer, so thin and empty bars are easy to hit too. -->
        <rect v-for="(_, i) in labels" :key="`h${i}`" :x="PAD_L + i * slot" y="-8" :width="slot" :height="height + 8" fill="transparent" @mouseenter="active = i" @click="active = i" />
      </svg>
      <p v-if="isEmpty" class="pointer-events-none absolute inset-0 grid place-items-center pb-8 text-sm font-semibold text-muted-foreground">Nothing in this period yet</p>
      <div v-if="tip" class="pointer-events-none absolute top-0 z-10 w-max min-w-40 max-w-64 rounded-xl border border-border bg-white p-3 text-xs shadow-soft" :style="tip.style">
        <p class="font-extrabold">{{ tip.title }}</p>
        <p v-for="row in tip.rows" :key="row.name" class="mt-1 flex items-center justify-between gap-4">
          <span class="flex items-center gap-1.5 text-muted-foreground"><span class="h-2 w-2 rounded-sm" :style="{ background: row.color }" />{{ row.name }}</span>
          <span class="font-bold tabular-nums">{{ format(row.value) }}</span>
        </p>
        <p v-if="tip.rows.length > 1" class="mt-1.5 flex justify-between gap-4 border-t border-border pt-1.5 font-extrabold"><span>Total</span><span class="tabular-nums">{{ format(tip.total) }}</span></p>
        <p v-if="tip.line !== null && line" class="mt-1 flex justify-between gap-4 text-muted-foreground"><span>{{ line.name }}</span><span class="font-bold tabular-nums">{{ format(tip.line) }}</span></p>
      </div>
    </div>
  </div>
</template>
