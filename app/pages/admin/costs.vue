<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Costs — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const { can } = useStaff()
const { say } = useAdminNotice()
const r = useAdminRange()

// ---------- The period ----------
const { data, status, error, refresh } = useLazyFetch<AdminCostReport>('/api/admin/costs', { query: r.query })
const loading = computed(() => status.value === 'pending' && !data.value)
const t = computed(() => data.value?.totals)
const prev = computed(() => data.value?.previousTotals)
const vs = computed(() => (data.value && prev.value ? `vs ${fmtRange(data.value.previous)}` : ''))
const change = (pick: (x: AdminCostTotals) => number) => (t.value && prev.value ? pctChange(pick(t.value), pick(prev.value)) : undefined)

/** What the customers' use cost: everything except our own guides and website categories. */
const customerCost = computed(() => (t.value ? t.value.costUsd - t.value.internalCostUsd : 0))
const revenueShare = computed(() => {
  const net = data.value?.netRevenueCents
  return net && net > 0 && t.value ? t.value.costUsd * 100 / net * 100 : null
})
const failedShare = computed(() => (t.value ? ratio(t.value.failedCostUsd, t.value.costUsd) : null))

const chart = computed(() => {
  const s = data.value?.series ?? []
  const bucket = data.value?.bucket ?? 'day'
  return {
    labels: s.map(p => bucketLabel(p.bucket, bucket)),
    titles: s.map(p => bucketLabel(p.bucket, bucket, true)),
    series: USAGE_SECTION_IDS.map(id => ({ name: USAGE_SECTIONS[id].label, color: USAGE_SECTIONS[id].color, values: s.map(p => p[id]) }))
  }
})
const sectionRows = computed(() => USAGE_SECTION_IDS.map((id) => {
  const found = data.value?.sections.find(s => s.section === id)
  return { key: id, label: USAGE_SECTIONS[id].label, value: found?.costUsd ?? 0, color: USAGE_SECTIONS[id].color, detail: USAGE_SECTIONS[id].about }
}))

const perJob = (f: AdminCostFeature) => (f.units ? f.avgUnitUsd : null)
const planned = (id: string) => (isUsageFeature(id) ? USAGE_FEATURES[id].planned : null)
const unitWord = (id: string) => (isUsageFeature(id) ? USAGE_FEATURES[id].unit : 'job')
const engineName = (id: string) => SCAN_ENGINES.find(e => e.id === id)?.name ?? id
const share = (part: number) => pctText(ratio(part, t.value?.costUsd ?? 0), 0)
/** Free homepage check Google positions: the feature is the whole cost, the step `quick_rank` its DataForSEO lookups. */
const quickRankFeature = computed(() => data.value?.features.find(f => f.feature === 'quick_rank') ?? null)
const quickRankStep = computed(() => data.value?.steps.find(s => s.step === 'quick_rank') ?? null)

// ---------- The cost check (COST_SHARE of what the customer pays), month by month ----------
/** The rule as a whole number of percent: 50. */
const rulePct = Math.round(COST_SHARE * 100)
const thisMonth = budgetMonth().slice(0, 7)
const month = ref(thisMonth)
const shiftMonth = (by: number) => {
  const [y, m] = month.value.split('-').map(Number) as [number, number]
  month.value = new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7)
}
const monthName = computed(() => new Date(`${month.value}-01T00:00:00Z`).toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }))
const monthQuery = computed(() => ({ month: month.value }))
const { data: check, status: checkStatus, error: checkError, refresh: refreshCheck } = useLazyFetch<AdminCostMonth>('/api/admin/costs/month', { query: monthQuery })
const s = computed(() => check.value?.summary)
const budgetUsed = computed(() => (s.value ? ratio(s.value.planCostUsd, s.value.budgetUsd) : null))
// A full scan is as big as the plan allows (see AI_SCAN_LIMITS), so it has one cost per plan.
const UNIT_NAMES = {
  scanLite: 'Quick refresh', article: 'Article text', picture: 'One article picture',
  topics: 'A set of topic ideas', profile: 'A website reading', reviewReply: 'A review reply draft',
  social: 'A set of social posts', xPost: 'A post sent to X'
} as const
const unitRows = computed(() => {
  const u = check.value?.unitCosts
  if (!u) return []
  return [
    ...(Object.keys(PLANS) as PlanId[]).map(plan => ({ key: `scanFull:${plan}`, name: `Full scan on ${PLANS[plan].name} (${aiCheckText(AI_SCAN_LIMITS[plan])})`, ...u.scanFull[plan] })),
    ...(Object.keys(UNIT_NAMES) as (keyof typeof UNIT_NAMES)[]).map(k => ({ key: k, name: UNIT_NAMES[k], ...u[k] }))
  ]
})
const allowance = (plan: PlanId) => `${SCAN_QUOTAS[plan].full} full scan${SCAN_QUOTAS[plan].full === 1 ? '' : 's'}, ${SCAN_QUOTAS[plan].lite} quick refreshes, ${PLANS[plan].articlesPerMonth} articles with ${ARTICLE_IMAGE_LIMIT} pictures each`
// The buttons that ask the AI, and how often each can be pressed in a month (see ACTION_LIMITS).
const buttonAllowance = (plan: PlanId) => (Object.keys(ACTION_LIMITS) as ButtonActionId[]).map(a => `${ACTION_LIMITS[a].plans[plan]} × ${ACTION_LIMITS[a].label}`).join(', ')

