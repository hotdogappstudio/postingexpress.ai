<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Marketing — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const router = useRouter()
const { can } = useStaff()
const r = useAdminRange()
/** Revenue and the return on ad spend are only sent to roles that may see revenue. */
const money = computed(() => can('revenue.view'))

// ---------- Countries: kept in the address, so a view can be bookmarked and shared ----------
const picked = computed<string[]>({
  get: () => [...new Set(String(route.query.countries ?? '').split(',').map(c => c.trim()).filter(c => c === 'unknown' || isCountry(c)))].slice(0, MARKETING_MAX_COUNTRIES),
  set: (list) => { router.replace({ query: { ...route.query, countries: list.length ? list.join(',') : undefined } }) }
})
const countriesParam = computed(() => picked.value.join(',') || undefined)
function toggleCountry(code: string) {
  if (picked.value.includes(code)) picked.value = picked.value.filter(c => c !== code)
  else if (picked.value.length < MARKETING_MAX_COUNTRIES) picked.value = [...picked.value, code]
}
const where = computed(() => (picked.value.length ? picked.value.map(marketingCountryName).join(', ') : 'all countries'))

// ---------- The report ----------
const query = computed(() => ({ ...r.query.value, countries: countriesParam.value }))
const { data, status, error, refresh } = useLazyFetch<AdminMarketing>('/api/admin/marketing', { query })
const loading = computed(() => status.value === 'pending' && !data.value)
const t = computed(() => data.value?.totals)
const prev = computed(() => data.value?.previousTotals)
const vs = computed(() => (data.value && prev.value ? `vs ${fmtRange(data.value.previous)}` : ''))
const change = (pick: (x: AdminMarketingNumbers) => number) => (t.value && prev.value ? pctChange(pick(t.value), pick(prev.value)) : undefined)
const count = (n: number | null | undefined) => (n ?? 0).toLocaleString('en')
const visitShare = (visits: number) => pctText(ratio(visits, t.value?.visits ?? 0), 0)

// Return on ad spend looks at the channels money was spent on: revenue from the customers who first came through
// them, for every dollar spent on them. Revenue from unpaid channels is not the ads' doing.
const paidNetCents = computed(() => (money.value && data.value ? data.value.channels.filter(c => c.spendCents > 0).reduce((n, c) => n + (c.netCents ?? 0), 0) : null))

const groupingText = computed(() => (!data.value ? '' : data.value.bucket === 'hour' ? 'hour by hour' : ADMIN_BUCKET_LABELS[data.value.bucket].toLowerCase()))
const chart = computed(() => {
  const d = data.value
  const bucket = d?.bucket ?? 'day'
  const buckets = d?.buckets ?? []
  return {
    labels: buckets.map(b => trendLabel(b, bucket)),
    titles: buckets.map(b => trendLabel(b, bucket, true)),
    series: (d?.series ?? []).map(s => ({ name: channelLabel(s.channel), color: channelColor(s.channel), values: s.values })),
    // The period before, lined up bar for bar (first day against first day).
    line: d?.previousSeries ? { name: 'Previous period (all channels)', values: d.previousSeries } : null
  }
})

const sourcesNote = computed(() => {
  const d = data.value
  if (!d) return ''
  if (!d.sourcesSince) return 'Where a visit comes from is recorded from now on. Visits and sign-ups from before show as "Not recorded".'
  if (d.sourcesSince.slice(0, 10) > d.range.from) return `Where a visit comes from has been recorded since ${fmtDate(d.sourcesSince)}. Earlier visits show as "Not recorded".`
  return ''
})

const funnel = computed(() => {
  const x = t.value
  if (!x) return []
  const of = (part: number, whole: number, what: string) => (whole > 0 ? `${pctText(ratio(part, whole))} of ${what}` : '')
  return [
    { key: 'visits', label: 'Visits', value: x.visits, color: '#6c47ff' },
    { key: 'signups', label: 'Sign-ups', value: x.signups, color: '#8b6cff', detail: of(x.signups, x.visits, 'visits') },
    { key: 'trials', label: 'Free trials started', value: x.trials, color: '#a78bfa', detail: of(x.trials, x.signups, 'sign-ups') },
    { key: 'paying', label: 'New paying customers', value: x.newPaying, color: '#10b981', detail: of(x.newPaying, x.signups, 'sign-ups') }
  ]
})
const deviceRows = computed(() => (data.value?.devices ?? []).map(d => ({ key: d.device || 'none', label: DEVICE_LABELS[d.device] ?? (d.device || 'Not known'), value: d.visits })))
const channelAbout = (id: string) => MARKETING_CHANNELS.find(c => c.id === id)?.about ?? ''
const quiet = (row: AdminMarketingNumbers) => !row.visits && !row.signups && !row.newPaying && !row.spendCents

