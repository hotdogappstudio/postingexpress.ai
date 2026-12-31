<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Calendar — PostingExpress.ai'), robots: 'noindex' })

// One month of posts. A computer shows the weeks, a phone the days that have something. Everything here is drawn in
// the browser: which day a post falls on depends on the reader's own clock.
const now = useNow()
const { hour } = usePostTime()
const month = ref({ year: new Date(now.value).getFullYear(), month: new Date(now.value).getMonth() })
function go(step: number) {
  const d = new Date(month.value.year, month.value.month + step, 1)
  month.value = { year: d.getFullYear(), month: d.getMonth() }
}
function today() {
  const d = new Date()
  month.value = { year: d.getFullYear(), month: d.getMonth() }
}
const days = computed(() => calendarDays(month.value.year, month.value.month))
const query = computed(() => {
  const last = days.value.at(-1)!
  return { from: days.value[0]!.toISOString(), to: new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1).toISOString() }
})
const { data, error: loadError, refresh, pending } = useFetch<PostCalendar>('/api/posts/calendar', { query, server: false, lazy: true })
const { busy, error, notice, run } = usePostRun(refresh)

const byDay = computed(() => {
  const list = new Map<string, PlannedPost[]>()
  for (const p of data.value?.posts ?? []) {
    const key = dayKey(p.plannedAt ?? p.postedAt!)
    list.set(key, [...list.get(key) ?? [], p])
  }
  return list
})
const busyDays = computed(() => days.value.filter(d => byDay.value.has(dayKey(d))))
/** Not posted, and their day has passed (before the month shown). */
const late = computed(() => data.value?.open.filter(p => p.plannedAt) ?? [])
const noDay = computed(() => data.value?.open.filter(p => !p.plannedAt) ?? [])

const title = computed(() => new Date(month.value.year, month.value.month, 1).toLocaleDateString(uiTag(), { month: 'long', year: 'numeric' }))
const weekdays = computed(() => days.value.slice(0, 7).map(d => d.toLocaleDateString(uiTag(), { weekday: 'short' })))
const dayName = (d: Date) => d.toLocaleDateString(uiTag(), { weekday: 'long', day: 'numeric', month: 'long' })
const zone = browserTimeZone()?.replace(/_/g, ' ') ?? ''

// ---------- The post that is open ----------
const openId = ref('')
const opened = computed(() => [...data.value?.posts ?? [], ...data.value?.open ?? []].find(p => p.id === openId.value))
const box = ref<HTMLElement | null>(null)
let before: HTMLElement | null = null
function show(id: string) {
  before = document.activeElement as HTMLElement | null
  error.value = notice.value = ''
  openId.value = id
  nextTick(() => box.value?.focus())
}
function close() {
  openId.value = ''
  before?.focus()
}
const DOT: Record<PostState, string> = { waiting: 'bg-amber-500', approved: 'bg-emerald-500', due: 'bg-primary', posted: 'bg-zinc-400' }
const stateOf = (p: PlannedPost) => postState(p, now.value)
const spoken = (p: PlannedPost) => `${postNetworkName(p.network)}, ${countryLabel(p.country)}, ${p.campaign}, ${tx(POST_STATES[stateOf(p)].label)}`
const round = 'grid h-10 w-10 place-items-center rounded-full border border-border bg-white hover:border-primary hover:text-primary'
const chip = 'flex w-full items-center gap-1.5 rounded-lg border border-border bg-white px-2 py-1.5 text-left text-xs hover:border-primary'
</script>

