<script setup lang="ts">
// "Last scanned" + "Run full scan now", shown on the pages that depend on a scan (Google Search, AI Visibility,
// Traffic & Rivals, Local). It nudges people to rescan so they always see fresh numbers, and when the plan's
// scans for the month are used up it offers a one-off pack of extra scans instead of a dead end.
const { selected } = useCurrentSite()
const { can } = useCan()
const { data: scans, refresh: refreshScans } = useScanList()
const { data: usage, refresh: refreshUsage } = useFetch<ScanUsage>('/api/scans/usage')

const forSite = computed(() => scans.value.filter(s => s.domain === selected.value))
const running = computed(() => forSite.value.find(s => s.status === 'queued' || s.status === 'running') ?? null)
const last = computed(() => forSite.value.find(s => s.status === 'done') ?? null)

/** "Last full scan: 3 Dec 2026, 4:05 PM", named after the kind of scan it was. */
const lastText = (l: ScanLevel, time: string) => l === 'full'
  ? tx('Last full scan: {time}', { time })
  : l === 'trial'
    ? tx('Last free-trial analysis: {time}', { time })
    : tx('Last quick refresh: {time}', { time })
const when = (iso: string) => new Date(iso).toLocaleString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const resetText = computed(() => usage.value?.resetsAt ? new Date(usage.value.resetsAt).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short' }) : '')
const ageDays = computed(() => last.value ? Math.floor((Date.now() - new Date(last.value.createdAt).getTime()) / 86400_000) : null)

// ---------- What the full-scan button can do right now ----------
const planLeft = computed(() => planFullLeft(usage.value))
const extra = computed(() => usableScanCredits(usage.value))
const canBuy = computed(() => !!usage.value?.canBuyCredits && can('billing.credits'))
/** plan: runs on the plan. credit: runs on an extra credit. buy: nothing left, a pack can be bought. wait: nothing left, nothing to buy. */
const state = computed<'plan' | 'credit' | 'buy' | 'wait'>(() => planLeft.value > 0 ? 'plan' : extra.value > 0 ? 'credit' : canBuy.value ? 'buy' : 'wait')
const liteLeft = computed(() => usage.value?.lite ? usage.value.lite.limit - usage.value.lite.used : 0)
const prescan = computed(() => !!usage.value?.prescan)
// Trial with both scans used: the next step is to subscribe and reveal the report.
const sub = useSubscribeNow()
const subscribeOnly = computed(() => prescan.value && planLeft.value <= 0 && liteLeft.value <= 0)
const subscribe = () => sub.subscribe(() => Promise.all([refreshUsage(), refreshScans()]))

const hint = computed(() => {
  const u = usage.value
  if (running.value) return tx('A scan is running. You can leave this page and come back.')
  if (!u?.allowed) return tx('Choose a plan to run scans and keep your results up to date.')
  if (u.prescan) {
    if (planLeft.value > 0 || liteLeft.value > 0) return tx('Your trial includes 1 full scan and 1 quick refresh. About 50% of each report is readable until you subscribe.')
    const used = tx('Your trial scans are used. Subscribe to reveal the full report.')
    return sub.allowed.value ? used : `${used} ${tx('Ask the account owner to subscribe.')}`
  }
  const stale = ageDays.value !== null && ageDays.value >= 7 ? `${tx('These results are {days} days old.', { days: ageDays.value })} ` : ''
  // Test accounts have no limits (see unlimited.ts), so counting scans left would only show a silly number.
  if (u.main!.limit >= 9999) return tx('Unlimited full scans on this account.')
  const limit = u.main!.limit
  if (state.value === 'plan') {
    // One whole sentence for each mix of "1 scan / more scans" and "no / 1 / more extra credits".
    const v = { left: planLeft.value, limit, extra: extra.value }
    if (!v.extra) return stale + (limit === 1 ? tx('{left} of {limit} full scan left this month.', v) : tx('{left} of {limit} full scans left this month.', v))
    if (v.extra === 1) return stale + (limit === 1 ? tx('{left} of {limit} full scan left this month · {extra} extra credit.', v) : tx('{left} of {limit} full scans left this month · {extra} extra credit.', v))
    return stale + (limit === 1 ? tx('{left} of {limit} full scan left this month · {extra} extra credits.', v) : tx('{left} of {limit} full scans left this month · {extra} extra credits.', v))
  }
  if (state.value === 'credit') {
    return stale + (extra.value === 1
      ? tx('Your plan\'s full scans are used up. This one uses 1 of your {extra} extra credit.', { extra: extra.value })
      : tx('Your plan\'s full scans are used up. This one uses 1 of your {extra} extra credits.', { extra: extra.value }))
  }
  const used = limit === 1 ? tx('All {limit} full scan used this month.', { limit }) : tx('All {limit} full scans used this month.', { limit })
  const free = resetText.value ? ` ${tx('The next one frees up on {date}.', { date: resetText.value })}` : ''
  if (state.value === 'buy') return `${used}${free} ${tx('Or buy an extra scan to run one now.')}`
  return `${used}${free}${u.canBuyCredits ? ` ${tx('Ask the account owner to buy an extra scan.')}` : ''}`
})

// ---------- Starting a scan ----------
const busy = ref<'' | 'main' | 'lite'>('')
const error = ref('')
const reusedId = ref('')
const surveyOpen = ref(false)
const countryOpen = ref(false)
const creditOpen = ref(false)

const surveyNote = computed(() => state.value === 'credit'
  ? extra.value === 1
    ? tx('This scan uses 1 of your {extra} extra scan credit, because your plan\'s full scans for this month are used up.', { extra: extra.value })
    : tx('This scan uses 1 of your {extra} extra scan credits, because your plan\'s full scans for this month are used up.', { extra: extra.value })
  : '')

function openFull() {
  error.value = ''
  reusedId.value = ''
  surveyOpen.value = true
}

async function submit(mode: 'main' | 'lite', survey?: ScanSurvey | { country: string }) {
  busy.value = mode
  error.value = ''
  reusedId.value = ''
  try {
    const res = await $fetch<{ id: string; reused: boolean }>('/api/scans', { method: 'POST', body: { domain: selected.value, mode, ...survey } })
    surveyOpen.value = false
    countryOpen.value = false
    // A scan that is already running, or finished in the last 24 hours, is opened instead of started again.
    // It costs nothing: no plan allowance and no credit is used.
    if (res.reused) reusedId.value = res.id
    else await navigateTo(`/app/report/${res.id}`)
  } catch (err) {
    // A website that has never been asked which country it serves: ask, then start again with the answer.
    if (mode === 'lite' && isCountryNeeded(err)) countryOpen.value = true
    else error.value = apiErrorMessage(err)
  } finally {
    busy.value = ''
    await Promise.all([refreshUsage(), refreshScans()])
  }
}
</script>

<template>
  <div v-if="selected">
    <DashScanSurvey :open="surveyOpen" :domain="selected" :busy="busy === 'main'" :error="error" :note="surveyNote" @close="surveyOpen = false" @start="s => submit('main', s)" />
    <DashCountryDialog :open="countryOpen" :domain="selected" :busy="busy === 'lite'" :error="error" @close="countryOpen = false" @start="country => submit('lite', { country })" />
    <DashCreditDialog :open="creditOpen" kind="scan_full" @close="creditOpen = false" @bought="refreshUsage()" />

    <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-white px-4 py-3 shadow-soft">
      <div class="flex min-w-0 items-center gap-3">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><AppIcon name="refresh" class="h-4 w-4" :class="running && 'animate-spin'" /></span>
        <div class="min-w-0">
          <p class="text-sm font-bold">
            <template v-if="running">{{ tx('Scanning {domain}…', { domain: selected }) }}</template>
            <template v-else-if="last">{{ lastText(last.level, when(last.createdAt)) }}</template>
            <template v-else>{{ tx('Not scanned yet') }}</template>
          </p>
          <p class="text-xs text-muted-foreground">{{ hint }}</p>
        </div>
      </div>

      <div v-if="usage && can('sites.scan')" class="flex flex-wrap items-center gap-2">
        <NuxtLink v-if="!usage.allowed" to="/app/billing" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ tx('Choose a plan') }}</NuxtLink>
        <template v-else>
          <NuxtLink v-if="running" :to="`/app/report/${running.id}`" class="inline-flex h-10 items-center rounded-full border border-border bg-white px-4 text-sm font-bold hover:bg-muted">{{ tx('See progress') }}</NuxtLink>
          <template v-else-if="subscribeOnly">
            <button
              v-if="sub.allowed.value" type="button" :disabled="sub.busy.value"
              class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="subscribe"
            >
              <span v-if="sub.busy.value" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="card" class="h-4 w-4" />{{ sub.busy.value ? tx('Subscribing…') : tx('Subscribe') }}
            </button>
          </template>
          <template v-else>
            <button
              type="button" :disabled="!!busy || liteLeft <= 0" :title="liteLeft <= 0 ? tx('All quick refreshes are used for now') : tx('Refresh the basics in about a minute (no AI questions)')"
              class="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-sm font-bold hover:bg-muted disabled:opacity-50" @click="submit('lite')"
            >
              <span v-if="busy === 'lite'" class="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" /><AppIcon v-else name="bolt" class="h-4 w-4" />{{ tx('Quick refresh') }}
            </button>
            <button
              v-if="state === 'buy'" type="button"
              class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110" @click="creditOpen = true"
            >
              <AppIcon name="card" class="h-4 w-4" />{{ tx('Buy extra scan') }}
            </button>
            <button
              v-else type="button" :disabled="!!busy || state === 'wait'"
              class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="openFull"
            >
              <span v-if="busy === 'main'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="refresh" class="h-4 w-4" />{{ tx('Run full scan now') }}
            </button>
          </template>
        </template>
      </div>
    </div>

    <p v-if="sub.error.value" role="alert" class="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{{ sub.error.value }}</p>
    <p v-if="error && !surveyOpen && !countryOpen" role="alert" class="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{{ error }}</p>
    <p v-if="reusedId" role="status" class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary px-3.5 py-2.5 text-sm font-semibold text-secondary-foreground">
      {{ tx('This website already has a scan from the last 24 hours, so we didn\'t start another one or use a credit.') }}
      <NuxtLink :to="`/app/report/${reusedId}`" class="font-bold text-primary hover:underline">{{ tx('Open it') }}</NuxtLink>
    </p>
  </div>
</template>
