<script setup lang="ts">
/**
 * The trend chart at the top of the Overview: visits, sign-ups, trials and plan sales over the picked period, each
 * against the period of the same length just before it. One number is drawn at a time; the tabs switch between them.
 */
const props = defineProps<{
  trend?: AdminTrend
  range?: AdminRange
  previous?: AdminRange
  /** Plan sales are only shown to roles that may see company revenue. */
  money?: boolean
  loading?: boolean
}>()

type MetricId = 'visits' | 'signups' | 'trials' | 'sales'
interface Metric { id: MetricId; tab: string; title: string; about: string; pick: (p: AdminTrendPoint) => number; format: (n: number) => string }
const whole = (n: number) => n.toLocaleString('en')
const METRICS: Metric[] = [
  { id: 'visits', tab: 'Visits', title: 'Visits over time', about: 'How many times people came to the website. A visit ends after 30 minutes without activity. Search engines and other robots are not counted, and neither is this admin area.', pick: p => p.visits, format: whole },
  { id: 'signups', tab: 'Sign-ups', title: 'New sign-ups over time', about: 'New accounts. Signing up is free, so these people have not paid anything yet.', pick: p => p.signups, format: whole },
  { id: 'trials', tab: '7-day trials', title: '7-day free trials started', about: 'People who picked a plan and started the 7-day free trial. They have not paid yet: the first payment comes when the trial ends, unless they cancel.', pick: p => p.trials, format: whole },
  { id: 'sales', tab: 'Plan sales', title: 'Plan sales over time', about: 'Money from plans: first payments and renewals, before refunds. Credit packs are not in it.', pick: p => p.salesCents ?? 0, format: adminUsdShort }
]
const metrics = computed(() => METRICS.filter(m => m.id !== 'sales' || props.money))
const picked = ref<MetricId>('visits')
const metric = computed(() => metrics.value.find(m => m.id === picked.value) ?? metrics.value[0]!)

const series = computed(() => props.trend?.series ?? [])
const before = computed(() => props.trend?.previousSeries ?? [])
const unit = computed(() => props.trend?.bucket ?? 'day')
const sum = (points: AdminTrendPoint[], m: Metric) => points.reduce((total, p) => total + m.pick(p), 0)

// Visits have only been counted since this chart was added. Until the whole period before is covered, comparing with
// it would show a rise that never happened.
const visitsSince = computed(() => (props.trend?.visitsSince ? new Date(props.trend.visitsSince) : null))
const startOf = (day: string) => new Date(`${day}T00:00:00`)
const visitsComparable = computed(() => !!visitsSince.value && !!props.previous && visitsSince.value <= startOf(props.previous.from))
const visitsNote = computed(() => {
  if (!props.trend || !props.range) return ''
  if (!visitsSince.value) return 'No visit has been counted yet. Counting began when this chart was added, so there is nothing from before.'
  if (visitsSince.value <= startOf(props.range.from)) return visitsComparable.value ? '' : `Visits are counted since ${fmtDateTime(props.trend.visitsSince)}, which is after the period before began, so the two periods cannot be compared yet.`
  return `Visits are counted since ${fmtDateTime(props.trend.visitsSince)}. Before that the line is at zero because nothing was counted, not because nobody came.`
})

const localCopy = import.meta.dev

const tabs = computed(() => metrics.value.map((m) => {
  const total = sum(series.value, m)
  const comparable = m.id !== 'visits' || visitsComparable.value
  return { ...m, total, change: props.trend && comparable ? pctChange(total, sum(before.value, m)) : undefined }
}))
const tab = computed(() => tabs.value.find(t => t.id === metric.value.id)!)

/** "↑ 12%" in green or red, "new" when the period before had nothing, and nothing at all when it did not move. */
const changeOf = (change: number | null | undefined) => {
  if (change === undefined || change === 0) return null
  if (change === null) return { text: 'new', arrow: '↑', word: 'up', tone: 'text-emerald-700' }
  return change > 0
    ? { text: pctText(change), arrow: '↑', word: 'up', tone: 'text-emerald-700' }
    : { text: pctText(-change), arrow: '↓', word: 'down', tone: 'text-rose-700' }
}

