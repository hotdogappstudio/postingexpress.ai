<script setup lang="ts">
/**
 * What is behind a tile of the Traffic & Rivals page: the number again with its change, a chart of the period, and
 * the long list that explains it (see SearchRowsBy):
 *   query  "Visits from Google": what people searched;
 *   page   "Times shown on Google": the pages seen most;
 *   ai     Google's AI answers: the pages seen most there.
 * The number and the chart come from what the page has loaded already. The list is asked for when the box opens,
 * for the period the page shows.
 */
const props = defineProps<{
  /** Which list is open. Null: the box is closed. */
  by: SearchRowsBy | null
  traffic: SearchTraffic
  period: TrafficPeriod
}>()
const emit = defineEmits<{ close: [] }>()

const { selected } = useCurrentSite()
const titleId = useId()
const closeButton = ref<HTMLButtonElement | null>(null)

// The last list that was open stays drawn while the box fades away.
const shown = ref<SearchRowsBy>('query')
const rows = ref<SearchRow[] | null>(null)
const failed = ref('')
/** Goes up with each question, so an answer that comes back late for another list is dropped. */
let asked = 0

async function load() {
  const mine = ++asked
  rows.value = null
  failed.value = ''
  try {
    const answer = await $fetch<SearchRowsResult>('/api/google/search-rows', { query: { domain: selected.value, by: shown.value, ...periodQuery(props.period) } })
    if (mine !== asked) return
    if (answer.status === 'ok' && answer.data) rows.value = answer.data.rows
    else failed.value = answer.message || tx('We couldn\'t load this list just now.')
  } catch {
    if (mine === asked) failed.value = tx('We couldn\'t load this list just now.')
  }
}

watch(() => props.by, (by) => {
  if (!by) return
  shown.value = by
  load()
  nextTick(() => closeButton.value?.focus())
// At once too: the box can be drawn anew while a list is open (the page's numbers went away and came back).
}, { immediate: true })

const view = computed(() => {
  const t = props.traffic
  const ai = t.ai
  switch (shown.value) {
    case 'page': return {
      label: tx('Times shown on Google'), total: t.totals.impressions, change: changePct(t.totals.impressions, t.previous?.impressions),
      about: tx('How often people saw your website in Google search results.'), list: tx('Your most seen pages'), color: '#10b981',
      daily: t.daily.map(d => ({ date: d.date, value: d.impressions })), empty: tx('No page visits to show for this period.')
    }
    case 'ai': return {
      label: tx('Times shown in Google\'s AI answers'), total: ai?.impressions ?? 0, change: ai ? changePct(ai.impressions, ai.previous?.impressions) : null,
      about: tx('How often people saw your website in Google\'s AI Overviews and AI Mode.'), list: tx('Your most seen pages in AI answers'), color: '#0ea5e9',
      daily: (ai?.daily ?? []).map(d => ({ date: d.date, value: d.impressions })), empty: tx('Google has no AI answer numbers for this period.')
    }
    default: return {
      label: tx('Visits from Google'), total: t.totals.clicks, change: changePct(t.totals.clicks, t.previous?.clicks),
      about: tx('People who came to your website from Google search.'), list: tx('What people searched'), color: '#6c47ff',
      daily: t.daily.map(d => ({ date: d.date, value: d.clicks })), empty: tx('Google hasn\'t shared any search words for this period.')
    }
  }
})
const chart = computed(() => {
  const { values, labels } = trafficChartOf(view.value.daily)
  return { series: [{ name: view.value.label, values, color: view.value.color }], labels }
})
const range = computed(() => `${trafficDay(props.traffic.range.start)} – ${trafficDay(props.traffic.range.end)}`)
/** Under the chart of Google's AI answers: why this list has fewer columns and where its numbers start. */
const aiNote = computed(() => tx('Google counts AI Overviews and AI Mode together. It does not share your position there or what people asked, and it has these numbers from {date} on.', { date: trafficDay(GOOGLE_AI_SINCE) }))

const isPages = computed(() => shown.value !== 'query')
const pathOf = (url: string) => { try { const u = new URL(url); return u.pathname + u.search } catch { return url } }
const isLink = (key: string) => /^https?:\/\//.test(key)
const num = (n: number) => n.toLocaleString(uiTag())
/** A place on Google, always with one decimal, so the column lines up: 2.0, 11.3. */
const place = (n: number) => n.toLocaleString(uiTag(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })

