<script setup lang="ts">
interface Series { name: string; values: number[]; color: string }

const props = withDefaults(defineProps<{ series: Series[]; labels?: string[]; height?: number; label: string }>(), {
  labels: () => [],
  height: 200
})

const W = 640
const uid = useId()
const H = computed(() => props.height)

const max = computed(() => Math.max(1, ...props.series.flatMap(s => s.values)) * 1.1)

const shapes = computed(() => props.series.map((s) => {
  const step = s.values.length > 1 ? W / (s.values.length - 1) : W
  const pts = s.values.map((v, i) => `${(i * step).toFixed(1)},${(H.value - v / max.value * H.value).toFixed(1)}`)
  return { ...s, line: pts.join(' '), area: `0,${H.value} ${pts.join(' ')} ${W},${H.value}` }
}))

const labelPoints = computed(() => {
  const n = props.labels.length
  return props.labels.map((text, i) => ({ text, x: n > 1 ? i * W / (n - 1) : W / 2 }))
})
</script>

<template>
  <div>
    <div v-if="series.length > 1" class="mb-3 flex flex-wrap gap-4 text-xs font-semibold text-muted-foreground">
      <span v-for="s in series" :key="s.name" class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full" :style="{ background: s.color }" />{{ s.name }}</span>
    </div>
    <svg :viewBox="`-8 -6 ${W + 16} ${H + (labels.length ? 30 : 12)}`" class="h-auto w-full" role="img" :aria-label="label">
      <defs>
        <linearGradient v-for="(s, i) in shapes" :id="`${uid}-${i}`" :key="s.name" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" :stop-color="s.color" stop-opacity=".2" /><stop offset="1" :stop-color="s.color" stop-opacity="0" />
        </linearGradient>
      </defs>
      <line v-for="g in 4" :key="g" x1="0" :x2="W" :y1="g * H / 4" :y2="g * H / 4" stroke="#f1ece4" />
      <template v-for="(s, i) in shapes" :key="s.name">
        <polygon :points="s.area" :fill="`url(#${uid}-${i})`" class="chart-line" />
        <polyline :points="s.line" fill="none" :stroke="s.color" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" class="chart-line" />
      </template>
      <!-- The first and last labels sit inside the chart edges so they are never cut off. -->
      <text v-for="(l, i) in labelPoints" :key="i" :x="l.x" :y="H + 22" :text-anchor="labelPoints.length > 1 && i === 0 ? 'start' : labelPoints.length > 1 && i === labelPoints.length - 1 ? 'end' : 'middle'" font-size="11" fill="#8a8494">{{ l.text }}</text>
    </svg>
  </div>
</template>
