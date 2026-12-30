<script setup lang="ts">
/**
 * Several numbers over time, one line each (for example visits per country), so they can be compared.
 * Drawn as plain SVG, like the other admin charts. Hover or tap to read every line's number at that point.
 */
interface Line { name: string; color: string; values: number[] }

const props = withDefaults(defineProps<{
  /** Short names under the chart, one per point. */
  labels: string[]
  /** Full names for the pop-up. Left out, the short ones are used. */
  titles?: string[]
  lines: Line[]
  format?: (n: number) => string
  height?: number
  /** What the chart shows, for screen readers. */
  label: string
}>(), { titles: () => [], format: (n: number) => n.toLocaleString('en'), height: 220 })

const W = 800
const PAD_L = 52
const PAD_R = 14
const n = computed(() => props.labels.length)
const step = computed(() => (n.value > 1 ? (W - PAD_L - PAD_R) / (n.value - 1) : 0))
const x = (i: number) => (n.value > 1 ? PAD_L + i * step.value : (PAD_L + W - PAD_R) / 2)

// A tidy scale: steps of 1, 2 or 5 times a power of ten, never less than one, so whole numbers stay whole.
const peak = computed(() => Math.max(0, ...props.lines.flatMap(l => l.values.slice(0, n.value))))
const tick = computed(() => {
  const rough = Math.max(1, peak.value / 5)
  const pow = 10 ** Math.floor(Math.log10(rough))
  return [1, 2, 5, 10].map(m => m * pow).find(m => m >= rough)!
})
const top = computed(() => Math.max(1, Math.ceil(peak.value / tick.value)) * tick.value)
const y = (v: number) => props.height - Math.max(0, v) / top.value * props.height
const ticks = computed(() => Array.from({ length: Math.round(top.value / tick.value) + 1 }, (_, i) => ({ value: i * tick.value, y: y(i * tick.value) })))

const drawn = computed(() => props.lines.map(l => ({
  ...l,
  points: l.values.slice(0, n.value).map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
})))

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
    rows: props.lines.map(l => ({ name: l.name, color: l.color, value: l.values[i] ?? 0, y: y(l.values[i] ?? 0) })),
    // Keep the pop-up inside the chart at both ends.
    style: pos < 25 ? { left: `${pos}%` } : pos > 75 ? { right: `${100 - pos}%` } : { left: `${pos}%`, transform: 'translateX(-50%)' }
  }
})
</script>

<template>
  <div>
    <div class="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-muted-foreground">
      <span v-for="l in lines" :key="l.name" class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full" :style="{ background: l.color }" />{{ l.name }}</span>
    </div>
    <div class="relative" @mouseleave="active = null">
      <svg :viewBox="`0 -10 ${W} ${height + 36}`" class="h-auto w-full" role="img" :aria-label="label">
        <g v-for="t in ticks" :key="t.value">
          <line :x1="PAD_L" :x2="W - PAD_R" :y1="t.y" :y2="t.y" stroke="#f1ece4" />
          <text :x="PAD_L - 10" :y="t.y + 4" text-anchor="end" font-size="11" fill="#8a8494">{{ format(t.value) }}</text>
        </g>
        <template v-for="l in drawn" :key="l.name">
          <polyline v-if="n > 1" :points="l.points" fill="none" :stroke="l.color" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
          <!-- A lone point has no line to draw, so it gets a dot. -->
          <circle v-else-if="n === 1" :cx="x(0)" :cy="y(l.values[0] ?? 0)" r="4" :fill="l.color" />
        </template>
        <template v-for="(text, i) in labels" :key="`l${i}`">
          <text v-if="i % labelStep === 0" :x="x(i)" :y="height + 20" :text-anchor="anchor(i)" font-size="11" fill="#8a8494">{{ text }}</text>
        </template>
        <g v-if="tip" pointer-events="none">
          <line :x1="tip.x" :x2="tip.x" y1="-10" :y2="height" stroke="#d4d0da" stroke-dasharray="3 3" />
          <circle v-for="row in tip.rows" :key="row.name" :cx="tip.x" :cy="row.y" r="4.5" :fill="row.color" stroke="#fff" stroke-width="2" />
        </g>
        <!-- One invisible column per point catches the pointer. -->
        <rect v-for="(_, i) in labels" :key="`h${i}`" :x="n > 1 ? x(i) - step / 2 : PAD_L" y="-10" :width="n > 1 ? step : W - PAD_L - PAD_R" :height="height + 10" fill="transparent" @mouseenter="active = i" @click="active = i" />
      </svg>
      <p v-if="peak === 0" class="pointer-events-none absolute inset-0 grid place-items-center pb-8 text-sm font-semibold text-muted-foreground">Nothing in this period yet</p>
      <div v-if="tip" class="pointer-events-none absolute top-0 z-10 w-max min-w-40 max-w-64 rounded-xl border border-border bg-white p-3 text-xs shadow-soft" :style="tip.style">
        <p class="font-extrabold">{{ tip.title }}</p>
        <p v-for="row in tip.rows" :key="row.name" class="mt-1 flex items-center justify-between gap-4">
          <span class="flex items-center gap-1.5 text-muted-foreground"><span class="h-2 w-2 rounded-full" :style="{ background: row.color }" />{{ row.name }}</span>
          <span class="font-bold tabular-nums">{{ format(row.value) }}</span>
        </p>
      </div>
    </div>
  </div>
</template>