const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && props.by) emit('close') }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Transition name="fade">
    <div v-if="by" class="fixed inset-0 z-[60] overflow-y-auto bg-zinc-900/30 p-3 sm:p-4" role="dialog" aria-modal="true" :aria-labelledby="titleId" @click.self="emit('close')">
      <div class="mx-auto my-4 w-full max-w-2xl rounded-3xl bg-white p-5 shadow-pop sm:my-10 sm:p-7">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <!-- Just released: "Beta" until the owner says it is tested (see .cursor/rules/beta-before-new.mdc). -->
            <div class="flex flex-wrap items-center gap-2">
              <h2 :id="titleId" class="text-xs font-bold uppercase tracking-wide text-muted-foreground">{{ view.label }}</h2>
              <span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span>
            </div>
            <p class="mt-1 flex flex-wrap items-baseline gap-x-2.5">
              <span class="text-3xl font-extrabold tracking-tight">{{ num(view.total) }}</span>
              <span v-if="view.change != null" class="text-xs font-bold" :class="view.change < 0 ? 'text-rose-600' : view.change > 0 ? 'text-emerald-600' : 'text-muted-foreground'">{{ tx('{change} vs before', { change: signed(view.change, '%') }) }}</span>
            </p>
            <p class="mt-1 text-sm text-muted-foreground">{{ view.about }} <span class="whitespace-nowrap">{{ range }}</span></p>
          </div>
          <button ref="closeButton" type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" @click="emit('close')"><AppIcon name="x" class="h-4 w-4" /></button>
        </div>

        <DashChart class="mt-4" :series="chart.series" :labels="chart.labels" :height="120" :label="view.label" />
        <p v-if="shown === 'ai'" class="mt-3 rounded-2xl bg-muted/50 px-4 py-3 text-xs leading-relaxed text-muted-foreground">{{ aiNote }}</p>

        <div class="mt-6 flex items-baseline justify-between gap-3">
          <h3 class="text-sm font-extrabold">{{ view.list }}</h3>
          <span v-if="rows && rows.length >= TRAFFIC_ROWS_MAX" class="text-xs font-semibold text-muted-foreground">{{ tx('Top {count}', { count: rows.length }) }}</span>
        </div>

        <p v-if="failed" role="alert" class="mt-3 flex flex-wrap items-center gap-3 text-sm font-semibold text-rose-600">
          {{ failed }}
          <button type="button" class="inline-flex h-8 items-center rounded-full border border-border px-3 text-xs font-bold text-foreground hover:bg-muted" @click="load">{{ tx('Try again') }}</button>
        </p>
        <p v-else-if="!rows" class="mt-3 flex items-center gap-2.5 text-sm text-muted-foreground"><span class="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />{{ tx('Loading…') }}</p>
        <p v-else-if="!rows.length" class="mt-3 text-sm text-muted-foreground">{{ view.empty }}</p>
        <div v-else class="-mx-5 mt-2 overflow-x-auto sm:-mx-7">
          <table class="w-full text-sm">
            <thead class="text-left text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              <tr class="border-b border-border">
                <th class="py-2 pl-5 pr-2 sm:pl-7" colspan="2">{{ isPages ? tx('Page') : tx('Search') }}</th>
                <th v-if="shown !== 'ai'" class="px-2 py-2 text-right">{{ tx('Position') }}</th>
                <th class="px-2 py-2 text-right">{{ tx('Visits') }}</th>
                <th class="py-2 pl-2 pr-5 text-right sm:pr-7">{{ tx('Shown') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(r, i) in rows" :key="r.key" class="border-b border-border/60 last:border-0">
                <td class="w-px py-2.5 pl-5 pr-2 text-xs tabular-nums text-muted-foreground sm:pl-7">{{ i + 1 }}</td>
                <!-- As wide as the room that is left, and never wider: a long address or search takes a second line, and
                     is cut short with "…" after that, instead of pushing the numbers out. -->
                <td class="w-full max-w-0 py-2.5 pr-2 font-semibold">
                  <a v-if="isPages && isLink(r.key)" :href="r.key" target="_blank" rel="noopener noreferrer" class="group flex items-start gap-1.5 hover:text-primary">
                    <span class="line-clamp-2 break-all">{{ pathOf(r.key) }}</span><AppIcon name="external" class="mt-1 h-3 w-3 shrink-0 text-muted-foreground group-hover:text-primary" />
                  </a>
                  <span v-else class="line-clamp-2" :class="isPages ? 'break-all' : '[overflow-wrap:anywhere]'">{{ isPages ? pathOf(r.key) : r.key }}</span>
                </td>
                <td v-if="shown !== 'ai'" class="px-2 py-2.5 text-right text-xs font-bold tabular-nums">{{ r.position == null ? '–' : place(r.position) }}</td>
                <td class="px-2 py-2.5 text-right font-extrabold tabular-nums">{{ num(r.clicks) }}</td>
                <td class="py-2.5 pl-2 pr-5 text-right tabular-nums text-muted-foreground sm:pr-7">{{ num(r.impressions) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </Transition>
</template>
