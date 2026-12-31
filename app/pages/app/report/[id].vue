<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })

const route = useRoute()
const id = computed(() => String(route.params.id))
// The report and the scan allowance are asked for at the same time and waited for once (see `await Promise.all`).
const scanLoad = useFetch<ScanView>(() => `/api/scans/${id.value}`, { query: { detail: '1' } })
const { data: scan, error, refresh } = scanLoad

useSeoMeta({ title: () => scan.value?.domain ? `${scan.value.domain} — PostingExpress.ai` : tx('Report — PostingExpress.ai'), robots: 'noindex' })

// Waiting in line because too many full scans are running (see server/services/scan/queue.ts). The pop-up explains it
// once when the page opens; the card below keeps saying it until the scan starts.
const queuePosition = computed(() => scan.value?.queuePosition ?? null)
const queueDialogOpen = ref(false)
onMounted(() => { if (queuePosition.value != null) queueDialogOpen.value = true })

// Only "not found" or "not yours" (404 or 403, see getScan) means there is no report to show. Any other error is a
// loading hiccup: the page says so and offers to try again, and never claims the report does not exist.
const notFound = computed(() => {
  const e = error.value as { statusCode?: number; status?: number } | null
  const code = e?.statusCode ?? e?.status
  return code === 404 || code === 403
})

let timer: ReturnType<typeof setTimeout> | undefined
// The scan was queued or running the last time it was read. A refresh that fails empties `scan`, so without this
// the page would stop following a scan after one hiccup.
let wasRunning = false
const pollWhileRunning = () => {
  clearTimeout(timer)
  if (scan.value) wasRunning = scan.value.status === 'queued' || scan.value.status === 'running'
  else if (notFound.value) wasRunning = false
  if (!wasRunning) return
  // After a failed refresh it keeps trying, a little slower.
  const wait = !scan.value ? 5000 : queuePosition.value != null ? 10_000 : 2000
  timer = setTimeout(async () => { await refresh(); pollWhileRunning() }, wait)
}
onMounted(pollWhileRunning)
onBeforeUnmount(() => clearTimeout(timer))

// "Try again" on the card that says the report could not be loaded.
const retrying = ref(false)
async function retry() {
  retrying.value = true
  try { await refresh() } finally { retrying.value = false }
  pollWhileRunning()
}

// A report belongs to one website. Opened from a link (the monthly check-up's email, say) while another website is selected,
// the dashboard moves to the report's website, so the menu and the fix pack are about the same website as this page.
// In the browser only: the menu is already drawn by the time the server knows which website the report is for.
const { follow } = useCurrentSite()
onMounted(() => watch(() => scan.value?.domain, (domain) => { if (domain) follow(domain) }, { immediate: true }))
// Whether the report's website has a written article yet: until then the report ends with a card that leads to Content.
const { written } = useFirstArticle()

const r = computed(() => scan.value?.report ?? null)
const seo = computed(() => r.value?.analysis.seo ?? null)
const geo = computed(() => r.value?.analysis.geo ?? null)
const v = computed(() => r.value?.visibility ?? null)
// ---------- Parts the plan leaves out (see PLAN_EXTRAS). The server sends the report without them. ----------
const leftOut = (part: PlanExtra) => !!r.value?.notInPlan?.includes(part)
const fmtDate = (d: string) => new Date(d).toLocaleString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
// The words for a scan that is not finished.
const statusLabel: Record<string, string> = { queued: phrase('queued'), running: phrase('running'), failed: phrase('failed') }

// Ticks are kept for the newest finished scan of the selected website, so they are only offered on that report.
const { isDone, stillThere, setDone, saving, error: tickError } = useFixPack()
const { latest } = useSiteScan()
const isLatestForSite = computed(() => !!scan.value && latest.value?.id === scan.value.id)
const { can } = useCan()

const auth = useAuth()
// A report the account already has stays readable after it gives up SEO & GEO Scan. Starting a scan is that
// module's: without it the buttons that start one make way for the lock card. Writing articles is AI Content's.
const noScan = computed(() => auth.account.value?.modules.scan === null)
const noContent = computed(() => auth.account.value?.modules.content === null)
// On an account sold in separate plans SEO & GEO Scan works on as many websites, and for as many people, as its own
// size (see usePlanCover). 'site' or 'seat' when a new scan of this report's website would be refused for that.
const planCover = usePlanCover()
const scanShut = computed(() => planCover.shut('scan', scan.value?.domain))
const usageLoad = useFetch<ScanUsage>('/api/scans/usage')
const { data: usage, refresh: refreshUsage } = usageLoad
await Promise.all([scanLoad, usageLoad])