// ---------- The same check for the plans sold in modules ----------
/** What one module allows in a month at a size: the part of the plan's allowance that belongs to it (ACTION_MODULE). */
function moduleAllowance(module: ModuleId, size: PlanId) {
  const buttons = (Object.keys(ACTION_LIMITS) as ButtonActionId[]).filter(a => ACTION_MODULE[a] === module).map(a => `${ACTION_LIMITS[a].plans[size]} × ${ACTION_LIMITS[a].label}`)
  if (module === 'scan') return `${SCAN_QUOTAS[size].full} full scan${SCAN_QUOTAS[size].full === 1 ? '' : 's'}, ${SCAN_QUOTAS[size].lite} quick refreshes`
  if (module === 'content') {
    const sites = PLANS[size].siteLimit
    return [`${PLANS[size].articlesPerMonth} articles with ${ARTICLE_IMAGE_LIMIT} pictures each`, ...buttons, `the content reading of ${sites} ${sites === 1 ? 'website' : 'websites'}`].join(', ')
  }
  return buttons.join(', ')
}
/** What the content readings of one website cost in a month, at the usual cost of a website reading. */
const readingMonthUsd = computed(() => {
  const u = check.value?.unitCosts
  return u ? contentReadingMonthUsd({ ...PLANNED_UNIT_COSTS, profile: u.profile.typical }) : null
})
const sold = computed(() => check.value?.moduleAccounts)

// ---------- Customers against their budget ----------
type State = 'over' | 'watch' | 'ok' | 'unpaid'
const STATES: { id: State; label: string }[] = [
  { id: 'over', label: 'Over budget' }, { id: 'watch', label: 'Watch (80% or more)' }, { id: 'ok', label: 'Within budget' }, { id: 'unpaid', label: 'Not paying' }
]
const linked = String(route.query.state ?? '')
const state = ref<State | ''>(STATES.some(x => x.id === linked) ? linked as State : '')
const typed = ref('')
const search = ref('')
const page = ref(1)
let timer: ReturnType<typeof setTimeout> | undefined
watch(typed, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => { search.value = v.trim() }, 300)
})
onBeforeUnmount(() => clearTimeout(timer))
watch([search, state, month], () => { page.value = 1 })
const accountsQuery = computed(() => ({ month: month.value, q: search.value || undefined, state: state.value || undefined, page: page.value, pageSize: 25 }))
const { data: accounts, status: accountsStatus, error: accountsError, refresh: refreshAccounts } = useLazyFetch<AdminPage<AdminBudgetRow>>('/api/admin/costs/accounts', { query: accountsQuery })
const barWidth = (row: AdminBudgetRow) => `${Math.min(100, Math.round((row.share ?? 0) * 100))}%`
const barColor = (row: AdminBudgetRow) => (row.state === 'over' ? '#e11d48' : row.state === 'watch' ? '#f59e0b' : '#10b981')

// ---------- Bills and alerts ----------
const PROVIDERS: Record<string, string> = { openrouter: 'OpenRouter (AI models)', dataforseo: 'DataForSEO (keywords, backlinks)', x: 'X (posts sent for customers)' }
const providerName = (id: string) => PROVIDERS[id] ?? id
const ALERT_TONES: Record<AdminCostAlert['kind'], AdminTone> = {
  over_budget: { label: 'Over budget', tone: adminTones.bad },
  watch: { label: 'Watch', tone: adminTones.warn },
  spike: { label: 'Jump in spending', tone: adminTones.warn },
  bill_gap: { label: 'Bill does not match', tone: adminTones.bad }
}
const lowBalance = computed(() => (data.value?.balances ?? []).filter(b => b.balanceUsd !== null && b.balanceUsd < 5))

// ---------- OpenRouter's own figures, day by day ----------
const or = computed(() => data.value?.openrouter)
const DAY_STATES: Record<ActivityDayState, AdminTone & { about: string }> = {
  match: { label: 'Matches', tone: adminTones.good, about: 'A full day on both sides, and the two numbers agree.' },
  gap: { label: 'Does not match', tone: adminTones.bad, about: 'A full day on both sides, and the two numbers differ by more than 5 cents and 5%.' },
  open: { label: 'Day not over', tone: adminTones.off, about: 'OpenRouter reports a day once it has ended.' },
  waiting: { label: 'Not read yet', tone: adminTones.off, about: 'The day is over, but OpenRouter’s figure for it has not been read yet. "Check now" reads it.' },
  partial: { label: 'Records began this day', tone: adminTones.info, about: 'Our call-by-call records started during this day, so only part of it is on our side.' },
  before: { label: 'Before our records', tone: adminTones.off, about: 'Our call-by-call records did not exist yet.' }
}
const dayGap = (d: AdminOpenRouterDay) => (d.state === 'match' || d.state === 'gap' ? (d.billedUsd ?? 0) - d.recordedUsd : null)
const utcDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

const checking = ref(false)
async function checkNow() {
  checking.value = true
  try {
    const res = await $fetch<{ bills: number; newAlerts: number }>('/api/admin/costs/check', { method: 'POST' })
    say(`Checked. ${res.bills} provider ${res.bills === 1 ? 'bill' : 'bills'} read, ${res.newAlerts} new ${res.newAlerts === 1 ? 'alert' : 'alerts'}.`)
    refresh()
    refreshCheck()
    refreshAccounts()
  } catch (err) {
    say(apiErrorMessage(err))
  } finally {
    checking.value = false
  }
}

const exportDays = computed(() => `/api/admin/costs/export?${new URLSearchParams({ kind: 'days', from: r.query.value.from, to: r.query.value.to, tz: r.query.value.tz, bucket: r.query.value.bucket })}`)
const exportAccounts = computed(() => `/api/admin/costs/export?${new URLSearchParams({ kind: 'accounts', month: month.value })}`)

const select = 'h-10 rounded-full border border-border bg-white px-3 text-sm font-semibold outline-none focus:border-primary'
const button = 'inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-3.5 text-sm font-bold hover:border-primary/50 disabled:opacity-50'
const th = 'py-2 font-bold'
</script>