// ---------- Lists: the biggest first, the rest on request ----------
const SHOWN = 12
const sourceChannel = ref<MarketingChannelId | ''>('')
const sourceChannels = computed(() => MARKETING_CHANNELS.filter(c => data.value?.sources.some(s => s.channel === c.id)))
watch(sourceChannels, (list) => { if (sourceChannel.value && !list.some(c => c.id === sourceChannel.value)) sourceChannel.value = '' })
const sources = computed(() => (data.value?.sources ?? []).filter(s => !sourceChannel.value || s.channel === sourceChannel.value))
const allSources = ref(false)
const allLandings = ref(false)
const allCampaigns = ref(false)
const allCountries = ref(false)
const cut = <T>(list: T[] | undefined, all: boolean) => (all ? list ?? [] : (list ?? []).slice(0, SHOWN))

// ---------- Countries side by side ----------
const compare = computed(() => data.value?.compare ?? null)
const compareLines = computed(() => (compare.value ?? []).map((c, i) => ({ name: c.name, color: MARKETING_COUNTRY_COLORS[i % MARKETING_COUNTRY_COLORS.length]!, values: c.series })))
const compareRows = computed<{ label: string; value: (n: AdminMarketingNumbers) => string }[]>(() => [
  { label: 'Visits', value: n => count(n.visits) },
  { label: 'Sign-ups', value: n => count(n.signups) },
  { label: 'Visit to sign-up rate', value: n => signupRate(n.signups, n.visits) },
  { label: 'Free trials started', value: n => count(n.trials) },
  { label: 'New paying customers', value: n => count(n.newPaying) },
  { label: 'Ad spend', value: n => (n.spendCents ? adminUsd(n.spendCents) : '–') },
  { label: 'Cost per sign-up', value: n => spendPer(n.spendCents, n.signups) },
  { label: 'Cost per new paying customer', value: n => spendPer(n.spendCents, n.newPaying) },
  ...(money.value ? [
    { label: 'Revenue', value: (n: AdminMarketingNumbers) => adminUsd(n.netCents) },
    { label: 'Revenue for every $1 of ad spend', value: (n: AdminMarketingNumbers) => roasText(n.netCents, n.spendCents) }
  ] : [])
])
const mixWidth = (visits: number, all: { visits: number }[]) => `${ratio(visits, all.reduce((n, c) => n + c.visits, 0)) ?? 0}%`

// ---------- The free check and its sign-up box: where people stop ----------
const { data: steps, status: stepsStatus, error: stepsError } = useLazyFetch<AdminSignupFunnel>('/api/admin/marketing/signup-steps', { query })
const stepsSince = computed(() => (steps.value?.since ? fmtDay(steps.value.since.slice(0, 10)) : ''))

// ---------- Cohorts: the last 12 months, whatever period is picked ----------
const basis = ref<'signup' | 'paid'>('paid')
const cohortChannel = ref<MarketingChannelId | ''>('')
const cohortQuery = computed(() => ({ basis: basis.value, tz: r.query.value.tz, countries: countriesParam.value }))
const { data: cohorts, status: cohortStatus, error: cohortError } = useLazyFetch<AdminMarketingCohorts>('/api/admin/marketing/cohorts', { query: cohortQuery })
watch(cohorts, (c) => { if (cohortChannel.value && !c?.channels.some(g => g.channel === cohortChannel.value)) cohortChannel.value = '' })
const cohortRows = computed(() => {
  const c = cohorts.value
  if (!c) return []
  return sumCohorts(c.months, c.channels.filter(g => !cohortChannel.value || g.channel === cohortChannel.value).map(g => g.rows))
})
const BASES = [{ id: 'paid', label: 'Paying customers' }, { id: 'signup', label: 'Sign-ups' }] as const

const select = 'h-10 rounded-full border border-border bg-white px-3 text-sm font-semibold outline-none focus:border-primary'
const more = 'mt-3 text-xs font-bold text-primary hover:underline'
const dot = 'h-2 w-2 shrink-0 rounded-full'
</script>