// Points that have not begun yet are not drawn, and the one that is running now is dotted.
const now = ref(Date.now())
watch(() => props.trend, () => { now.value = Date.now() })
const begins = computed(() => series.value.map(p => new Date(p.bucket).getTime()))
const started = computed(() => begins.value.filter(t => t <= now.value).length)
const open = computed(() => {
  const i = started.value - 1
  if (i < 0 || !props.range) return false
  const ends = begins.value[i + 1] ?? startOf(addDays(props.range.to, 1)).getTime()
  return ends > now.value
})

const chart = computed(() => ({
  labels: series.value.map(p => trendLabel(p.bucket, unit.value)),
  titles: series.value.map(p => trendLabel(p.bucket, unit.value, true)),
  values: series.value.map(metric.value.pick),
  previous: before.value.map(metric.value.pick),
  previousTitles: before.value.map(p => trendLabel(p.bucket, unit.value, true)),
  name: props.range ? fmtRange(props.range) : '',
  previousName: props.previous ? fmtRange(props.previous) : '',
  started: started.value,
  open: open.value,
  format: metric.value.format,
  label: `${metric.value.title}, compared with the period before`
}))
const UNIT_WORDS: Record<TrendBucket, string> = { hour: 'hour by hour', day: 'day by day', week: 'week by week', month: 'month by month' }
</script>

<template>
  <section class="rounded-2xl border border-border bg-white" aria-label="Trend">
    <div class="grid grid-cols-2 gap-1 border-b border-border p-1.5" :class="metrics.length === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'" role="tablist" aria-label="What the chart shows">
      <button
        v-for="t in tabs"
        :key="t.id"
        type="button"
        role="tab"
        :aria-selected="t.id === metric.id"
        class="rounded-xl px-3 py-2 text-left transition"
        :class="t.id === metric.id ? 'bg-secondary' : 'hover:bg-muted/60'"
        @click="picked = t.id"
      >
        <span class="block text-xs font-semibold" :class="t.id === metric.id ? 'text-primary' : 'text-muted-foreground'">{{ t.tab }}</span>
        <span class="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
          <span class="text-base font-extrabold tabular-nums" :class="loading ? 'animate-pulse text-muted-foreground/40' : ''">{{ loading ? '–' : t.format(t.total) }}</span>
          <span v-if="!loading && changeOf(t.change)" class="text-xs font-bold" :class="changeOf(t.change)!.tone">
            <span aria-hidden="true">{{ changeOf(t.change)!.arrow }}</span><span class="sr-only">{{ changeOf(t.change)!.word }}</span> {{ changeOf(t.change)!.text }}
          </span>
        </span>
      </button>
    </div>

    <div class="p-5" role="tabpanel">
      <p class="flex flex-wrap items-baseline gap-x-2">
        <span class="text-3xl font-extrabold tracking-tight tabular-nums" :class="loading ? 'animate-pulse text-muted-foreground/40' : ''">{{ loading ? '–' : metric.format(tab.total) }}</span>
        <span v-if="!loading && changeOf(tab.change)" class="text-lg font-bold" :class="changeOf(tab.change)!.tone">
          <span aria-hidden="true">{{ changeOf(tab.change)!.arrow }}</span><span class="sr-only">{{ changeOf(tab.change)!.word }}</span> {{ changeOf(tab.change)!.text }}
        </span>
        <span v-if="!loading && previous && tab.change !== undefined" class="text-xs font-medium text-muted-foreground">vs {{ fmtRange(previous) }}</span>
      </p>
      <h2 class="mt-2 text-sm font-extrabold">{{ metric.title }}<span v-if="trend" class="font-medium text-muted-foreground">, {{ UNIT_WORDS[unit] }}</span></h2>
      <p class="mt-0.5 max-w-3xl text-xs text-muted-foreground">{{ metric.about }}</p>
      <p v-if="metric.id === 'visits' && (visitsNote || localCopy)" class="mt-2 max-w-3xl rounded-xl bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900">{{ visitsNote }}<template v-if="localCopy"> This is a local test copy of the website: visits to it are counted here too, but never on the live website.</template></p>
      <AdminLineChart class="mt-4" v-bind="chart" />
    </div>
  </section>
</template>