<template>
  <div>
    <AdminPageHeader title="Costs" :description="`Every paid AI and data call, as it happens: what each section, feature and customer costs us, checked against ${rulePct}% of what the customer pays. Customers are never blocked from here: going over budget only raises an alert.`">
      <AdminRangePicker grouping comparing />
      <a :href="exportDays" download :class="button"><AppIcon name="download" class="h-4 w-4 text-primary" />Export CSV</a>
    </AdminPageHeader>

    <p v-if="error" role="alert" class="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
      {{ apiErrorMessage(error) }}
      <button type="button" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-rose-700" @click="refresh()">Try again</button>
    </p>

    <div v-if="t?.untaggedCalls" class="mb-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
      <p class="flex items-center gap-2"><AppIcon name="alert" class="h-4 w-4 shrink-0" />{{ t.untaggedCalls }} paid {{ t.untaggedCalls === 1 ? 'call' : 'calls' }} ({{ adminCostFine(t.untaggedCostUsd) }}) in this period could not be tied to a customer or feature. This should be zero: please tell the developer.</p>
    </div>
    <div v-for="b in lowBalance" :key="b.provider" class="mb-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
      <p class="flex items-center gap-2"><AppIcon name="alert" class="h-4 w-4 shrink-0" />{{ providerName(b.provider) }} had {{ adminCost(b.balanceUsd ?? 0) }} of credit left when last read ({{ fmtDateTime(b.takenAt) }}). When it runs out, scans and articles stop working. Top it up on the provider's website.</p>
    </div>

    <section class="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Costs in this period">
      <AdminKpiCard label="Total cost" icon="bolt" tone="bg-amber-100 text-amber-800" good-when="down" :value="adminCostFine(t?.costUsd ?? 0)" :change="change(x => x.costUsd)" :hint="vs || `${(t?.calls ?? 0).toLocaleString('en')} paid calls`" :loading="loading" />
      <AdminKpiCard v-if="can('revenue.view')" label="Cost as share of net revenue" icon="chart" :tone="revenueShare !== null && revenueShare > rulePct ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'" :value="pctText(revenueShare)" :hint="data?.netRevenueCents ? `of ${adminUsdShort(data.netRevenueCents)} kept. The rule is ${rulePct}% or less.` : 'no revenue in this period'" :loading="loading" />
      <AdminKpiCard v-else label="Paid calls" icon="refresh" :value="(t?.calls ?? 0).toLocaleString('en')" :change="change(x => x.calls)" :hint="vs" :loading="loading" />
      <AdminKpiCard label="Spent on failed calls" icon="alert" tone="bg-rose-100 text-rose-800" good-when="down" :value="adminCostFine(t?.failedCostUsd)" :change="change(x => x.failedCostUsd)" :hint="t ? `${t.failedCalls.toLocaleString('en')} calls, ${pctText(failedShare)} of the total` : ''" :loading="loading" />
      <AdminKpiCard label="Not covered by a paid plan" icon="hourglass" tone="bg-sky-100 text-sky-800" good-when="down" :value="adminCostFine(t ? t.trialCostUsd + t.internalCostUsd : 0)" :hint="t ? `free trials ${adminCostFine(t.trialCostUsd)}, our own use ${adminCostFine(t.internalCostUsd)}` : ''" :loading="loading" />
    </section>

    <div class="mt-6 grid gap-6 lg:grid-cols-3">
      <DashCard class="lg:col-span-2" title="Cost over time" :subtitle="data ? `${fmtRange(data.range)}, ${ADMIN_BUCKET_LABELS[data.bucket].toLowerCase()}. Split by section.` : ''">
        <AdminBarChart v-bind="chart" :format="adminCost" label="Cost per period, split into SEO, GEO, Content and Internal" />
      </DashCard>
      <DashCard title="By section" subtitle="Where the money goes.">
        <AdminShareBars :rows="sectionRows" :format="adminCostFine" label="Cost by section" />
        <dl v-if="t" class="mt-4 space-y-1.5 border-t border-border pt-3 text-xs">
          <div class="flex justify-between gap-3"><dt class="font-semibold text-muted-foreground">Customers' use</dt><dd class="font-bold tabular-nums">{{ adminCostFine(customerCost) }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="font-semibold text-muted-foreground">Started by Autopilot</dt><dd class="font-bold tabular-nums">{{ adminCostFine(t.autopilotCostUsd) }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="font-semibold text-muted-foreground">Paid for with extra credits</dt><dd class="font-bold tabular-nums">{{ adminCostFine(t.creditCostUsd) }}</dd></div>
        </dl>
      </DashCard>
    </div>

    <p v-if="quickRankFeature" class="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-950">
      <span><b>Free check ranking</b> (DataForSEO and the AI keyword pick on /scan): {{ adminCostFine(quickRankFeature.costUsd) }}{{ quickRankStep?.calls ? ` · ${quickRankStep.calls.toLocaleString('en')} ${quickRankStep.calls === 1 ? 'lookup' : 'lookups'} · ${adminCostFine(quickRankFeature.costUsd / quickRankStep.calls)} per lookup` : '' }}. Sign-up conversion for this spend is on Marketing → Free check.</span>
      <NuxtLink to="/admin/marketing#free-check" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-violet-800 hover:underline">Open Marketing</NuxtLink>
    </p>

    <section class="mt-8">
      <h2 class="mb-1 text-base font-extrabold tracking-tight">By feature</h2>
      <p class="mb-3 text-sm text-muted-foreground">What customers do, and what one of each really costs. "Planned" is what we assumed when the plans were priced. For a full scan it is the biggest size (all 6 AI assistants, 20 questions); the cost on each plan is under "Do the plans hold?" below.</p>
      <AdminTable :loading="status === 'pending'" :empty="!data?.features.length" empty-text="No paid calls in this period.">
        <template #head><tr><th>Feature</th><th class="num">Cost</th><th class="num">Share</th><th class="num">Jobs</th><th class="num">Average per job</th><th class="num">Dearest job</th><th class="num">Planned</th><th class="num">Spent on failed calls</th></tr></template>
        <tr v-for="f in data?.features" :key="f.feature">
          <td class="font-semibold">{{ usageFeatureLabel(f.feature) }}</td>
          <td class="num font-bold">{{ adminCostFine(f.costUsd) }}</td>
          <td class="num text-muted-foreground">{{ share(f.costUsd) }}</td>
          <td class="num">{{ f.units ? f.units.toLocaleString('en') : '–' }}<span v-if="!f.units" class="sr-only">not counted per job</span></td>
          <td class="num">{{ perJob(f) === null ? `${adminCostFine(f.calls ? f.costUsd / f.calls : 0)} a call` : adminCostFine(perJob(f)) }}</td>
          <td class="num" :class="planned(f.feature) !== null && f.maxUnitUsd !== null && f.maxUnitUsd > planned(f.feature)! ? 'font-bold text-rose-700' : ''">{{ f.units ? adminCostFine(f.maxUnitUsd) : '–' }}</td>
          <td class="num text-muted-foreground">{{ planned(f.feature) === null ? '–' : `${adminCost(planned(f.feature)!)} a ${unitWord(f.feature)}` }}</td>
          <td class="num" :class="f.failedCostUsd ? 'text-rose-700' : 'text-muted-foreground'">{{ f.failedCostUsd ? adminCostFine(f.failedCostUsd) : '–' }}</td>
        </tr>
      </AdminTable>
    </section>

    <div class="mt-8 grid gap-6 lg:grid-cols-2">
      <section>
        <h2 class="mb-1 text-base font-extrabold tracking-tight">Step by step</h2>
        <p class="mb-3 text-sm text-muted-foreground">Each step inside a scan or an article.</p>
        <AdminTable :loading="status === 'pending'" :empty="!data?.steps.length" empty-text="No paid calls in this period.">
          <template #head><tr><th>Step</th><th>Section</th><th class="num">Cost</th><th class="num">Calls</th><th class="num">Per call</th></tr></template>
          <tr v-for="x in data?.steps" :key="`${x.section}/${x.step}`">
            <td class="font-semibold">{{ usageStepLabel(x.step) }}</td>
            <td><span class="inline-flex items-center gap-1.5 text-xs font-bold"><span class="h-2 w-2 rounded-full" :style="{ backgroundColor: USAGE_SECTIONS[x.section]?.color }" />{{ USAGE_SECTIONS[x.section]?.label ?? x.section }}</span></td>
            <td class="num font-bold">{{ adminCostFine(x.costUsd) }}</td>
            <td class="num">{{ x.calls.toLocaleString('en') }}</td>
            <td class="num text-muted-foreground">{{ adminCostFine(x.calls ? x.costUsd / x.calls : 0) }}</td>
          </tr>
        </AdminTable>
      </section>

      <section>
        <h2 class="mb-1 text-base font-extrabold tracking-tight">AI assistants asked in full scans (GEO)</h2>
        <p class="mb-3 text-sm text-muted-foreground">Asking each assistant and reading its answer.</p>
        <AdminTable :loading="status === 'pending'" :empty="!data?.engines.length" empty-text="No AI assistant was asked in this period.">
          <template #head><tr><th>AI assistant</th><th class="num">Cost</th><th class="num">Calls</th><th class="num">Failed</th><th class="num">Per scan</th></tr></template>
          <tr v-for="e in data?.engines" :key="e.engine">
            <td class="font-semibold">{{ engineName(e.engine) }}</td>
            <td class="num font-bold">{{ adminCostFine(e.costUsd) }}</td>
            <td class="num">{{ e.calls.toLocaleString('en') }}</td>
            <td class="num" :class="e.failedCalls ? 'text-rose-700' : 'text-muted-foreground'">{{ e.failedCalls || '–' }}</td>
            <td class="num text-muted-foreground">{{ e.scans ? adminCostFine(e.costUsd / e.scans) : '–' }}</td>
          </tr>
        </AdminTable>
      </section>
    </div>

    <section class="mt-8">
      <h2 class="mb-1 text-base font-extrabold tracking-tight">Models and data sources</h2>
      <p class="mb-3 text-sm text-muted-foreground">What we pay each AI model and each DataForSEO service.</p>
      <AdminTable :loading="status === 'pending'" :empty="!data?.models.length" empty-text="No paid calls in this period.">
        <template #head><tr><th>Provider</th><th>Model or service</th><th class="num">Cost</th><th class="num">Share</th><th class="num">Calls</th><th class="num">Per call</th><th class="num">Tokens in</th><th class="num">Tokens out</th></tr></template>
        <tr v-for="m in data?.models" :key="`${m.provider}/${m.model}`">
          <td class="whitespace-nowrap text-muted-foreground">{{ m.provider === 'openrouter' ? 'OpenRouter' : m.provider === 'dataforseo' ? 'DataForSEO' : m.provider === 'x' ? 'X' : m.provider }}</td>
          <td class="max-w-xs truncate font-semibold" :title="m.model">{{ m.model }}</td>
          <td class="num font-bold">{{ adminCostFine(m.costUsd) }}</td>
          <td class="num text-muted-foreground">{{ share(m.costUsd) }}</td>
          <td class="num">{{ m.calls.toLocaleString('en') }}</td>
          <td class="num text-muted-foreground">{{ adminCostFine(m.calls ? m.costUsd / m.calls : 0) }}</td>
          <td class="num text-muted-foreground">{{ m.tokensIn ? m.tokensIn.toLocaleString('en') : '–' }}</td>
          <td class="num text-muted-foreground">{{ m.tokensOut ? m.tokensOut.toLocaleString('en') : '–' }}</td>
        </tr>
      </AdminTable>
    </section>

    <!-- The cost check -->
    <section id="budget" class="mt-12 scroll-mt-24">
      <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="text-xl font-extrabold tracking-tight">The {{ rulePct }}% check: {{ monthName }}</h2>
          <p class="mt-1 max-w-2xl text-sm text-muted-foreground">Each paying customer may cost us up to {{ rulePct }}% of what their plan brings in per month. Counted per calendar month (UTC), whatever period is picked above.</p>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" :class="button" aria-label="Previous month" @click="shiftMonth(-1)"><AppIcon name="chevron" class="h-4 w-4 rotate-90" /></button>
          <span class="min-w-28 text-center text-sm font-bold">{{ monthName }}</span>
          <button type="button" :class="button" aria-label="Next month" :disabled="month >= thisMonth" @click="shiftMonth(1)"><AppIcon name="chevron" class="h-4 w-4 -rotate-90" /></button>
          <a :href="exportAccounts" download :class="button"><AppIcon name="download" class="h-4 w-4 text-primary" />Export customers</a>
        </div>
      </div>

      <p v-if="checkError" role="alert" class="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{{ apiErrorMessage(checkError) }}</p>

      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminKpiCard label="Over budget" icon="alert" :tone="s?.over ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'" :value="(s?.over ?? 0).toLocaleString('en')" :hint="s ? `of ${s.paying} paying ${s.paying === 1 ? 'customer' : 'customers'}` : ''" :loading="checkStatus === 'pending' && !check" />
        <AdminKpiCard label="Watch (80% or more)" icon="hourglass" :tone="s?.watch ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'" :value="(s?.watch ?? 0).toLocaleString('en')" hint="close to their budget" :loading="checkStatus === 'pending' && !check" />
        <AdminKpiCard label="Budget used by paying customers" icon="chart" :tone="budgetUsed !== null && budgetUsed > 100 ? 'bg-rose-100 text-rose-800' : 'bg-secondary text-primary'" :value="pctText(budgetUsed, 0)" :hint="s ? `${adminCost(s.planCostUsd)} of ${adminCost(s.budgetUsd)}` : ''" :loading="checkStatus === 'pending' && !check" />
        <AdminKpiCard label="Outside any budget" icon="user" tone="bg-sky-100 text-sky-800" :value="adminCostFine(s ? s.trialCostUsd + s.unpaidCostUsd + s.creditCostUsd : 0)" :hint="s ? `trials ${adminCostFine(s.trialCostUsd)}, not paying ${adminCostFine(s.unpaidCostUsd)}, extra credits ${adminCostFine(s.creditCostUsd)}` : ''" :loading="checkStatus === 'pending' && !check" />
      </div>

      <h3 class="mb-1 mt-8 text-base font-extrabold tracking-tight">Do the plans hold?</h3>
      <p class="mb-3 max-w-3xl text-sm text-muted-foreground">Each plan at each price: what its customers really cost this month, and what a customer would cost who used everything the plan allows (every scan, every article with all its pictures, and every press of every button that asks the AI), at the usual cost of each job and at the dearest one we have seen.</p>
      <AdminTable :loading="checkStatus === 'pending'" :empty="!check?.plans.length">
        <template #head>
          <tr><th>Plan</th><th class="num">Price a month</th><th class="num">Budget ({{ rulePct }}%)</th><th class="num">Paying</th><th class="num">Average real cost</th><th class="num">Dearest customer</th><th class="num">All used, usual cost</th><th class="num">All used, dearest cost</th><th>Result</th></tr>
        </template>
        <tr v-for="p in check?.plans" :key="`${p.plan}/${p.cycle}`">
          <td><span class="font-semibold">{{ planName(p.plan) }}</span> <span class="text-xs text-muted-foreground">{{ p.cycle }}</span><span class="block text-xs text-muted-foreground">{{ allowance(p.plan) }}</span><span class="block max-w-xs text-xs text-muted-foreground">{{ buttonAllowance(p.plan) }}</span></td>
          <td class="num">{{ adminCost(p.priceUsd) }}</td>
          <td class="num font-bold">{{ adminCost(p.budgetUsd) }}</td>
          <td class="num">{{ p.paying }}</td>
          <td class="num">{{ p.avgCostUsd === null ? '–' : adminCost(p.avgCostUsd) }}</td>
          <td class="num" :class="p.maxCostUsd !== null && p.maxCostUsd > p.budgetUsd ? 'font-bold text-rose-700' : ''">{{ p.maxCostUsd === null ? '–' : adminCost(p.maxCostUsd) }}</td>
          <td class="num" :class="p.typicalOk ? '' : 'font-bold text-rose-700'">{{ adminCost(p.typicalUsd) }} <span class="text-xs font-medium text-muted-foreground">{{ pctText(ratio(p.typicalUsd, p.priceUsd), 0) }}</span></td>
          <td class="num" :class="p.worstOk ? '' : 'font-bold text-rose-700'">{{ adminCost(p.worstUsd) }} <span class="text-xs font-medium text-muted-foreground">{{ pctText(ratio(p.worstUsd, p.priceUsd), 0) }}</span></td>
          <td>
            <AdminBadge v-if="p.over" :tone="adminTones.bad">{{ p.over }} over budget</AdminBadge>
            <AdminBadge v-else-if="!p.typicalOk" :tone="adminTones.bad">Does not hold</AdminBadge>
            <AdminBadge v-else-if="!p.worstOk" :tone="adminTones.warn">Holds, tight</AdminBadge>
            <AdminBadge v-else :tone="adminTones.good">Holds</AdminBadge>
          </td>
        </tr>
      </AdminTable>
      <p v-if="unitRows.length" class="mt-2 text-xs text-muted-foreground">
        Cost of one job over the last 90 days:
        <template v-for="(u, i) in unitRows" :key="u.key">
          <span class="font-semibold text-foreground">{{ u.name }}</span>
          {{ adminCostFine(u.typical) }}<template v-if="u.source === 'measured'"> usually, {{ adminCostFine(u.worst) }} at most ({{ u.jobs }} measured)</template><template v-else> (planning figure, none measured yet)</template>{{ i < unitRows.length - 1 ? ' · ' : '.' }}
        </template>
        Each article is counted with all {{ ARTICLE_IMAGE_LIMIT }} of its pictures, and "Plan my month" as {{ Object.values(PLAN_MONTH_TOPIC_SETS).join(', ') }} sets of topic ideas (Explore, Growth, Accelerate). The content jobs are measured only on the model they run on now.
      </p>

      <h3 class="mb-1 mt-8 text-base font-extrabold tracking-tight">Do the modules hold?</h3>
      <p class="mb-3 max-w-3xl text-sm text-muted-foreground">
        The same check for the plans sold in modules: each module on sale, at each size and price, against {{ rulePct }}% of its own price, with everything it allows used. A scan belongs to {{ MODULES.scan.name }}; articles, pictures, topic ideas and website readings to AI Content. Review reply drafts belong to no module and are left out.
        AI Content also carries the content reading<template v-if="readingMonthUsd !== null"> (about {{ adminCost(readingMonthUsd) }} a month for each website)</template>, counted for as many websites as the size allows: the dearest case, where {{ MODULES.scan.name }} works on none of them.
      </p>
      <AdminTable :loading="checkStatus === 'pending'" :empty="!check?.modules.length">
        <template #head>
          <tr><th>Module and size</th><th class="num">Price a month</th><th class="num">Budget ({{ rulePct }}%)</th><th class="num">All used, usual cost</th><th class="num">All used, dearest cost</th><th>Result</th></tr>
        </template>
        <tr v-for="m in check?.modules" :key="`${m.module}/${m.size}/${m.cycle}`">
          <td><span class="font-semibold">{{ modulePartName(m.module, m.size) }}</span> <span class="text-xs text-muted-foreground">{{ m.cycle }}</span><span class="block max-w-md text-xs text-muted-foreground">{{ moduleAllowance(m.module, m.size) }}</span></td>
          <td class="num">{{ adminCost(m.priceUsd) }}</td>
          <td class="num font-bold">{{ adminCost(m.budgetUsd) }}</td>
          <td class="num" :class="m.typicalOk ? '' : 'font-bold text-rose-700'">{{ adminCost(m.typicalUsd) }} <span class="text-xs font-medium text-muted-foreground">{{ pctText(ratio(m.typicalUsd, m.priceUsd), 0) }}</span></td>
          <td class="num" :class="m.worstOk ? '' : 'font-bold text-rose-700'">{{ adminCost(m.worstUsd) }} <span class="text-xs font-medium text-muted-foreground">{{ pctText(ratio(m.worstUsd, m.priceUsd), 0) }}</span></td>
          <td>
            <AdminBadge v-if="!m.typicalOk" :tone="adminTones.bad">Over</AdminBadge>
            <AdminBadge v-else-if="!m.worstOk" :tone="adminTones.warn">Holds, tight</AdminBadge>
            <AdminBadge v-else :tone="adminTones.good">Holds</AdminBadge>
          </td>
        </tr>
      </AdminTable>
      <p class="mt-2 text-xs text-muted-foreground">
        <template v-if="sold?.paying">
          {{ sold.paying }} paying {{ sold.paying === 1 ? 'account is' : 'accounts are' }} sold in modules this month. Their budget is {{ rulePct }}% of what each of them pays, {{ adminCost(sold.budgetUsd) }} together; the average real cost is {{ sold.avgCostUsd === null ? '–' : adminCost(sold.avgCostUsd) }}, the dearest account {{ sold.maxCostUsd === null ? '–' : adminCost(sold.maxCostUsd) }}, and {{ sold.over ? `${sold.over} ${sold.over === 1 ? 'is' : 'are'} over budget` : 'none is over budget' }}.
        </template>
        <template v-else>No paying account is sold in modules this month, so there is no real cost to set beside these rows yet.</template>
        The budget of an account sold in modules is {{ rulePct }}% of the price it pays for all its modules together, so a module that is over here can be carried by another the account holds. An account on a plan sold before the modules is only in the table above.
      </p>

      <h3 class="mb-3 mt-8 text-base font-extrabold tracking-tight">Customers, nearest to their budget first</h3>
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <label class="relative min-w-56 flex-1 sm:max-w-sm">
          <span class="sr-only">Search customers</span>
          <AppIcon name="search" class="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
          <input v-model="typed" type="search" maxlength="100" placeholder="Search by name or email" class="h-10 w-full rounded-full border border-border bg-white pl-10 pr-4 text-sm outline-none focus:border-primary" />
        </label>
        <select v-model="state" :class="select" aria-label="Budget state">
          <option value="">Everyone</option>
          <option v-for="x in STATES" :key="x.id" :value="x.id">{{ x.label }}</option>
        </select>
      </div>
      <AdminTable :loading="accountsStatus === 'pending'" :empty="!accounts?.rows.length" :error="accountsError ? apiErrorMessage(accountsError) : null" empty-text="No customer matches in this month.">
        <template #head><tr><th>Customer</th><th>Plan</th><th class="num">Budget</th><th class="num">Cost on the plan</th><th class="min-w-40">Share of budget</th><th class="num">Extra credits</th><th class="num">Trial</th><th>State</th></tr></template>
        <tr v-for="a in accounts?.rows" :key="a.id">
          <td class="max-w-60">
            <NuxtLink v-if="can('customers.view')" :to="`/admin/customers/${a.id}`" class="block truncate font-semibold hover:text-primary">{{ a.name || a.email }}</NuxtLink>
            <span v-else class="block truncate font-semibold">{{ a.name || a.email }}</span>
            <span v-if="a.name" class="block truncate text-xs text-muted-foreground">{{ a.email }}</span>
          </td>
          <!-- An account sold in modules shows what it holds: its budget is worked out from what it pays for them. -->
          <td :class="a.modules ? 'min-w-44' : 'whitespace-nowrap'">{{ a.modules ?? planName(a.plan) }} <span class="text-xs text-muted-foreground">{{ a.cycle }}</span></td>
          <td class="num">{{ a.budgetUsd ? adminCost(a.budgetUsd) : '–' }}</td>
          <td class="num font-bold">{{ adminCostFine(a.planCostUsd) }}</td>
          <td>
            <div v-if="a.share !== null" class="flex items-center gap-2">
              <div class="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div class="h-full rounded-full" :style="{ width: barWidth(a), backgroundColor: barColor(a) }" /></div>
              <span class="w-12 shrink-0 text-right text-xs font-bold tabular-nums">{{ pctText(a.share * 100, 0) }}</span>
            </div>
            <span v-else class="text-xs text-muted-foreground">no budget</span>
          </td>
          <td class="num text-muted-foreground">{{ a.creditCostUsd ? adminCostFine(a.creditCostUsd) : '–' }}</td>
          <td class="num text-muted-foreground">{{ a.trialCostUsd ? adminCostFine(a.trialCostUsd) : '–' }}</td>
          <td><AdminBadge :tone="budgetTones[a.state].tone">{{ budgetTones[a.state].label }}</AdminBadge></td>
        </tr>
      </AdminTable>
      <AdminPager v-if="accounts" v-model:page="page" :page-size="accounts.pageSize" :total="accounts.total" />
    </section>

    <!-- Our records against the providers' bills -->
    <section id="bills" class="mt-12 scroll-mt-24">
      <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="text-xl font-extrabold tracking-tight">Bill check</h2>
          <p class="mt-1 max-w-2xl text-sm text-muted-foreground">Once a day we ask each provider what it has charged us in total, and compare the difference since the last reading with what we recorded ourselves. A gap means spending that was not recorded. For OpenRouter we ask what this project's own keys have spent, so another project on the same account is never mixed in.</p>
        </div>
        <button type="button" :class="button" :disabled="checking" @click="checkNow"><span v-if="checking" class="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" /><AppIcon v-else name="refresh" class="h-4 w-4 text-primary" />{{ checking ? 'Checking…' : 'Check now' }}</button>
      </div>
      <div v-if="data?.balances.length" class="mb-4 grid gap-3 sm:grid-cols-2">
        <div v-for="b in data.balances" :key="b.provider" class="rounded-2xl border border-border bg-white p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ providerName(b.provider) }}</p>
          <p class="mt-1 text-2xl font-extrabold tabular-nums" :class="b.balanceUsd !== null && b.balanceUsd < 5 ? 'text-rose-700' : ''">{{ b.balanceUsd === null ? '–' : adminCost(b.balanceUsd) }} <span class="text-sm font-semibold text-muted-foreground">credit left</span></p>
          <p class="mt-0.5 text-xs text-muted-foreground">{{ adminCost(b.spentUsd) }} charged {{ b.otherUsd === null ? '' : 'to this project ' }}in total · read {{ fmtDateTime(b.takenAt) }}</p>
          <p v-if="b.otherUsd !== null" class="mt-2 text-xs text-muted-foreground">
            Only this project's keys are counted. {{ b.otherUsd >= 0.01 ? `Other projects on the same account have used ${adminCost(b.otherUsd)}: that is not in any number on this page.` : 'No other project has used this account so far.' }} The credit left is shared by every project on the account.
          </p>
          <ul v-if="b.keys.length" class="mt-2 space-y-0.5 border-t border-border pt-2 text-xs text-muted-foreground">
            <li v-for="k in b.keys" :key="k.name">
              <span class="font-semibold text-foreground">Key "{{ k.name }}"</span>{{ k.disabled ? ' (turned off)' : '' }}: {{ adminCost(k.spentUsd) }} in total, {{ adminCost(k.todayUsd) }} today · last used {{ fmtDateTime(k.lastUsedAt) }}
            </li>
          </ul>
        </div>
      </div>
      <AdminTable :loading="status === 'pending'" :empty="!data?.bills.length" empty-text="Nothing to compare yet. The first comparison appears after two readings, a day apart.">
        <template #head><tr><th>Provider</th><th>From</th><th>To</th><th class="num">Provider charged</th><th class="num">We recorded</th><th class="num">Gap</th><th>Result</th></tr></template>
        <tr v-for="b in data?.bills" :key="`${b.provider}/${b.to}`">
          <td class="font-semibold">{{ providerName(b.provider) }}</td>
          <td class="whitespace-nowrap text-muted-foreground">{{ fmtDateTime(b.from) }}</td>
          <td class="whitespace-nowrap text-muted-foreground">{{ fmtDateTime(b.to) }}</td>
          <td class="num">{{ adminCostFine(b.billedUsd) }}</td>
          <td class="num">{{ adminCostFine(b.recordedUsd) }}</td>
          <td class="num" :class="b.flagged ? 'font-bold text-rose-700' : 'text-muted-foreground'">{{ adminCostFine(b.gapUsd) }}</td>
          <td><AdminBadge :tone="b.flagged ? adminTones.bad : adminTones.good">{{ b.flagged ? 'Does not match' : 'Matches' }}</AdminBadge></td>
        </tr>
      </AdminTable>
    </section>

    <!-- OpenRouter's own figures for this project, per day and model -->
    <section id="openrouter" class="mt-12 scroll-mt-24">
      <h2 class="text-xl font-extrabold tracking-tight">OpenRouter's own figures, day by day</h2>
      <p class="mb-4 mt-1 max-w-3xl text-sm text-muted-foreground">
        What OpenRouter says this project spent on each day of the period picked above, next to what we recorded. Only this project's keys are in it. OpenRouter reports a day once it has ended, and its days run on UTC time (a day starts at 08:00 in Hong Kong).
        <template v-if="or?.readAt"> Last read {{ fmtDateTime(or.readAt) }}.</template>
      </p>
      <p v-if="or && !or.connected" class="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
        No OpenRouter management key is set on this server, so these figures are not being read. Add NUXT_OPENROUTER_MANAGEMENT_KEY and press "Check now".
      </p>
      <AdminTable :loading="status === 'pending'" :empty="!or?.days.length" empty-text="Nothing was spent on OpenRouter in this period.">
        <template #head><tr><th>Day (UTC)</th><th class="num">OpenRouter charged</th><th class="num">Its requests</th><th class="num">We recorded</th><th class="num">Our calls</th><th class="num">Gap</th><th>Result</th></tr></template>
        <tr v-for="d in or?.days" :key="d.day">
          <td class="whitespace-nowrap font-semibold">{{ utcDay(d.day) }}</td>
          <td class="num">{{ adminCostFine(d.billedUsd) }}</td>
          <td class="num text-muted-foreground">{{ d.billedUsd === null ? '–' : d.requests.toLocaleString('en') }}</td>
          <td class="num">{{ adminCostFine(d.recordedUsd) }}</td>
          <td class="num text-muted-foreground">{{ d.calls.toLocaleString('en') }}</td>
          <td class="num" :class="d.state === 'gap' ? 'font-bold text-rose-700' : 'text-muted-foreground'">{{ adminCostFine(dayGap(d)) }}</td>
          <td><span :title="DAY_STATES[d.state].about"><AdminBadge :tone="DAY_STATES[d.state].tone">{{ DAY_STATES[d.state].label }}</AdminBadge></span><span v-if="d.state !== 'match'" class="ml-2 text-xs text-muted-foreground">{{ DAY_STATES[d.state].about }}</span></td>
        </tr>
      </AdminTable>

      <h3 class="mb-1 mt-8 text-base font-extrabold tracking-tight">By AI model</h3>
      <p class="mb-3 max-w-3xl text-sm text-muted-foreground">The same comparison for each AI model, added up over the days above that can be compared: a full day on both sides{{ or?.comparedDays ? ` (${or.comparedDays} ${or.comparedDays === 1 ? 'day' : 'days'} in this period)` : '' }}. A gap on one model shows where spending is not being recorded.</p>
      <AdminTable :loading="status === 'pending'" :empty="!or?.models.length" empty-text="No day in this period can be compared yet. The first is the first full day after our records began, once it has ended.">
        <template #head><tr><th>AI model</th><th class="num">OpenRouter charged</th><th class="num">Its requests</th><th class="num">We recorded</th><th class="num">Our calls</th><th class="num">Gap</th><th class="num">Tokens in</th><th class="num">Tokens out</th><th class="num">Of which thinking</th><th>Result</th></tr></template>
        <tr v-for="m in or?.models" :key="m.model">
          <td class="max-w-xs truncate font-semibold" :title="m.model">{{ m.model }}</td>
          <td class="num">{{ adminCostFine(m.billedUsd) }}</td>
          <td class="num text-muted-foreground">{{ m.requests.toLocaleString('en') }}</td>
          <td class="num">{{ adminCostFine(m.recordedUsd) }}</td>
          <td class="num text-muted-foreground">{{ m.calls.toLocaleString('en') }}</td>
          <td class="num" :class="m.flagged ? 'font-bold text-rose-700' : 'text-muted-foreground'">{{ adminCostFine(m.gapUsd) }}</td>
          <td class="num text-muted-foreground">{{ m.tokensIn ? m.tokensIn.toLocaleString('en') : '–' }}</td>
          <td class="num text-muted-foreground">{{ m.tokensOut ? m.tokensOut.toLocaleString('en') : '–' }}</td>
          <td class="num text-muted-foreground">{{ m.tokensThinking ? m.tokensThinking.toLocaleString('en') : '–' }}</td>
          <td><AdminBadge :tone="m.flagged ? adminTones.bad : adminTones.good">{{ m.flagged ? 'Does not match' : 'Matches' }}</AdminBadge></td>
        </tr>
      </AdminTable>
    </section>

    <section class="mt-12">
      <h2 class="mb-1 text-xl font-extrabold tracking-tight">Alerts</h2>
      <p class="mb-3 text-sm text-muted-foreground">Raised by the daily check and emailed to the super admins, once each. Newest first.</p>
      <ul v-if="data?.alerts.length" class="divide-y divide-border rounded-2xl border border-border bg-white text-sm">
        <li v-for="a in data.alerts" :key="a.id" class="flex flex-wrap items-center gap-3 px-4 py-3">
          <AdminBadge :tone="ALERT_TONES[a.kind].tone">{{ ALERT_TONES[a.kind].label }}</AdminBadge>
          <p class="min-w-0 flex-1">{{ costAlertText(a) }}</p>
          <NuxtLink v-if="a.accountId && can('customers.view')" :to="`/admin/customers/${a.accountId}`" class="shrink-0 text-xs font-bold text-primary hover:underline">Open customer</NuxtLink>
          <span class="shrink-0 text-xs text-muted-foreground">{{ fmtDateTime(a.createdAt) }}</span>
        </li>
      </ul>
      <p v-else class="rounded-2xl border border-border bg-white px-4 py-10 text-center text-sm text-muted-foreground">No alerts so far.</p>
    </section>
  </div>
</template>