<template>
  <div>
    <DashPageHeader hub="calendar" :description="tx('What goes out on which day.')" />
    <p class="mb-6 rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">{{ tx('Posts do not go out by themselves yet. When it is time, open the post, copy the text and the picture, post it yourself, and press "I posted it".') }}</p>

    <ClientOnly>
      <div class="space-y-6">
        <DashCard v-if="loadError">
          <p role="alert" class="text-sm font-semibold text-rose-600">{{ tx('We could not load your calendar. Please refresh the page.') }}</p>
        </DashCard>

        <DashCard v-if="late.length" :title="tx('Still to post')" :subtitle="tx('Their day has passed. Post them, or choose another day.')">
          <ul class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            <li v-for="p in late" :key="p.id"><button type="button" :class="chip" :aria-label="spoken(p)" @click="show(p.id)"><span class="h-2 w-2 shrink-0 rounded-full" :class="DOT[stateOf(p)]" /><span class="font-bold">{{ postNetworkName(p.network) }}</span><span class="truncate text-muted-foreground">{{ countryLabel(p.country) }} · {{ p.campaign }}</span></button></li>
          </ul>
        </DashCard>

        <DashCard v-if="!loadError">
          <div class="mb-4 flex flex-wrap items-center gap-2">
            <h2 class="mr-auto text-lg font-extrabold tracking-tight" aria-live="polite">{{ title }}</h2>
            <button type="button" class="inline-flex h-10 items-center rounded-full border border-border bg-white px-4 text-sm font-bold hover:border-primary hover:text-primary" @click="today">{{ tx('Today') }}</button>
            <button type="button" :class="round" :aria-label="tx('Month before')" @click="go(-1)"><AppIcon name="arrow" class="h-4 w-4 rotate-180" /></button>
            <button type="button" :class="round" :aria-label="tx('Next month')" @click="go(1)"><AppIcon name="arrow" class="h-4 w-4" /></button>
          </div>

          <!-- A computer: whole weeks -->
          <div class="hidden overflow-hidden rounded-2xl border border-border lg:block" :class="pending ? 'opacity-60' : ''">
            <div class="grid grid-cols-7 border-b border-border bg-muted/50"><span v-for="w in weekdays" :key="w" class="px-2 py-2 text-xs font-bold text-muted-foreground">{{ w }}</span></div>
            <div class="grid grid-cols-7">
              <div v-for="(d, i) in days" :key="dayKey(d)" class="min-h-28 min-w-0 space-y-1 border-border p-1.5" :class="[i % 7 ? 'border-l' : '', i > 6 ? 'border-t' : '', d.getMonth() === month.month ? '' : 'bg-muted/30']">
                <span class="grid h-6 w-6 place-items-center rounded-full text-xs font-bold" :class="dayKey(d) === dayKey(now) ? 'bg-primary text-white' : d.getMonth() === month.month ? '' : 'text-muted-foreground'">{{ d.getDate() }}</span>
                <button v-for="p in byDay.get(dayKey(d))" :key="p.id" type="button" :class="chip" :aria-label="spoken(p)" :title="p.campaign" @click="show(p.id)">
                  <span class="h-2 w-2 shrink-0 rounded-full" :class="DOT[stateOf(p)]" />
                  <span class="min-w-0 flex-1"><span class="block truncate font-bold">{{ postNetworkName(p.network) }}</span><span class="block truncate text-[11px] text-muted-foreground">{{ hour(p.plannedAt ?? p.postedAt!) }} · {{ countryLabel(p.country) }}</span></span>
                </button>
              </div>
            </div>
          </div>
          <!-- A phone: the days that have something -->
          <div class="space-y-4 lg:hidden" :class="pending ? 'opacity-60' : ''">
            <section v-for="d in busyDays" :key="dayKey(d)">
              <h3 class="mb-1.5 text-xs font-bold text-muted-foreground">{{ dayName(d) }}</h3>
              <button v-for="p in byDay.get(dayKey(d))" :key="p.id" type="button" :class="chip" class="mb-1.5 min-h-11" :aria-label="spoken(p)" @click="show(p.id)">
                <span class="h-2 w-2 shrink-0 rounded-full" :class="DOT[stateOf(p)]" /><span class="shrink-0 whitespace-nowrap tabular-nums">{{ hour(p.plannedAt ?? p.postedAt!) }}</span><span class="font-bold">{{ postNetworkName(p.network) }}</span><span class="truncate text-muted-foreground">{{ countryLabel(p.country) }} · {{ p.campaign }}</span>
              </button>
            </section>
          </div>
          <p v-if="!data && pending" class="mt-4 text-sm text-muted-foreground">{{ tx('Loading…') }}</p>
          <p v-else-if="data && !busyDays.length" class="mt-4 text-sm text-muted-foreground">{{ tx('Nothing is planned in this month.') }}</p>

          <ul class="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <li v-for="(s, id) in POST_STATES" :key="id" class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full" :class="DOT[id]" />{{ tx(s.label) }}</li>
            <li v-if="zone" class="sm:ml-auto">{{ tx('Times are in your time zone: {zone}', { zone }) }}</li>
          </ul>
        </DashCard>

        <DashCard v-if="noDay.length" :title="tx('No day yet')" :subtitle="tx('Open a post to choose its day.')">
          <ul class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            <li v-for="p in noDay" :key="p.id"><button type="button" :class="chip" class="min-h-10" :aria-label="spoken(p)" @click="show(p.id)"><span class="h-2 w-2 shrink-0 rounded-full" :class="DOT[stateOf(p)]" /><span class="font-bold">{{ postNetworkName(p.network) }}</span><span class="truncate text-muted-foreground">{{ countryLabel(p.country) }} · {{ p.campaign }}</span></button></li>
          </ul>
        </DashCard>
      </div>

      <div v-if="opened" class="fixed inset-0 z-[60] overflow-y-auto bg-zinc-900/30 p-4" @click.self="close" @keydown.esc="close">
        <div ref="box" role="dialog" aria-modal="true" :aria-label="spoken(opened)" tabindex="-1" class="mx-auto my-8 w-full max-w-lg rounded-3xl bg-white p-4 shadow-pop outline-none sm:p-5">
          <div class="mb-2 flex justify-end"><button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" @click="close"><AppIcon name="x" class="h-4 w-4" /></button></div>
          <p v-if="notice" role="status" class="mb-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{{ notice }}</p>
          <p v-if="error" role="alert" class="mb-3 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 [overflow-wrap:anywhere]">{{ error }}</p>
          <DashPlannedPost :key="opened.id" :post="opened" :busy="busy" :run="run" />
        </div>
      </div>
      <template #fallback><DashCard><p class="text-sm text-muted-foreground">{{ tx('Loading…') }}</p></DashCard></template>
    </ClientOnly>
  </div>
</template>