// The server decides this: until the account is on a paid plan it sends filler text for about 70% of every
// section, and we blur those items. `lb` marks item `i` of a list with `total` items.
const locked = computed(() => scan.value?.locked ?? false)
// A blurred report opens when SEO & GEO Scan is paid for (see reportLocked in shared/utils/entitlements.ts). An
// account that does not hold it (it kept AI Content alone) would pay "Subscribe now" for nothing: it is offered
// SEO & GEO Scan instead, in the words of the lock card.
const scanName = MODULES.scan.name
const lb = (i: number, total: number) => locked.value && i >= visibleCount(total) ? 'locked-blur' : ''
// Trial with both scans used: the quick refresh button is hidden and Subscribe is the next step.
const subscribeOnly = computed(() => !!usage.value?.prescan && !!usage.value.main && usage.value.main.used >= usage.value.main.limit && !!usage.value.lite && usage.value.lite.used >= usage.value.lite.limit)
// The shape of the buttons beside the title. On a phone the two buttons of a row share its width, and a long label
// goes onto a second line inside its button. From a tablet up each button is as wide as its label.
const actionClass = 'inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-center text-xs font-bold leading-tight sm:flex-none sm:whitespace-nowrap sm:px-4 sm:text-sm'
const levelLabel = computed(() => scan.value?.level === 'lite' ? tx('Quick refresh') : scan.value?.level === 'trial' && locked.value ? tx('Free-trial analysis') : tx('Full analysis'))
// The two notes on a blurred report. One opens the report, the other closes it.
const previewIntro = computed(() => tx('This is your **free-trial report**.'))
const previewEnd = computed(() => tx('You\'ve reached the end of your **free-trial report**.'))
/** Paid, looking at a quick refresh: the full report still needs a full scan. */
const canRunFull = computed(() => !locked.value && scan.value?.level !== 'full' && !!usage.value?.main && fullScansLeft(usage.value) > 0)
const resetText = computed(() => usage.value?.resetsAt ? new Date(usage.value.resetsAt).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short' }) : '')

// ---------- How big the AI check is (it follows the plan, see AI_SCAN_LIMITS) ----------
/**
 * The plan the account is on now: the size of the next full scan. For an account sold in separate plans that is
 * the size of its SEO & GEO Scan, not its largest size (on a plan sold before them the two are the same).
 */
const myPlan = computed<PlanId>(() => auth.account.value?.modules.scan ?? auth.account.value?.plan ?? 'starter')
const myAiLimits = computed(() => AI_SCAN_LIMITS[myPlan.value])
/**
 * The account's own plan has this part, so the report only lacks it because its scan ran on a smaller plan.
 * Never for an account without SEO & GEO Scan: the parts of a report are that plan's, and it cannot scan again.
 */
const inMyPlan = (part: PlanExtra) => !noScan.value && planIncludes(myPlan.value, part)
/**
 * What a size is called to this account, where the report names a plan: "Growth" on a plan sold before the
 * separate plans, and "SEO & GEO Scan Growth" for an account sold in them (the report is SEO & GEO Scan's).
 */
const sizeName = (size: PlanId) => auth.account.value?.billingModel === 'modules' ? modulePartName('scan', size) : PLANS[size].name
/** What a full scan adds to a quick refresh, and how long it takes: said to an account that has just subscribed. */
const fullScanInvite = computed(() => {
  const time = fullScanTime(myPlan.value, tx)
  return myAiLimits.value.engines === 1
    ? tx('Run your full scan to get the complete report, including how the AI assistant you pick talks about you ({time}).', { time })
    : tx('Run your full scan to get the complete report, including how the AI assistants you pick (up to {count}) talk about you ({time}).', { count: myAiLimits.value.engines, time })
})
const starting = ref(false)
const startError = ref('')

const surveyOpen = ref(false)
const countryOpen = ref(false)
// When the plan's full scans are used up, the server pays for a new one with an extra scan credit. The step that
// starts the scan says so first, in the same words as the scan bar on the other pages (see ScanBar.vue).
const surveyNote = computed(() => {
  const extra = usableScanCredits(usage.value)
  if (planFullLeft(usage.value) > 0 || extra <= 0) return ''
  return extra === 1
    ? tx('This scan uses 1 of your {extra} extra scan credit, because your plan\'s full scans for this month are used up.', { extra })
    : tx('This scan uses 1 of your {extra} extra scan credits, because your plan\'s full scans for this month are used up.', { extra })
})
/** A full scan first asks its two questions. A quick refresh starts at once, unless the website was never asked its country. */
function startScan(mode: 'main' | 'lite') {
  if (mode === 'main') {
    startError.value = ''
    surveyOpen.value = true
    return
  }
  return submitScan('lite')
}

async function submitScan(mode: 'main' | 'lite', survey?: ScanSurvey | { country: string }) {
  if (!scan.value) return
  starting.value = true
  startError.value = ''
  try {
    const res = await $fetch<{ id: string; reused: boolean }>('/api/scans', { method: 'POST', body: { domain: scan.value.domain, mode, ...survey } })
    surveyOpen.value = false
    countryOpen.value = false
    if (res.id === id.value) startError.value = tx('This website already has a recent analysis from the last 24 hours.')
    else await navigateTo(`/app/report/${res.id}`)
  } catch (err) {
    if (mode === 'lite' && isCountryNeeded(err)) {
      countryOpen.value = true
      return
    }
    startError.value = apiErrorMessage(err)
    await refreshUsage()
  } finally {
    starting.value = false
  }
}

// Paying turns the trial into a paid plan. The same report unlocks as soon as the server sees the paid plan
// (no new scan). The buttons only open the confirmation box: the payment is taken there (see useSubscribeNow).
const sub = useSubscribeNow()
const upgrade = () => sub.subscribe(() => Promise.all([refresh(), refreshUsage()]))

// ---------- The five parts of the report (REPORT_PARTS), and what they share (see useReportView) ----------
const detected = computed(() => r.value?.facts.platform ?? null)
// Whose steps are shown: the tool chosen for the website, or without a choice the one the scan found. The reader is
// told which (ReportPlatformLine, under the heading of Level 1) and is only asked when the scan could not tell.
const { platform, platformName } = useGuidePlatform(() => scan.value?.domain, detected)

// tx puts our own titles and explanations in the reader's language (see buildFixPack).
const fixes = computed(() => scan.value?.report ? buildFixPack(scan.value, tx) : [])
const atLevel = (level: FixLevel) => fixesAtLevel(fixes.value, platform.value, level)
const opensSteps = (fix: FixItem, list: FixItem[]) => !!fix.step && list.find(f => f.step === fix.step && !f.locked)?.key === fix.key
const blocked = computed(() => scan.value ? blockedFixes(scan.value, tx) : [])
const issuesAt = (level: Exclude<FixLevel, 'blocked'>) => (seo.value?.technicalIssues ?? []).map((t, i) => ({ t, i })).filter(x => (x.t.where ?? 'code') === level)

provideReportView({
  scan: computed(() => scan.value!),
  r: computed(() => r.value!),
  seo, geo, v, locked, lb, leftOut, inMyPlan, myPlan, noScan, sizeName,
  subscribing: sub.busy, subscribe: upgrade,
  detected, platform, platformName,
  fixes, atLevel, opensSteps, wide: true, blocked, issuesAt,
  isLatest: isLatestForSite,
  // `latest` is the newest report of the website chosen in the menu, which can be another website than this report's.
  latestId: computed(() => latest.value && latest.value.domain === scan.value?.domain ? latest.value.id : null),
  canTick: computed(() => isLatestForSite.value && can('fixes.mark')),
  isDone, stillThere, setDone, saving
})
</script>

<template>
  <div>
    <DashScanSurvey v-if="scan" :open="surveyOpen" :domain="scan.domain" :busy="starting" :error="startError" :note="surveyNote" @close="surveyOpen = false" @start="s => submitScan('main', s)" />
    <DashQueueDialog v-if="scan" :open="queueDialogOpen && queuePosition != null" :domain="scan.domain" :position="queuePosition ?? 1" @close="queueDialogOpen = false" />
    <DashCountryDialog v-if="scan" :open="countryOpen" :domain="scan.domain" :busy="starting" :error="startError" @close="countryOpen = false" @start="country => submitScan('lite', { country })" />
    <div v-if="error && notFound" class="mx-auto mt-10 max-w-lg rounded-3xl border border-border bg-white p-8 text-center shadow-soft">
      <h1 class="text-2xl font-extrabold">{{ tx('Report not found') }}</h1>
      <p class="mt-2 text-sm text-muted-foreground">{{ tx('This report doesn\'t exist or belongs to another account.') }}</p>
      <NuxtLink to="/app" class="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-bold text-white">{{ tx('Back to dashboard') }}</NuxtLink>
    </div>
    <!-- Any other error: the report may well be there, it just did not load. A scan that was running is followed again by itself. -->
    <div v-else-if="error" role="alert" class="mx-auto mt-10 max-w-lg rounded-3xl border border-border bg-white p-8 text-center shadow-soft">
      <h1 class="text-2xl font-extrabold text-rose-600">{{ tx('We could not load this report.') }}</h1>
      <div class="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button type="button" :disabled="retrying" class="inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-60" @click="retry">
          <span v-if="retrying" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Try again') }}
        </button>
        <NuxtLink to="/app" class="inline-flex h-11 items-center rounded-full border border-border bg-white px-6 text-sm font-bold hover:bg-muted">{{ tx('Back to dashboard') }}</NuxtLink>
      </div>
    </div>

    <template v-else-if="scan">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="flex items-center gap-2 text-sm font-bold text-primary">
            {{ levelLabel }}
            <span class="rounded-full bg-secondary px-2 py-0.5 text-[10px] uppercase">{{ scan.status === 'done' ? fmtDate(scan.finishedAt ?? scan.createdAt) : tx(statusLabel[scan.status] ?? scan.status) }}</span>
          </p>
          <h1 class="mt-0.5 break-all text-xl font-extrabold leading-snug tracking-tight sm:text-2xl sm:leading-tight lg:text-3xl">{{ scan.domain }}</h1>
        </div>
        <!-- Two groups with a thin line between them, as on Home: this report (the website and the PDF), then the
             scans to run. Two rows of two; side by side on a wide screen. On a phone the two buttons of a row
             share its width, and a label too long for its half goes onto a second line inside the button, so
             the rows of two hold in every language. While a scan runs there is no second group. -->
        <div class="flex w-full flex-col gap-2 sm:w-auto xl:flex-row xl:items-center xl:gap-4">
          <div class="flex gap-2">
            <a :href="`https://${scan.domain}`" target="_blank" rel="noopener" :class="actionClass" class="border border-border bg-white hover:bg-muted"><AppIcon name="external" class="h-4 w-4 shrink-0" />{{ tx('Open website') }}</a>
            <a v-if="scan.status === 'done' && scan.scores" :href="`/api/scans/${scan.id}/pdf`" download :class="actionClass" class="border border-border bg-white hover:bg-muted"><AppIcon name="download" class="h-4 w-4 shrink-0" />{{ tx('Download PDF') }}</a>
          </div>
          <div class="flex gap-2 border-t border-border pt-2 empty:hidden xl:border-l xl:border-t-0 xl:pl-4 xl:pt-0">
            <template v-if="!noScan && (scan.status === 'done' || scan.status === 'failed')">
              <button v-if="locked" type="button" :disabled="sub.busy.value" :class="actionClass" class="bg-primary text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="upgrade">
                <AppIcon name="sparkle" class="h-4 w-4 shrink-0" />{{ sub.busy.value ? tx('Subscribing…') : tx('Subscribe to unblur your report') }}
              </button>
              <button v-else-if="!scanShut" type="button" :disabled="starting" :class="actionClass" class="bg-primary text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="startScan('main')">
                <AppIcon name="refresh" class="h-4 w-4 shrink-0" />{{ starting ? tx('Starting…') : scan.level === 'full' ? tx('Run a new scan') : tx('Run full scan') }}
              </button>
              <button v-if="!scanShut && (!usage?.lite || usage.lite.used < usage.lite.limit)" type="button" :disabled="starting" :class="actionClass" class="border border-border bg-white hover:bg-muted disabled:opacity-60" @click="startScan('lite')">
                <AppIcon name="bolt" class="h-4 w-4 shrink-0" />{{ tx('Quick refresh') }}
              </button>
            </template>
          </div>
        </div>
      </div>
      <!-- The account does not hold SEO & GEO Scan: the report stays, and where the scan buttons were it is offered the module. -->
      <DashModuleLocked v-if="noScan && (scan.status === 'done' || scan.status === 'failed')" class="mt-3" module="scan" small :text="tx('New scans are part of SEO & GEO Scan. The reports you already have stay here for you to read.')" />
      <!-- The account holds SEO & GEO Scan, and it does not work on this report's website, or this person has no seat
           in it: the report stays, and where the buttons that start a scan were the lock card says why. -->
      <DashModuleLocked v-if="scanShut && (scan.status === 'done' || scan.status === 'failed')" class="mt-3" module="scan" small :reason="scanShut" :domain="scan.domain" />
      <p v-if="startError" class="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{{ startError }}</p>
      <div v-if="canRunFull && scan.status === 'done'" class="mt-3 flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 sm:flex-row sm:items-center sm:justify-between">
        <p><b>{{ tx('You\'re subscribed.') }}</b> {{ tx('This is a quick refresh.') }} {{ fullScanInvite }}</p>
        <button type="button" :disabled="starting" class="inline-flex h-10 shrink-0 items-center rounded-full bg-primary px-5 text-sm font-bold text-white disabled:opacity-60" @click="startScan('main')">{{ starting ? tx('Starting…') : tx('Run full scan') }}</button>
      </div>
      <p v-if="usage?.allowed && (usage.main || usage.lite)" class="mt-2 text-xs text-muted-foreground">
        <template v-if="usage.main">{{ tx('Full scans used: {used} of {limit}', { used: usage.main.used, limit: usage.main.limit }) }}</template>
        <template v-if="usage.main && usage.lite"> · </template>
        <template v-if="usage.lite">{{ tx('Quick refreshes used: {used} of {limit}', { used: usage.lite.used, limit: usage.lite.limit }) }}</template>
        <template v-if="resetText"> · {{ tx('next one frees up on {date}', { date: resetText }) }}</template>
        <template v-if="usableScanCredits(usage)"> · {{ usableScanCredits(usage) === 1 ? tx('{count} extra scan credit', { count: usableScanCredits(usage) }) : tx('{count} extra scan credits', { count: usableScanCredits(usage) }) }}</template>
      </p>

      <!-- Waiting in line -->
      <DashCard dense v-if="queuePosition != null" class="mt-3">
        <div class="py-6 text-center">
          <span class="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary"><AppIcon name="clock" class="h-3.5 w-3.5" />{{ queuePosition === 1 ? tx('You are next in line.') : tx('Your place in line: {position}', { position: queuePosition }) }}</span>
          <p class="mt-3 text-lg font-extrabold">{{ tx('A lot of people are scanning right now') }}</p>
          <p class="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{{ tx('Your scan starts by itself as soon as a place frees up. You can close this page. We will email you as soon as your report is ready.') }}</p>
        </div>
      </DashCard>

      <!-- Running -->
      <DashCard dense v-else-if="scan.status === 'queued' || scan.status === 'running'" class="mt-3">
        <div class="py-6 text-center">
          <span class="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary"><span class="h-2 w-2 animate-ping rounded-full bg-primary" />{{ scan.stage ? `${tx(scan.stage)}…` : tx('Starting…') }}</span>
          <p class="mt-3 text-4xl font-extrabold">{{ scan.progress }}%</p>
          <div class="mx-auto mt-3 h-2.5 max-w-md overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-gradient-to-r from-primary to-violet-400 transition-all duration-700" :style="{ width: `${scan.progress}%` }" /></div>
          <p class="mt-3 text-sm text-muted-foreground">{{ tx('{count} pages read so far.', { count: scan.live?.pagesCount ?? 0 }) }} {{ scan.level === 'full' ? tx('A full analysis takes {time}. You can leave this page and come back.', { time: fullScanTime(myPlan, tx) }) : tx('This takes about a minute.') }}</p>
        </div>
      </DashCard>

      <DashCard dense v-else-if="scan.status === 'failed'" class="mt-3">
        <p class="py-6 text-center text-sm text-rose-600">{{ scan.error }}</p>
      </DashCard>

      <template v-else-if="r && scan.scores">
        <nav class="sticky top-16 z-20 -mx-4 mt-3 flex gap-1.5 overflow-x-auto bg-background/90 px-4 py-2 backdrop-blur sm:mx-0 sm:px-0" :aria-label="tx('Report sections')">
          <a v-for="p in REPORT_PARTS" :key="p.id" :href="`#${p.id}`" class="shrink-0 rounded-full border border-border bg-white px-3.5 py-1.5 text-xs font-bold text-muted-foreground transition hover:border-primary hover:text-primary">{{ tx(p.label) }}</a>
          <span class="ml-auto flex shrink-0 gap-1.5 pl-2">
            <button type="button" class="rounded-full px-3 py-1.5 text-xs font-bold text-primary hover:bg-secondary" @click="setFoldAll(true)">{{ tx('Expand all') }}</button>
            <button type="button" class="rounded-full px-3 py-1.5 text-xs font-bold text-primary hover:bg-secondary" @click="setFoldAll(false)">{{ tx('Collapse all') }}</button>
          </span>
        </nav>

        <!-- Scores & summary -->
        <div id="scores" class="mt-3 grid scroll-mt-28 gap-3 lg:grid-cols-4">
          <!-- Google (SEO) on the left, AI (GEO) on the right, in one box -->
          <DashCard dense class="lg:col-span-2">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-border">
              <div v-for="(s, i) in [{ label: tx('Google (SEO)'), value: scan.scores.seo, note: '' }, { label: tx(geoLabel(scan)), value: scan.scores.geo, note: aiMeasured(scan) ? '' : tx(AI_READINESS_NOTE) }]" :key="i" class="flex items-center gap-4" :class="i ? 'sm:pl-4' : 'sm:pr-4'">
                <DashRing :value="s.value" :size="76" />
                <div>
                  <p class="text-xs font-semibold text-muted-foreground">{{ s.label }}</p>
                  <p class="text-2xl font-extrabold">{{ s.value }}<span class="text-sm text-muted-foreground">/100</span></p>
                  <span class="mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold" :class="scoreBand(s.value).badge" :title="`${tx(scoreBand(s.value).label)}: ${scoreBand(s.value).range}`">{{ tx(scoreBand(s.value).label) }}</span>
                  <p v-if="s.note" class="mt-1 text-[11px] text-muted-foreground">{{ s.note }}</p>
                </div>
              </div>
            </div>
          </DashCard>
          <DashCard dense class="lg:col-span-2">
            <p class="text-sm leading-relaxed">{{ r.analysis.summary }}</p>
            <p class="mt-3 text-xs text-muted-foreground">{{ tx('{count} pages read', { count: scan.scores.pagesCrawled }) }} · {{ tx('{count} points to gain', { count: scan.scores.issues }) }} · {{ tx('market {country} ({language})', { country: countryLabel(r.facts.market.country), language: r.facts.market.language }) }}</p>
          </DashCard>
        </div>
        <p v-for="n in r.notices" :key="n" class="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"><AppIcon name="clock" class="mt-0.5 h-3.5 w-3.5 shrink-0" />{{ tx(n) }}</p>
        <div v-if="locked" class="mt-3 flex flex-col gap-3 rounded-2xl border border-violet-200 bg-secondary p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p v-if="noScan"><PageText bold="" :text="previewIntro" /> {{ tx('About 50% of every section is readable and the rest is blurred. The full report is part of {module}: add it to your plan, and the report opens with your first payment for it.', { module: scanName }) }}</p>
          <p v-else><PageText bold="" :text="previewIntro" /> {{ tx('About 50% of every section is readable and the rest is blurred. The full report opens with your first payment: when your free trial ends, or sooner if you pay now.') }}</p>
          <DashModuleOffer v-if="noScan" module="scan" class="inline-flex h-10 shrink-0 items-center rounded-full bg-primary px-5 text-sm font-bold text-white" />
          <button v-else type="button" :disabled="sub.busy.value" class="inline-flex h-10 shrink-0 items-center rounded-full bg-primary px-5 text-sm font-bold text-white disabled:opacity-60" @click="upgrade">{{ sub.busy.value ? tx('Subscribing…') : tx('Subscribe now') }}</button>
        </div>

        <p v-if="tickError" role="alert" class="mt-3 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ tickError }}</p>

        <!-- The action plan in short: a way into the three levels. Above the facts, which hold only what we measured. -->
        <ReportActionPlan />

        <!-- Part 1: what we measured -->
        <ReportPart id="facts" :title="partTitle('facts', null, tx)">
          <ReportFacts />
        </ReportPart>

        <!-- Level 1: no code -->
        <ReportPart id="level1" :title="partTitle('level1', platformName, tx)">
          <template #badge><span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span></template>
          <!-- Whose steps these are: said, not asked. Only a website the scan could not place is asked, once. -->
          <ReportPlatformLine class="mt-3" :domain="scan.domain" :detected="detected" />
          <ReportDashboardFixes />
        </ReportPart>

        <!-- Level 2: code, behind the warning -->
        <ReportPart id="level2" :title="partTitle('level2', null, tx)">
          <template #badge><span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span></template>
          <ReportCodeFixes />
        </ReportPart>

        <!-- What the platform does not allow: said once, so nobody looks for a setting that is not there. -->
        <DashCard v-if="blocked.length" dense id="blocked" class="mt-3" collapsible :title="tx('Not possible on {platform}', { platform: detected ?? '' })" :subtitle="tx('These are not counted as open fixes and do not lower your score.')">
          <ul class="space-y-2">
            <li v-for="b in blocked" :key="b.key" class="rounded-xl border border-border p-3 text-sm">
              <p class="font-bold">{{ b.title }}</p>
              <p class="mt-1 text-xs leading-relaxed text-muted-foreground">{{ b.why }}</p>
              <p v-if="b.instead" class="mt-1.5 text-xs leading-relaxed"><b>{{ tx('What you can do instead:') }}</b> {{ b.instead }}</p>
            </li>
          </ul>
        </DashCard>

        <!-- Level 3: the work that takes weeks -->
        <ReportPart id="level3" :title="partTitle('level3', null, tx)">
          <template #badge><span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span></template>
          <ReportOngoing />
        </ReportPart>

        <!-- Part 5: to look things up in -->
        <ReportPart id="reference" :title="partTitle('reference', null, tx)">
          <ReportReference />
        </ReportPart>

        <!-- What next: most new customers leave after reading their report. Until the website has a written
             article, the end of the report leads to the Content tab (see useFirstArticle). It starts nothing. -->
        <div v-if="!written(scan.domain) && !noContent" class="mt-3 flex flex-col gap-3 rounded-2xl border border-border bg-white p-4 text-sm shadow-soft sm:flex-row sm:items-center sm:gap-4 sm:p-5">
          <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-rose-100 text-rose-700"><AppIcon name="pen" class="h-5 w-5" /></span>
          <div class="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <p class="text-base font-extrabold tracking-tight">{{ tx('Next: turn this report into articles') }}</p>
            <p class="mt-0.5 leading-relaxed text-muted-foreground">{{ tx('The Content tab writes articles for {domain} around the keywords this scan found. Type a topic or pick one of the ideas, and your first article is written in a few minutes.', { domain: scan.domain }) }}</p>
          </div>
          <NuxtLink to="/app/content#write" class="inline-flex h-10 shrink-0 items-center self-start sm:self-auto justify-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ tx('Write my first article') }}<AppIcon name="arrow" class="h-4 w-4" /></NuxtLink>
        </div>

        <div v-if="locked" class="mt-3 flex flex-col gap-3 rounded-2xl border border-violet-200 bg-secondary p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p v-if="noScan"><PageText bold="" :text="previewEnd" /> {{ tx('The full report is part of {module}: add it to your plan, and the report opens with your first payment for it.', { module: scanName }) }}</p>
          <p v-else><PageText bold="" :text="previewEnd" /> {{ tx('The full report opens with your first payment: when your free trial ends, or sooner if you pay now.') }}</p>
          <DashModuleOffer v-if="noScan" module="scan" class="inline-flex h-10 shrink-0 items-center rounded-full bg-primary px-5 text-sm font-bold text-white" />
          <button v-else type="button" :disabled="sub.busy.value" class="inline-flex h-10 shrink-0 items-center rounded-full bg-primary px-5 text-sm font-bold text-white disabled:opacity-60" @click="upgrade">{{ sub.busy.value ? tx('Subscribing…') : tx('Subscribe now') }}</button>
        </div>
      </template>
    </template>
  </div>
</template>