<template>
  <div>
    <AdminPageHeader title="Marketing" description="Where visitors come from, the pages they land on, and what each channel and country turns into: sign-ups, trials, paying customers and what they cost.">
      <AdminCountryPicker v-model="picked" :available="data?.byCountry ?? []" />
      <AdminRangePicker grouping comparing />
    </AdminPageHeader>

    <p v-if="error" role="alert" class="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
      {{ apiErrorMessage(error) }}
      <button type="button" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-rose-700" @click="refresh()">Try again</button>
    </p>
    <p v-if="sourcesNote" class="mb-3 flex items-center gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-900"><AppIcon name="clock" class="h-4 w-4 shrink-0" />{{ sourcesNote }}</p>
    <p v-if="data?.untiedSpendCents" class="mb-3 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
      <AppIcon name="alert" class="h-4 w-4 shrink-0" />{{ adminUsd(data.untiedSpendCents) }} of ad spend in this period is not for one country, so it is left out while {{ picked.length === 1 ? 'a country is' : 'countries are' }} picked.
    </p>

    <section class="grid grid-cols-2 gap-3 lg:grid-cols-4" :aria-label="`Marketing figures for ${where}`">
      <AdminKpiCard label="Visits" icon="users" :value="count(t?.visits)" :change="change(x => x.visits)" :hint="vs || where" :loading="loading" />
      <AdminKpiCard label="Sign-ups" icon="user" tone="bg-emerald-100 text-emerald-800" :value="count(t?.signups)" :change="change(x => x.signups)" :hint="vs" :loading="loading" />
      <AdminKpiCard label="Visit to sign-up rate" icon="target" :value="t ? signupRate(t.signups, t.visits) : '–'" :change="change(x => (x.visits ? x.signups / x.visits : 0))" :hint="prev ? `was ${signupRate(prev.signups, prev.visits)}` : 'sign-ups per 100 visits'" :loading="loading" />
      <AdminKpiCard label="Free trials started" icon="hourglass" tone="bg-sky-100 text-sky-800" :value="count(t?.trials)" :change="change(x => x.trials)" :hint="vs" :loading="loading" />
      <AdminKpiCard label="New paying customers" icon="card" tone="bg-emerald-100 text-emerald-800" :value="count(t?.newPaying)" :change="change(x => x.newPaying)" :hint="vs || 'first plan payment'" :loading="loading" />
      <AdminKpiCard label="Ad spend" icon="wallet" tone="bg-amber-100 text-amber-800" :value="adminUsdShort(t?.spendCents ?? 0)" :hint="t?.spendCents ? (prev ? `was ${adminUsdShort(prev.spendCents)}` : 'in this period') : 'none entered for this period'" :loading="loading" />
      <AdminKpiCard label="Cost per sign-up" icon="chart" good-when="down" :value="t ? spendPer(t.spendCents, t.signups) : '–'" :change="t?.spendCents && t.signups && prev?.spendCents && prev.signups ? change(x => x.spendCents / x.signups) : undefined" :hint="t?.spendCents ? `${spendPer(t.spendCents, t.newPaying)} per new paying customer` : 'ad spend ÷ sign-ups'" :loading="loading" />
      <AdminKpiCard v-if="money" label="Return on ad spend" icon="trend" :value="t ? roasText(paidNetCents, t.spendCents) : '–'" :hint="t?.spendCents ? `${adminUsdShort(paidNetCents)} revenue from the channels with spend` : 'revenue for every $1 of ad spend'" :loading="loading" />
      <AdminKpiCard v-else label="Cost per new paying customer" icon="trend" good-when="down" :value="t ? spendPer(t.spendCents, t.newPaying) : '–'" hint="ad spend ÷ new paying customers" :loading="loading" />
    </section>

    <div class="mt-6 grid gap-6 lg:grid-cols-3">
      <DashCard class="lg:col-span-2" title="Visits by channel" :subtitle="data ? `${fmtRange(data.range)}, ${groupingText}, ${where}.` : ''">
        <AdminBarChart v-bind="chart" :height="260" whole label="Visits per period, split by marketing channel" />
      </DashCard>
      <DashCard title="From visit to customer" subtitle="What happened in this period.">
        <AdminShareBars :rows="funnel" :percent="false" label="Visits, sign-ups, trials and new paying customers" />
        <template v-if="deviceRows.length">
          <h3 class="mb-2 mt-5 border-t border-border pt-4 text-sm font-extrabold tracking-tight">Devices</h3>
          <AdminShareBars :rows="deviceRows" label="Visits by kind of device" />
        </template>
      </DashCard>
    </div>

    <!-- The free check (/scan) and its sign-up box, step by step -->
    <DashCard id="free-check" class="mt-6 scroll-mt-24" title="Where people stop in the free check" :subtitle="`From opening the free check to starting a trial, for ${where}.${stepsSince ? ` Counted since ${stepsSince}.` : ''}`">
      <p v-if="stepsError" role="alert" class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{{ apiErrorMessage(stepsError) }}</p>
      <template v-else-if="steps">
        <AdminShareBars v-if="steps.rows.some(s => s.value > 0)" :rows="steps.rows" :percent="false" label="The steps of the free check and its sign-up box, with how often each was reached" :class="stepsStatus === 'pending' ? 'opacity-60' : ''" />
        <p v-else class="py-6 text-center text-sm text-muted-foreground">{{ stepsSince ? 'No step was reached in this period.' : 'Nothing counted yet. Counting starts with the first visitor who opens the free check.' }}</p>
        <div v-if="steps.rankRoi" class="mt-6 rounded-2xl border border-border bg-cream/40 p-4" :class="stepsStatus === 'pending' ? 'opacity-60' : ''">
          <h3 class="text-sm font-extrabold tracking-tight">Free check ranking spend</h3>
          <p class="mt-1 text-xs text-muted-foreground">DataForSEO and AI keyword pick cost to show Google positions on /scan, against sign-ups whose first visit was /scan or /free-check (direct login sign-ups are left out). Rank calls are cached, so they are not the same as opens.</p>
          <dl class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7 text-sm">
            <div><dt class="text-xs font-semibold text-muted-foreground">Opens</dt><dd class="mt-0.5 font-extrabold tabular-nums">{{ count(steps.rankRoi.opens) }}</dd></div>
            <div><dt class="text-xs font-semibold text-muted-foreground">Rank calls billed</dt><dd class="mt-0.5 font-extrabold tabular-nums">{{ count(steps.rankRoi.rankCalls) }}</dd></div>
            <div><dt class="text-xs font-semibold text-muted-foreground">Rank spend</dt><dd class="mt-0.5 font-extrabold tabular-nums">{{ adminCostFine(steps.rankRoi.rankSpendUsd) }}</dd></div>
            <div><dt class="text-xs font-semibold text-muted-foreground">Attributed sign-ups</dt><dd class="mt-0.5 font-extrabold tabular-nums">{{ count(steps.rankRoi.signups) }}</dd></div>
            <div><dt class="text-xs font-semibold text-muted-foreground">Open → sign-up</dt><dd class="mt-0.5 font-extrabold tabular-nums">{{ signupRate(steps.rankRoi.signups, steps.rankRoi.opens) }}</dd></div>
            <div><dt class="text-xs font-semibold text-muted-foreground">Cost / sign-up</dt><dd class="mt-0.5 font-extrabold tabular-nums">{{ steps.rankRoi.costPerSignupUsd == null ? '–' : adminCostFine(steps.rankRoi.costPerSignupUsd) }}</dd></div>
            <div><dt class="text-xs font-semibold text-muted-foreground">Cost / paying</dt><dd class="mt-0.5 font-extrabold tabular-nums">{{ steps.rankRoi.costPerPayingUsd == null ? '–' : adminCostFine(steps.rankRoi.costPerPayingUsd) }}</dd></div>
          </dl>
          <p class="mt-2 text-xs text-muted-foreground">Attributed trials {{ count(steps.rankRoi.trials) }} · attributed new paying {{ count(steps.rankRoi.newPaying) }}</p>
        </div>
      </template>
      <p v-else class="py-6 text-center text-sm text-muted-foreground">Loading…</p>
    </DashCard>

    <!-- The picked countries side by side -->
    <section v-if="compare" id="compare" class="mt-8 scroll-mt-24">
      <h2 class="mb-1 text-base font-extrabold tracking-tight">Countries side by side</h2>
      <p class="mb-3 text-sm text-muted-foreground">{{ where }}, {{ data ? fmtRange(data.range) : '' }}. A sign-up's country is where the account was created from.</p>
      <div class="grid gap-6 lg:grid-cols-2">
        <DashCard title="Visits" :subtitle="groupingText ? `One line per country, ${groupingText}.` : ''">
          <AdminMultiLineChart :labels="chart.labels" :titles="chart.titles" :lines="compareLines" label="Visits over time, one line per picked country" />
        </DashCard>
        <DashCard title="The numbers">
          <div class="-mx-2 overflow-x-auto">
            <table class="w-full text-sm">
              <thead><tr class="text-left text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                <th class="px-2 py-2 font-bold"><span class="sr-only">Number</span></th>
                <th v-for="(c, i) in compare" :key="c.code" class="px-2 py-2 text-right font-bold"><span class="inline-flex items-center gap-1.5"><span :class="dot" :style="{ backgroundColor: MARKETING_COUNTRY_COLORS[i % MARKETING_COUNTRY_COLORS.length] }" />{{ c.name }}</span></th>
              </tr></thead>
              <tbody>
                <tr v-for="row in compareRows" :key="row.label" class="border-t border-border tabular-nums">
                  <th scope="row" class="px-2 py-2 text-left font-semibold">{{ row.label }}</th>
                  <td v-for="c in compare" :key="c.code" class="whitespace-nowrap px-2 py-2 text-right font-bold">{{ row.value(c.numbers) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </DashCard>
      </div>
      <div class="mt-6 grid gap-6 sm:grid-cols-2" :class="compare.length > 2 ? 'xl:grid-cols-4' : ''">
        <DashCard v-for="(c, i) in compare" :key="c.code" :title="c.name" dense>
          <template #action><span class="h-3 w-3 rounded-full" :style="{ backgroundColor: MARKETING_COUNTRY_COLORS[i % MARKETING_COUNTRY_COLORS.length] }" aria-hidden="true" /></template>
          <p v-if="!c.channels.length" class="py-4 text-center text-sm text-muted-foreground">Nothing in this period.</p>
          <template v-else>
            <div class="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" :aria-label="`Visits from ${c.name} by channel`">
              <span v-for="m in c.channels" :key="m.channel" :style="{ width: mixWidth(m.visits, c.channels), backgroundColor: channelColor(m.channel) }" />
            </div>
            <ul class="mt-2.5 space-y-1 text-xs">
              <li v-for="m in c.channels" :key="m.channel" class="flex items-center justify-between gap-2">
                <span class="flex min-w-0 items-center gap-1.5 font-semibold"><span :class="dot" :style="{ backgroundColor: channelColor(m.channel) }" /><span class="truncate">{{ channelLabel(m.channel) }}</span></span>
                <span class="shrink-0 tabular-nums text-muted-foreground"><b class="text-foreground">{{ count(m.visits) }}</b> visits · {{ count(m.signups) }} sign-ups</span>
              </li>
            </ul>
            <h3 class="mb-1 mt-4 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Top sources</h3>
            <ol class="space-y-1 text-xs">
              <li v-for="s in c.sources" :key="`${s.channel}/${s.source}`" class="flex items-center justify-between gap-2">
                <span class="min-w-0 truncate font-semibold" :title="`${s.source} (${channelLabel(s.channel)})`">{{ s.source }}</span>
                <span class="shrink-0 tabular-nums text-muted-foreground"><b class="text-foreground">{{ count(s.visits) }}</b> · {{ count(s.signups) }} sign-ups</span>
              </li>
              <li v-if="!c.sources.length" class="text-muted-foreground">No source recorded yet.</li>
            </ol>
            <h3 class="mb-1 mt-4 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Top landing pages from outside</h3>
            <ol class="space-y-1 text-xs">
              <li v-for="l in c.landings" :key="l.path" class="flex items-center justify-between gap-2">
                <span class="min-w-0 truncate font-semibold" :title="l.path">{{ l.path }}</span>
                <span class="shrink-0 font-bold tabular-nums">{{ count(l.external) }}</span>
              </li>
              <li v-if="!c.landings.length" class="text-muted-foreground">No visit from outside yet.</li>
            </ol>
          </template>
        </DashCard>
      </div>
    </section>

    <section id="channels" class="mt-8 scroll-mt-24">
      <h2 class="mb-1 text-base font-extrabold tracking-tight">Performance by marketing channel</h2>
      <p class="mb-3 max-w-3xl text-sm text-muted-foreground">A sign-up, a trial and a customer count for the channel of that person's very first visit, so a channel gets the credit for everyone it first brought in.{{ money ? ' Revenue is what those customers paid in this period, after refunds.' : '' }}</p>
      <AdminTable :loading="status === 'pending'" :empty="!data" empty-text="Nothing to show.">
        <template #head>
          <tr><th>Channel</th><th class="num">Visits</th><th class="num">Share</th><th class="num">Sign-ups</th><th class="num">Sign-up rate</th><th class="num">Trials</th><th class="num">New paying</th><th class="num">Ad spend</th><th class="num">Cost per sign-up</th><th v-if="money" class="num">Revenue</th><th v-if="money" class="num">Return on ad spend</th></tr>
        </template>
        <tr v-for="c in data?.channels" :key="c.channel" :class="quiet(c) ? 'text-muted-foreground' : ''">
          <td>
            <span class="flex items-center gap-2 font-semibold"><span :class="dot" :style="{ backgroundColor: channelColor(c.channel) }" />{{ channelLabel(c.channel) }}</span>
            <span class="block max-w-xs pl-4 text-xs font-normal text-muted-foreground">{{ channelAbout(c.channel) }}</span>
          </td>
          <td class="num font-bold">{{ count(c.visits) }}</td>
          <td class="num text-muted-foreground">{{ visitShare(c.visits) }}</td>
          <td class="num font-bold">{{ count(c.signups) }}</td>
          <td class="num">{{ signupRate(c.signups, c.visits) }}</td>
          <td class="num">{{ count(c.trials) }}</td>
          <td class="num">{{ count(c.newPaying) }}</td>
          <td class="num">{{ c.spendCents ? adminUsd(c.spendCents) : '–' }}</td>
          <td class="num">{{ spendPer(c.spendCents, c.signups) }}</td>
          <td v-if="money" class="num">{{ adminUsd(c.netCents) }}</td>
          <td v-if="money" class="num font-bold">{{ roasText(c.netCents, c.spendCents) }}</td>
        </tr>
        <tr v-if="t" class="font-extrabold">
          <td>Total</td>
          <td class="num">{{ count(t.visits) }}</td>
          <td class="num" />
          <td class="num">{{ count(t.signups) }}</td>
          <td class="num">{{ signupRate(t.signups, t.visits) }}</td>
          <td class="num">{{ count(t.trials) }}</td>
          <td class="num">{{ count(t.newPaying) }}</td>
          <td class="num">{{ t.spendCents ? adminUsd(t.spendCents) : '–' }}</td>
          <td class="num">{{ spendPer(t.spendCents, t.signups) }}</td>
          <td v-if="money" class="num">{{ adminUsd(t.netCents) }}</td>
          <td v-if="money" class="num" />
        </tr>
      </AdminTable>
    </section>

    <section id="sources" class="mt-8 scroll-mt-24">
      <div class="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="text-base font-extrabold tracking-tight">Where the clicks come from</h2>
          <p class="mt-1 max-w-3xl text-sm text-muted-foreground">Each named source: Google, Meta (Facebook, Instagram and Threads), Yahoo Japan, Naver, LINE, ChatGPT and so on. Any other website goes by its address.</p>
        </div>
        <select v-if="sourceChannels.length > 1" v-model="sourceChannel" :class="select" aria-label="Channel">
          <option value="">All channels</option>
          <option v-for="c in sourceChannels" :key="c.id" :value="c.id">{{ c.label }}</option>
        </select>
      </div>
      <AdminTable :loading="status === 'pending'" :empty="!sources.length" empty-text="No visits in this period.">
        <template #head>
          <tr><th>Source</th><th>Channel</th><th class="num">Visits</th><th class="num">Share</th><th class="num">Sign-ups</th><th class="num">Sign-up rate</th><th class="num">Trials</th><th class="num">New paying</th><th class="num">Ad spend</th><th class="num">Cost per sign-up</th><th v-if="money" class="num">Revenue</th></tr>
        </template>
        <tr v-for="s in cut(sources, allSources)" :key="`${s.channel}/${s.source}`">
          <td class="max-w-64 truncate font-semibold" :title="s.source">{{ s.source }}</td>
          <td class="whitespace-nowrap"><span class="inline-flex items-center gap-1.5 text-xs font-bold"><span :class="dot" :style="{ backgroundColor: channelColor(s.channel) }" />{{ channelLabel(s.channel) }}</span></td>
          <td class="num font-bold">{{ count(s.visits) }}</td>
          <td class="num text-muted-foreground">{{ visitShare(s.visits) }}</td>
          <td class="num font-bold">{{ count(s.signups) }}</td>
          <td class="num">{{ signupRate(s.signups, s.visits) }}</td>
          <td class="num">{{ count(s.trials) }}</td>
          <td class="num">{{ count(s.newPaying) }}</td>
          <td class="num">{{ s.spendCents ? adminUsd(s.spendCents) : '–' }}</td>
          <td class="num">{{ spendPer(s.spendCents, s.signups) }}</td>
          <td v-if="money" class="num">{{ adminUsd(s.netCents) }}</td>
        </tr>
      </AdminTable>
      <button v-if="sources.length > SHOWN" type="button" :class="more" @click="allSources = !allSources">{{ allSources ? 'Show fewer' : `Show all ${sources.length}` }}</button>
    </section>

    <div class="mt-8 grid gap-6 xl:grid-cols-2">
      <section id="landing">
        <h2 class="mb-1 text-base font-extrabold tracking-tight">Landing pages</h2>
        <p class="mb-3 text-sm text-muted-foreground">The page a visit began on. "From outside" leaves out Direct visits, so it shows where search engines, ads, social apps and other websites send people. Pages that differ only by an id count as one.</p>
        <AdminTable :loading="status === 'pending'" :empty="!data?.landings.length" empty-text="No landing page recorded in this period yet.">
          <template #head><tr><th>Page</th><th class="num">From outside</th><th class="num">All visits</th><th class="num">Sign-ups</th><th class="num">New paying</th></tr></template>
          <tr v-for="l in cut(data?.landings, allLandings)" :key="l.path">
            <td class="max-w-72 truncate font-semibold" :title="l.path">{{ l.path }}</td>
            <td class="num font-bold">{{ count(l.external) }}</td>
            <td class="num text-muted-foreground">{{ count(l.visits) }}</td>
            <td class="num">{{ count(l.signups) }}</td>
            <td class="num">{{ count(l.newPaying) }}</td>
          </tr>
        </AdminTable>
        <button v-if="(data?.landings.length ?? 0) > SHOWN" type="button" :class="more" @click="allLandings = !allLandings">{{ allLandings ? 'Show fewer' : `Show all ${data!.landings.length}` }}</button>
      </section>

      <section id="campaigns">
        <h2 class="mb-1 text-base font-extrabold tracking-tight">Campaigns</h2>
        <p class="mb-3 text-sm text-muted-foreground">Links that carry a campaign name. Add <code class="rounded bg-muted px-1 text-xs">?utm_source=…&amp;utm_medium=…&amp;utm_campaign=…</code> to the links in ads, emails and posts, and each campaign shows up here by name.</p>
        <AdminTable :loading="status === 'pending'" :empty="!data?.campaigns.length" empty-text="No visit came through a link with a campaign name in this period.">
          <template #head><tr><th>Campaign</th><th>Source</th><th class="num">Visits</th><th class="num">Sign-ups</th><th class="num">New paying</th><th v-if="money" class="num">Revenue</th></tr></template>
          <tr v-for="c in cut(data?.campaigns, allCampaigns)" :key="`${c.campaign}/${c.channel}/${c.source}`">
            <td class="max-w-56 truncate font-semibold" :title="c.campaign">{{ c.campaign }}</td>
            <td class="max-w-48"><span class="flex items-center gap-1.5" :title="channelLabel(c.channel)"><span :class="dot" :style="{ backgroundColor: channelColor(c.channel) }" /><span class="truncate">{{ c.source }}</span></span></td>
            <td class="num font-bold">{{ count(c.visits) }}</td>
            <td class="num">{{ count(c.signups) }}</td>
            <td class="num">{{ count(c.newPaying) }}</td>
            <td v-if="money" class="num">{{ adminUsd(c.netCents) }}</td>
          </tr>
        </AdminTable>
        <button v-if="(data?.campaigns.length ?? 0) > SHOWN" type="button" :class="more" @click="allCampaigns = !allCampaigns">{{ allCampaigns ? 'Show fewer' : `Show all ${data!.campaigns.length}` }}</button>
      </section>
    </div>

    <section id="countries" class="mt-8 scroll-mt-24">
      <h2 class="mb-1 text-base font-extrabold tracking-tight">By country</h2>
      <p class="mb-3 max-w-3xl text-sm text-muted-foreground">Every country in this period, whatever is picked above. Tick one to see the whole page for that country, or up to {{ MARKETING_MAX_COUNTRIES }} to compare them side by side.</p>
      <AdminTable :loading="status === 'pending'" :empty="!data?.byCountry.length" empty-text="No visits in this period.">
        <template #head>
          <tr><th><span class="sr-only">Pick</span></th><th>Country</th><th class="num">Visits</th><th class="num">Share</th><th class="num">Sign-ups</th><th class="num">Sign-up rate</th><th class="num">Trials</th><th class="num">New paying</th><th>Top source</th><th class="num">Ad spend</th><th class="num">Cost per sign-up</th><th v-if="money" class="num">Revenue</th></tr>
        </template>
        <tr v-for="c in cut(data?.byCountry, allCountries)" :key="c.code" :class="c.code === 'unknown' ? 'text-muted-foreground' : ''">
          <td class="w-8"><input type="checkbox" class="h-4 w-4 accent-[hsl(var(--primary))]" :checked="picked.includes(c.code)" :disabled="!picked.includes(c.code) && picked.length >= MARKETING_MAX_COUNTRIES" :aria-label="`Show ${c.name}`" @change="toggleCountry(c.code)" /></td>
          <td class="whitespace-nowrap font-semibold">{{ c.name }}</td>
          <td class="num font-bold">{{ count(c.visits) }}</td>
          <td class="num text-muted-foreground">{{ pctText(ratio(c.visits, data!.byCountry.reduce((n, x) => n + x.visits, 0)), 0) }}</td>
          <td class="num font-bold">{{ count(c.signups) }}</td>
          <td class="num">{{ signupRate(c.signups, c.visits) }}</td>
          <td class="num">{{ count(c.trials) }}</td>
          <td class="num">{{ count(c.newPaying) }}</td>
          <td class="max-w-40 truncate" :title="c.topSource ?? ''">{{ c.topSource ?? '–' }}</td>
          <td class="num">{{ c.spendCents ? adminUsd(c.spendCents) : '–' }}</td>
          <td class="num">{{ spendPer(c.spendCents, c.signups) }}</td>
          <td v-if="money" class="num">{{ adminUsd(c.netCents) }}</td>
        </tr>
      </AdminTable>
      <button v-if="(data?.byCountry.length ?? 0) > SHOWN" type="button" :class="more" @click="allCountries = !allCountries">{{ allCountries ? 'Show fewer' : `Show all ${data!.byCountry.length}` }}</button>
    </section>

    <AdminMarketingSpend class="mt-10" @changed="refresh()" />

    <section id="cohorts" class="mt-10 scroll-mt-24">
      <div class="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="text-base font-extrabold tracking-tight">Do the customers we win stay?</h2>
          <p class="mt-1 max-w-3xl text-sm text-muted-foreground">
            The last 12 months, whatever period is picked above, for {{ where }}.
            {{ basis === 'paid' ? 'Each row is everyone who made their first plan payment in that month.' : 'Each row is everyone who signed up in that month, so it shows how many became paying customers, and when.' }}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <select v-if="(cohorts?.channels.length ?? 0) > 1" v-model="cohortChannel" :class="select" aria-label="Channel">
            <option value="">All channels</option>
            <option v-for="g in cohorts?.channels" :key="g.channel" :value="g.channel">{{ channelLabel(g.channel) }}</option>
          </select>
          <div class="inline-flex h-10 items-center rounded-full border border-border bg-white p-1" role="group" aria-label="Who is followed">
            <button v-for="b in BASES" :key="b.id" type="button" class="h-8 rounded-full px-3 text-xs font-bold transition" :class="basis === b.id ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'" :aria-pressed="basis === b.id" @click="basis = b.id">{{ b.label }}</button>
          </div>
        </div>
      </div>
      <p v-if="cohortError" role="alert" class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{{ apiErrorMessage(cohortError) }}</p>
      <DashCard v-else :class="cohortStatus === 'pending' && cohorts ? 'opacity-60' : ''">
        <AdminCohortGrid v-if="cohorts" :months="cohorts.months" :rows="cohortRows" :basis="cohorts.basis" />
        <p v-else class="py-10 text-center text-sm text-muted-foreground">Loading…</p>
      </DashCard>
    </section>

    <DashCard class="mt-10" title="How these numbers are counted" collapsible :open="false">
      <ul class="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
        <li><b class="text-foreground">A visit</b> is a person opening a page when they were not here in the last 30 minutes. Robots, the staff admin area and pages loaded ahead of time are not counted. Only counts are kept, nothing about the visitor.</li>
        <li><b class="text-foreground">The source</b> of a visit is read from the link's campaign tags (utm_source, utm_medium) or an ad click id (gclid and the like) first, and otherwise from the website the click was on. Coming back from a login or payment page (Google, LINE, Stripe…) is not a click from that website.</li>
        <li><b class="text-foreground">Direct</b> means there was nothing to read: the address was typed, a bookmark was used, or the click was in an app that does not say where it came from.</li>
        <li><b class="text-foreground">Sign-ups, trials and customers</b> count for the source of that person's very first visit, however many times they came back before signing up. The totals are the same as on the Overview.</li>
        <li><b class="text-foreground">The free check steps</b> count how often each step of the free check and its sign-up box was reached: once per browser for each website checked. Someone who comes back already logged in starts at the plan step, so that step can be higher than the one before it. Only counts are kept, nothing about the visitor.</li>
        <li><b class="text-foreground">Free check ranking spend</b> is what DataForSEO and the AI keyword pick cost to show Google positions on /scan. Attributed sign-ups are new accounts whose first visit landed on /scan or /free-check — not someone who signed up from Login or Pricing without a free check. Rank calls are cached, so opens and billed calls differ.</li>
        <li><b class="text-foreground">The country</b> of a visit is where the visitor was. For an account it is where it signed up from, and otherwise the country the customer chose.</li>
        <li><b class="text-foreground">Ad spend</b> is typed in per month. A period that covers part of a month counts that part of the month's amount.</li>
        <li v-if="money"><b class="text-foreground">Return on ad spend</b> is the revenue in this period from customers who first came through a channel, for every dollar spent on that channel in this period. A customer won by an ad last year still counts for that channel when they renew.</li>
      </ul>
    </DashCard>
  </div>
</template>
