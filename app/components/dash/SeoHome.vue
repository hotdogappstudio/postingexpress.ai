<script setup lang="ts">
// Home as it is in SEOExpress: scores, scans and articles of one website. Shown only while the SEO parts are switched on
// (shared/utils/seoFeatures.ts); otherwise Home is DashSocialHome.

// This page is about the selected website only. The account's other websites are not shown or added in.
// Every number on it is the website's own: from its latest scan, from Google once that is connected, or from its
// articles. A part with nothing to show yet says what is needed to fill it; it never shows an example instead.
const { account, sites } = useAuth()
const { selected } = useCurrentSite()
const { can } = useCan()
// Home opens with SEO & GEO Scan or with AI Content. An account that holds one of the two sees that module's parts
// and one small card that offers the other; it is never asked for a scan without SEO & GEO Scan, nor for an article
// without AI Content. An account that holds both (every plan sold before the modules does) sees all of it, as before.
// A plan the account holds is treated the same where it cannot be used: it does not work on this website, or this
// person has no seat in it (see usePlanCover). Its parts are left out, and one small card says why (`shut`).
const planCover = usePlanCover()
const noScan = computed(() => planCover.whyNot('scan') !== null)
const noContent = computed(() => planCover.whyNot('content') !== null)
const shut = computed(() => (['scan', 'content'] as const).filter(m => planCover.shut(m)))
const offer = computed(() => moduleToOffer(account.value?.modules))
// Both modules missing cannot be bought, but the page must not be empty if it ever happens: the lock card.
const lock = useTabLock('home')

const greeting = computed(() => {
  const h = new Date().getHours()
  const name = account.value?.name ?? ''
  return h < 12 ? tx('Good morning, {name}', { name }) : h < 18 ? tx('Good afternoon, {name}', { name }) : tx('Good evening, {name}', { name })
})

const deltaTone = (d: string) => d.startsWith('-') ? 'text-rose-600' : d.startsWith('+') ? 'text-emerald-600' : 'text-muted-foreground'

// The selected website's scans, newest first (see useScanList).
const { data: scans, refresh: refreshScans } = await useScanList()
const latestScan = computed(() => scans.value[0] ?? null)

// ---------- The numbers of the latest finished scan ----------
const { report, scan, mode, blur, reload } = useSiteScan()
/** The selected website has a finished scan. Without one, the parts of this page that read it ask for a scan. */
const selectedDone = computed(() => scans.value.find(s => s.status === 'done' && s.scores) ?? null)
const scanned = computed(() => !!selectedDone.value)
const loadingReport = computed(() => scanned.value && mode.value === 'loading')
/** The scan is there, but its full report could not be loaded (see useSiteScan): the parts that read it say so. */
const reportFailed = computed(() => scanned.value && mode.value === 'error')
/** Under a part that is waiting for the full report: it is on its way, or it could not be loaded. */
const reportNote = computed(() => reportFailed.value ? tx('We could not load your latest report') : tx('Loading your results…'))
/** Red when the report could not be loaded, grey while it loads (see .cursor/rules/red-notices.mdc). */
const reportNoteClass = computed(() => reportFailed.value ? 'font-semibold text-rose-600' : 'text-muted-foreground')
const reloading = ref(false)
async function reloadReport() {
  reloading.value = true
  try { await reload() } finally { reloading.value = false }
}

const fmtWhen = (iso: string) => new Date(iso).toLocaleString(uiTag(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// ---------- Real visits from Google Search Console ----------
const { state: gState, traffic, message: gMessage, change: gChange, chart: visitsChart, refresh: refreshTraffic } = useSearchTraffic()
const connectingGoogle = ref(false)
const route = useRoute()
const googleNotices: Record<string, string> = {
  connected: tx('Google Search Console is connected.'),
  denied: tx('You chose not to connect Google, so nothing changed.'),
  'missing-scope': tx('Google Search Console was not allowed. Connect again and keep the Search Console box ticked.'),
  failed: tx('Google did not finish connecting. Please try again.'),
  'not-configured': tx('Google sign-in is not set up on this server yet. The site owner needs to add the Google client ID and secret.')
}
const googleNotice = ref(googleNotices[String(route.query.google ?? '')] ?? '')
onMounted(() => { if (route.query.google) navigateTo({ path: route.path, query: {} }, { replace: true }) })
const connect = () => { connectingGoogle.value = true; connectGoogle('/app') }

/** Under the "Your website" heading. With more than one website it says why only one is here and where the others are. */
const websiteNote = computed(() => sites.value.length > 1
  ? tx('Only {site} is shown here. Choose another website from the list at the top of the menu.', { site: selected.value })
  : selectedDone.value ? tx('Tap any number to see what\'s behind it.') : '')

/** The "Google visitors" tile: real once Search Console is connected. */
const visitorsTile = computed(() => traffic.value
  ? { value: compact(traffic.value.totals.clicks), delta: gChange.value == null ? tx('last 28 days') : tx('{change} vs before', { change: signed(gChange.value, '%') }) }
  : { value: '–', delta: gState.value === 'loading' ? tx('Checking…') : tx('Not connected yet') })

/** One line for the top of the page, and the same words for the empty card further down. */
const trafficNote = computed(() => {
  switch (gState.value) {
    case 'loading': return { text: tx('Checking your Google visitors…'), action: '' }
    case 'no-property': return { text: gMessage.value, action: tx('Add it in Search Console'), href: 'https://search.google.com/search-console' }
    case 'error': return { text: gMessage.value || tx('We couldn\'t read your Google visitors just now.'), action: tx('Try again') }
    case 'not-configured': return { text: tx('Visitor numbers aren\'t connected yet.'), action: tx('Connect Google Search Console') }
    default: return { text: tx('Visitor numbers aren\'t connected yet.'), action: tx('Connect Google Search Console') }
  }
})
// "Try again" is the button of the 'error' state only; every other state's button connects Google.
const trafficAction = () => gState.value === 'error' ? refreshTraffic() : connect()

/** The website's seven tiles, from its latest finished scan. A website that was never scanned has none. */
const tiles = computed(() => {
  const s = selectedDone.value?.scores
  if (!s) return []
  // Keywords, backlinks and AI answers come from the full report, which loads a moment after the scores.
  const r = report.value
  const kw = r?.keywords, bl = r?.backlinks, v = r?.visibility
  const none = r ? tx('Not measured yet') : ''
  return [
    { label: tx('AI visibility'), value: s.geo, ring: true, delta: '', to: '/app/ai-visibility' },
    { label: tx('AI mention rate'), value: v ? `${v.mentionRate}%` : '–', delta: v ? tx('of AI answers') : none, to: '/app/ai-visibility#prompts' },
    // The same number as on the Google Search tab, where the tile leads. (It said "{count} fixes" with the points of
    // the Google and AI checks together, which is neither a number of fixes nor a number about Google.)
    { label: tx('Website health'), value: `${s.seo}%`, delta: tx('{count} points to gain', { count: googlePointsToGain(s.seo) }), to: '/app/seo#health' },
    { label: tx('Pages checked'), value: s.pagesCrawled, delta: tx('on your website'), to: '/app/seo#health' },
    { label: tx('Google visitors'), ...visitorsTile.value, to: '/app/traffic' },
    { label: tx('Keywords'), value: kw?.available ? rankedKeywordsText(kw, account.value?.plan ?? 'starter') : '–', delta: kw?.available ? tx('ranking on Google') : none, to: '/app/seo#rankings' },
    // On a plan without backlink analysis (see PLAN_EXTRAS) the report comes without it, which is not "not measured yet".
    { label: tx('Backlinks'), value: bl?.available && bl.backlinks != null ? compact(bl.backlinks) : '–', delta: bl?.available && bl.referringDomains != null ? tx('from {count} sites', { count: bl.referringDomains }) : r?.notInPlan?.includes('backlinks') && !planIncludes(account.value?.plan ?? 'starter', 'backlinks') ? tx('With a bigger plan') : none, to: '/app/seo#backlinks' }
  ]
})

// ---------- Autopilot for this website ----------
const paidPlan = computed(() => !!account.value && ((account.value.status === 'active' && account.value.access === 'full') || account.value.access === 'grace'))
const { data: articleMonth, refresh: refreshArticleMonth } = useAsyncData(
  'home-articles',
  // Articles are AI Content's: without it there is nothing to ask for.
  () => selected.value && !noContent.value
    ? $fetch<ArticleMonth>('/api/articles', { query: { domain: selected.value, month: new Date().toISOString().slice(0, 7) } }).catch(() => null)
    : Promise.resolve(null),
  { watch: [selected], default: () => null, server: false, lazy: true }
)
// A website without SEO & GEO Scan is read for the writer instead of scanned, the first time its articles are asked
// for, which is here for a new AI Content account (see useContentReading). The articles card says where that
// reading stands, and looks again by itself while it runs. Null for every website that works from its full scans.
const contentReading = useContentReading()
const reading = computed(() => contentReading.stateOf(articleMonth.value?.reading))
let readingTimer: ReturnType<typeof setTimeout> | undefined
function followReading() {
  clearTimeout(readingTimer)
  if (reading.value?.status !== 'reading') return
  readingTimer = setTimeout(async () => {
    await refreshArticleMonth()
    // What the server says now is newer than the answer to "Try again".
    contentReading.forget()
    followReading()
  }, READING_LOOK_AGAIN_MS)
}
onMounted(() => watch([() => reading.value?.status, selected], followReading, { immediate: true }))
onBeforeUnmount(() => clearTimeout(readingTimer))
const shortDate = (d: Date | string) => new Date(d).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short' })
const autopilot = computed(() => {
  const s = sites.value.find(x => x.domain === selected.value)
  if (!s) return null
  // The monthly check-up starts in the first days of each month (see shared/utils/progressReport.ts). The server
  // counts the days in the account's time zone and this line in the browser's, which is close enough for a date.
  const lastCheck = s.autopilotCheckedAt
  const now = new Date()
  const sameMonth = (d: Date) => d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
  const dueNow = now.getDate() <= CHECKUP_LAST_DAY && !(lastCheck && sameMonth(new Date(lastCheck)))
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  const month = articleMonth.value
  const count = (...st: ArticleStatus[]) => month?.articles.filter(a => st.includes(a.status)).length ?? 0
  return {
    on: s.autopilot,
    paid: paidPlan.value,
    // The monthly check-up is a scan: an account without SEO & GEO Scan has none, so nothing is said about it.
    checkup: noScan.value ? '' : !selectedDone.value ? tx('Starts after your first full scan') : dueNow ? tx('Next check-up: within the hour') : tx('Next check-up: {date}', { date: shortDate(next) }),
    last: lastCheck && !noScan.value ? tx('Last check-up: {date}', { date: shortDate(lastCheck) }) : '',
    articles: month ? tx('{published} published · {ready} ready · {planned} planned this month', { published: count('published'), ready: count('draft', 'writing', 'publishing'), planned: count('planned') }) : '',
    blog: month ? (month.connection ? tx('Blog connected ({platform})', { platform: BLOG_PLATFORM_NAMES[month.connection.platform] }) : tx('Blog not connected')) : '',
    blogOk: !!month?.connection
  }
})

/** Why the AI assistants have no answers for the latest scan, in the scan's own words. */
const aiNotice = computed(() => {
  const r = report.value
  if (r?.level === 'lite') return tx(AI_NOT_ASKED_NOTICE)
  return r?.notices.find(n => /AI assistants|AI checks/.test(n)) ?? tx('The AI assistants could not be asked in your latest scan, so we can\'t tell yet.')
})
/** The scan was meant to ask the AI assistants and could not: said in red. A scan that does not ask them by design is not a failure. */
const aiNoticeFailed = computed(() => !!report.value && report.value.level !== 'lite' && !report.value.notices.includes(AI_NOT_ASKED_NOTICE))

// ---------- What to fix first: the three levels of the fix pack in short ----------
// The fixes themselves are in the fix pack, which each row and the button open. This box only says what each
// level is and how much of it is left, in the words the report and the fix pack use for the same levels.
const fixPack = useFixPack()
const { openFixPack } = fixPack
const fixLevels = useFixLevels(fixPack)
/** The one line under a level's heading. Level 2's own line in the report points at a warning Home does not show. */
const fixLevelLine = (l: FixLevelSummary) => l.level === 'code' ? tx(CODE_WARNING[2]!) : tx(REPORT_PARTS.find(p => p.id === l.part)!.blurb)

/** What the last scan did, in plain words. Real facts only. */
const scanActivity = computed(() => {
  const r = report.value, s = scan.value
  if (!r || !s?.scores) return []
  const when = fmtWhen(s.finishedAt ?? s.createdAt)
  const items = [{ icon: 'settings', tone: 'bg-emerald-100 text-emerald-700', title: tx('Read {count} pages of {site}', { count: s.scores.pagesCrawled, site: s.domain }), meta: tx('Website health'), time: when }]
  if (r.keywords.available) items.push({ icon: 'search', tone: 'bg-violet-100 text-violet-700', title: tx('Found {count} keywords you rank for on Google', { count: rankedKeywordsText(r.keywords, account.value?.plan ?? 'starter') }), meta: tx('Google Search'), time: when })
  if (r.backlinks.available && r.backlinks.backlinks != null) items.push({ icon: 'link', tone: 'bg-sky-100 text-sky-700', title: tx('Found {backlinks} backlinks from {sites} websites', { backlinks: r.backlinks.backlinks.toLocaleString(), sites: r.backlinks.referringDomains?.toLocaleString() ?? 0 }), meta: tx('Backlinks'), time: when })
  items.push(r.visibility
    ? { icon: 'sparkle', tone: 'bg-fuchsia-100 text-fuchsia-700', title: tx('Asked AI assistants {count} questions about you', { count: r.visibility.totalAnswers }), meta: tx('AI visibility'), time: when }
    : { icon: 'sparkle', tone: 'bg-zinc-100 text-zinc-600', title: tx('AI assistants were not asked in this scan'), meta: tx('AI visibility'), time: when })
  return items
})
const { data: usage, refresh: refreshUsage } = await useFetch<ScanUsage>('/api/scans/usage')
// While trialing, reports stay locked. The trial still gets 1 full scan and 1 quick refresh.
const prescan = computed(() => !!usage.value?.prescan)
/** After the trial full scan, the next job is the AI articles the trial includes: how many of them are left to write. */
const trialArticles = computed(() => articleMonth.value?.trial ?? null)
const trialArticlesLeft = computed(() => trialArticles.value ? Math.max(0, trialArticles.value.articleLimit - trialArticles.value.articlesUsed) : 0)
const trialArticleReady = computed(() => prescan.value && !!latestScan.value?.scores && trialArticlesLeft.value > 0)
const fullLeft = computed(() => usage.value?.main ? usage.value.main.limit - usage.value.main.used : 0)
const liteLeft = computed(() => usage.value?.lite ? usage.value.lite.limit - usage.value.lite.used : 0)
// Trial with both scans used: the next step is to subscribe and reveal the report.
const sub = useSubscribeNow()
const subscribeOnly = computed(() => prescan.value && fullLeft.value <= 0 && liteLeft.value <= 0)
const subscribe = () => sub.subscribe(() => Promise.all([refreshUsage(), refreshScans()]))
// The shape of the four buttons under the scores in "Latest analysis": two rows of two, each button as wide as its
// half of the row. A label too long for its half goes onto a second line inside the button, so the rows of two
// hold on a narrow phone and in every language.
const analysisButton = 'inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-center text-xs font-bold leading-tight sm:px-4 sm:text-sm'
const levelName = (l: ScanLevel) => l === 'trial' ? tx('Free-trial analysis') : l === 'lite' ? tx('Quick refresh') : tx('Full analysis')
const resetText = computed(() => usage.value?.resetsAt ? new Date(usage.value.resetsAt).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short' }) : '')
/** Paid, but this website has no full report yet: point the customer at the full scan. */
const needsFullScan = computed(() => !prescan.value && !!usage.value?.main && fullScansLeft(usage.value) > 0 && !!selected.value && !scans.value.some(s => s.domain === selected.value && s.level === 'full' && s.status !== 'failed'))
const scanBusy = ref<'' | 'main' | 'lite'>('')
const scanError = ref('')
const surveyOpen = ref(false)
const countryOpen = ref(false)
// The setup guide takes the place of this page for an account's first website, until its first scan starts or the
// customer skips the rest (see useSetupGuide). Its last step starts that scan through `firstScan` below.
const guide = useSetupGuide()
// A new trial that signed up with its website still goes through the setup guide, so it can connect Search Console
// and GA4 and then run the full scan. Not after the guide was skipped, and not once this website already has a scan.
const firstTrialSetup = computed(() => prescan.value && !!selected.value && !scans.value.some(s => s.domain === selected.value)
  && guide.closedFor.value !== selected.value && !guide.active.value)
onMounted(() => watch(firstTrialSetup, (first) => {
  if (first && selected.value) guide.start(selected.value)
}, { immediate: true }))
// A trial of AI Content alone has no scan, so the rule above never opens the guide for it. It opens for the trial's
// website all the same (where the business is, Google, the blog), until the guide is finished or skipped, which
// this browser remembers (there is no first scan to tell by), or the website has its first article.
const { hasArticle } = useFirstArticle()
const firstContentSetup = computed(() => account.value?.status === 'trialing' && noScan.value && !noContent.value && !!selected.value
  && !hasArticle.value && guide.closedFor.value !== selected.value && !guide.active.value)
onMounted(() => watch(firstContentSetup, (first) => {
  if (first && selected.value && !guide.doneBefore(selected.value)) guide.start(selected.value)
}, { immediate: true }))
/** The guide's last step: the full scan. The place was already asked in step 1. */
const firstScan = () => runScan('main')
/**
 * A full scan first asks its two questions (competitors, AI assistants). A quick refresh starts at once.
 * Where the business is was asked when the website was added. A website that was never asked (added before that, or
 * at sign-up) is asked once: by the full scan's own form, or for a quick refresh when the server says it is missing.
 */
function runScan(mode: 'main' | 'lite') {
  if (mode === 'main') {
    scanError.value = ''
    surveyOpen.value = true
    return
  }
  return submitScan('lite')
}
async function submitScan(mode: 'main' | 'lite', survey?: ScanSurvey | { country: string }) {
  scanBusy.value = mode
  scanError.value = ''
  try {
    const res = await $fetch<{ id: string }>('/api/scans', { method: 'POST', body: { domain: selected.value, mode, ...survey } })
    surveyOpen.value = false
    countryOpen.value = false
    // The first scan is the setup guide's last step, so the guide is done.
    if (guide.active.value) guide.finish()
    await navigateTo(`/app/report/${res.id}`)
  } catch (err) {
    if (mode === 'lite' && isCountryNeeded(err)) {
      countryOpen.value = true
      return
    }
    scanError.value = apiErrorMessage(err)
    await refreshUsage()
  } finally {
    scanBusy.value = ''
  }
}
</script>

<template>
  <DashModuleLocked v-if="lock" :module="lock" hub="home" />
  <div v-else>
    <DashScanSurvey :open="surveyOpen" :domain="selected" :busy="scanBusy === 'main'" :error="scanError" @close="surveyOpen = false" @start="s => submitScan('main', s)" />
    <DashCountryDialog :open="countryOpen" :domain="selected" :busy="scanBusy === 'lite'" :error="scanError" @close="countryOpen = false" @start="country => submitScan('lite', { country })" />
    <!-- The account's first website: the rest of the setup guide (connect Google, first scan) instead of the dashboard. -->
    <template v-if="guide.active.value">
      <DashTrialWelcome />
      <DashSetupGuide v-model:notice="googleNotice" :busy="!!scanBusy" :error="surveyOpen || countryOpen ? '' : scanError || sub.error.value" @scan="firstScan" />
    </template>
    <template v-else>
    <DashTrialWelcome />
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="text-sm font-semibold text-muted-foreground">{{ greeting }}</p>
        <h1 class="mt-1 flex items-center gap-2.5 text-xl font-extrabold leading-snug tracking-tight text-foreground sm:text-3xl sm:leading-tight lg:text-4xl">
          <span class="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-secondary text-primary sm:h-10 sm:w-10"><AppIcon name="globe" class="h-4 w-4 sm:h-5 sm:w-5" /></span>
          <span class="min-w-0 break-all">{{ selected }}</span>
        </h1>
        <!-- The scores are in "Latest analysis" below, so this line is about traffic. -->
        <TextParts v-if="traffic" tag="p" class="mt-2 text-base font-semibold text-muted-foreground sm:text-lg" :text="gChange != null ? tx('Google sent you {mark} in the last 28 days ({change} vs the 28 days before)', { change: signed(gChange, '%') }) : tx('Google sent you {mark} in the last 28 days')">
          <template #mark><span class="squiggle text-foreground">{{ tx('{count} visitors', { count: traffic.totals.clicks.toLocaleString() }) }}</span></template>
        </TextParts>
        <p v-else class="mt-2 text-base font-semibold text-muted-foreground sm:text-lg">
          <span :class="gState === 'error' || gState === 'no-property' ? 'text-rose-600' : 'squiggle text-foreground'">{{ trafficNote.text }}</span>
          <a v-if="trafficNote.href" :href="trafficNote.href" target="_blank" rel="noopener" class="ml-1 text-primary hover:underline">{{ trafficNote.action }}</a>
          <button v-else-if="trafficNote.action" type="button" class="ml-1 text-primary hover:underline" :disabled="connectingGoogle" @click="trafficAction">{{ trafficNote.action }}</button>
        </p>
      </div>
      <!-- Asks for a review, with its thank-you credit. Gone once this person has written one. Nothing else sits
           here: another website is added from the list at the top of the menu, and "Monthly report" is with the
           other report button in "Latest analysis" below. -->
      <DashReviewInvite class="sm:ml-auto" />
    </div>

    <p v-if="googleNotice" role="status" class="mt-5 flex items-center justify-between gap-3 rounded-xl bg-secondary px-4 py-3 text-sm font-semibold text-secondary-foreground">
      {{ googleNotice }}
      <button type="button" class="text-xs font-bold text-primary hover:underline" @click="googleNotice = ''">{{ tx('Dismiss') }}</button>
    </p>

    <!-- A fault of ours spoiled this account's last full report, so the scan was given back (see scan/quota.ts). Gone once it is run again. -->
    <p v-if="usage?.givenBack && fullLeft > 0" role="status" class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
      <span class="min-w-0 flex-1 basis-64 [overflow-wrap:anywhere]"><b>{{ tx('We have given your full scan back.') }}</b> {{ prescan
        ? tx('A problem on our side left part of your last report for {site} missing, and we are sorry. You can run the full scan again during your free trial.', { site: usage.givenBack })
        : tx('A problem on our side left part of your last report for {site} missing, and we are sorry. You can run the full scan again at no extra cost.', { site: usage.givenBack }) }}</span>
      <button v-if="can('sites.scan') && selected === usage.givenBack" type="button" :disabled="!!scanBusy" class="inline-flex h-9 shrink-0 items-center rounded-full bg-primary px-4 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60" @click="runScan('main')">{{ tx('Run full scan') }}</button>
    </p>

    <!-- Latest real scan. Without SEO & GEO Scan the card is only there for a scan the website already has: it is
         not asked for one. -->
    <DashCard v-if="!noScan || latestScan" class="mt-6" :title="tx('Latest analysis of {site}', { site: selected })" :subtitle="latestScan ? `${levelName(latestScan.level)} · ${new Date(latestScan.createdAt).toLocaleString(uiTag(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : tx('No scan yet. Run one to get your real scores and fix list.')">
      <!-- The scores come first, the buttons follow. -->
      <div v-if="latestScan?.scores" class="flex flex-wrap items-center gap-6">
        <div v-for="s in [{ l: tx('Google (SEO)'), v: latestScan.scores.seo }, { l: tx(geoLabel(latestScan)), v: latestScan.scores.geo }]" :key="s.l" class="flex items-center gap-3">
          <DashRing :value="s.v" :size="56" />
          <p class="text-xs font-semibold text-muted-foreground">{{ s.l }}<b class="block text-lg text-foreground">{{ s.v }}/100</b></p>
        </div>
        <p class="text-sm text-muted-foreground">{{ tx('{pages} pages read · {points} points to gain', { pages: latestScan.scores.pagesCrawled, points: latestScan.scores.issues }) }}</p>
        <p v-if="!aiMeasured(latestScan)" class="basis-full text-xs text-muted-foreground">{{ tx(AI_READINESS_NOTE) }}</p>
      </div>
      <!-- A scan that did not finish is said in red: the person has to run it again (see .cursor/rules/red-notices.mdc). -->
      <p v-else-if="latestScan?.status === 'failed'" role="alert" class="text-sm font-semibold text-rose-600">{{ tx('The last scan could not finish. Run it again.') }}</p>
      <p v-else-if="latestScan" class="text-sm text-muted-foreground">{{ tx('Scan in progress…') }}</p>
      <!-- Two rows of two with a thin line between them: the reports to read, then the scans to run. A person who
           may not scan sees the first row alone. -->
      <div class="flex flex-col gap-2 sm:max-w-md" :class="latestScan ? 'mt-4' : ''">
        <div class="grid grid-cols-2 gap-2">
          <NuxtLink v-if="latestScan" :to="`/app/report/${latestScan.id}`" :class="analysisButton" class="border border-border hover:bg-muted">{{ tx('Open report') }}</NuxtLink>
          <NuxtLink to="/app/reports" :class="analysisButton" class="border border-border hover:bg-muted"><AppIcon name="report" class="h-3.5 w-3.5 shrink-0" />{{ tx('Monthly report') }}</NuxtLink>
        </div>
        <div class="grid grid-cols-2 gap-2 border-t border-border pt-2 empty:hidden">
          <button v-if="subscribeOnly && sub.allowed.value" type="button" :disabled="sub.busy.value" :class="analysisButton" class="bg-primary text-white hover:brightness-110 disabled:opacity-60" @click="subscribe">
            <span v-if="sub.busy.value" class="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            <AppIcon v-else name="card" class="h-3.5 w-3.5 shrink-0" />{{ sub.busy.value ? tx('Subscribing…') : tx('Subscribe') }}
          </button>
          <button v-else-if="can('sites.scan') && liteLeft > 0" type="button" :disabled="!!scanBusy" :class="analysisButton" class="border border-border hover:bg-muted disabled:opacity-60" @click="runScan('lite')">
            <span v-if="scanBusy === 'lite'" class="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
            <AppIcon v-else name="bolt" class="h-3.5 w-3.5 shrink-0" />{{ tx('Quick refresh') }}
          </button>
          <button v-if="can('sites.scan') && fullLeft > 0" type="button" :disabled="!!scanBusy" :class="analysisButton" class="bg-primary text-white hover:brightness-110 disabled:opacity-60" @click="runScan('main')">
            <span v-if="scanBusy === 'main'" class="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            <AppIcon v-else name="refresh" class="h-3.5 w-3.5 shrink-0" />{{ tx('Run full scan') }}
          </button>
        </div>
      </div>
      <p v-if="subscribeOnly && !sub.allowed.value" class="mt-3 text-sm text-muted-foreground">{{ tx('Ask the account owner to subscribe.') }}</p>
      <p v-if="trialArticleReady" class="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-violet-50 px-3.5 py-2.5 text-sm text-violet-950">
        <span>{{ tx('Your trial includes {limit} AI articles. You have {left} left to write.', { limit: trialArticles?.articleLimit ?? 0, left: trialArticlesLeft }) }}</span>
        <NuxtLink to="/app/content" class="inline-flex h-9 shrink-0 items-center rounded-full bg-primary px-4 text-xs font-bold text-white hover:brightness-110">{{ tx('Write my article') }}</NuxtLink>
      </p>
      <p v-else-if="needsFullScan" class="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900">
        <span class="min-w-0 [overflow-wrap:anywhere]"><b>{{ tx('You\'re subscribed.') }}</b> {{ tx('Run your full scan to get the complete report for {site} ({time}).', { site: selected, time: fullScanTime(account?.plan ?? 'starter', tx) }) }}</span>
        <button v-if="can('sites.scan')" type="button" :disabled="!!scanBusy" class="inline-flex h-9 shrink-0 items-center rounded-full bg-primary px-4 text-xs font-bold text-white disabled:opacity-60" @click="runScan('main')">{{ tx('Run full scan') }}</button>
      </p>
      <p v-if="usage?.allowed && (usage.main || usage.lite)" class="mt-3 text-xs text-muted-foreground">
        <template v-if="usage.main">{{ tx('Full scans used: {used} of {limit}', { used: usage.main.used, limit: usage.main.limit }) }}</template>
        <template v-if="usage.main && usage.lite"> · </template>
        <template v-if="usage.lite">{{ tx('Quick refreshes used: {used} of {limit}', { used: usage.lite.used, limit: usage.lite.limit }) }}</template>
        <template v-if="resetText"> · {{ tx('next one frees up on {date}', { date: resetText }) }}</template>
        <template v-if="usableScanCredits(usage)"> · {{ usableScanCredits(usage) === 1 ? tx('{count} extra scan credit', { count: usableScanCredits(usage) }) : tx('{count} extra scan credits', { count: usableScanCredits(usage) }) }}</template>
      </p>
      <p v-if="scanError || sub.error.value" class="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{{ scanError || sub.error.value }}</p>
    </DashCard>

    <!-- The selected website, and only that one. Another website is another audience, so the account's other
         websites are not listed here: the person chooses one from the list at the top of the menu. The tools
         (Google Search, AI Visibility and so on) are in the menu too, and teammates are invited in Settings. -->
    <DashCard class="mt-6" :title="tx('Your website')" :subtitle="websiteNote">
      <div class="flex items-center justify-between gap-3">
        <p class="flex min-w-0 items-center gap-2">
          <AppIcon name="globe" class="h-4 w-4 shrink-0 text-primary" />
          <span class="truncate font-extrabold text-primary">{{ selected }}</span>
        </p>
        <a :href="`https://${selected}`" target="_blank" rel="noopener" class="shrink-0 text-muted-foreground hover:text-foreground" :aria-label="tx('Open {site}', { site: selected })"><AppIcon name="external" class="h-4 w-4" /></a>
      </div>
      <!-- Never scanned: there are no numbers for this website yet, so the card says what gets them. -->
      <DashNeedsScan v-if="!selectedDone && !noScan" class="mt-4" icon="search" :title="tx('No numbers for {site} yet', { site: selected })" :text="tx('Run your first full scan to get your SEO and GEO scores, keywords, backlinks and fix list.')">
        <template v-if="can('sites.scan') && fullLeft > 0" #default>
          <button type="button" :disabled="!!scanBusy" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="runScan('main')">
            <AppIcon name="refresh" class="h-4 w-4" />{{ tx('Run full scan') }}
          </button>
        </template>
      </DashNeedsScan>
      <div v-else-if="selectedDone" class="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4 xl:grid-cols-7">
        <NuxtLink v-for="x in tiles" :key="x.label" :to="x.to" class="group">
          <p class="text-xs font-semibold text-muted-foreground">{{ x.label }}</p>
          <div v-if="x.ring" class="mt-1 flex items-center gap-2">
            <span class="text-xl font-extrabold text-primary group-hover:underline">{{ x.value }}</span>
            <DashRing :value="Number(x.value)" :size="30" />
          </div>
          <p v-else class="mt-1 text-xl font-extrabold text-primary group-hover:underline">{{ x.value }}</p>
          <p class="text-xs font-bold" :class="deltaTone(x.delta)">{{ x.ring ? tx('out of 100') : x.delta }}</p>
        </NuxtLink>
      </div>
      <div v-if="autopilot" class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border/70 pt-3 text-xs">
        <span class="flex items-center gap-1.5 font-bold" :class="autopilot.on ? 'text-emerald-700' : 'text-muted-foreground'"><span class="h-1.5 w-1.5 rounded-full" :class="autopilot.on ? 'bg-emerald-500' : 'bg-zinc-400'" />{{ autopilot.on ? tx('Autopilot on') : tx('Autopilot paused') }}</span>
        <template v-if="autopilot.on && autopilot.paid">
          <span v-if="autopilot.checkup" class="text-muted-foreground">{{ autopilot.checkup }}</span>
          <span v-if="autopilot.last" class="text-muted-foreground">{{ autopilot.last }}</span>
          <NuxtLink v-if="autopilot.articles" to="/app/content" class="font-semibold text-primary hover:underline">{{ autopilot.articles }}</NuxtLink>
          <NuxtLink v-if="autopilot.blog" to="/app/apps" class="font-semibold hover:underline" :class="autopilot.blogOk ? 'text-emerald-700' : 'text-amber-700'">{{ autopilot.blog }}</NuxtLink>
        </template>
        <!-- The check-up is SEO & GEO Scan's and the articles are AI Content's: each line names only what the account holds. -->
        <span v-else-if="autopilot.on" class="text-muted-foreground">{{ noScan ? tx('Autopilot starts writing articles when your paid plan starts.') : noContent ? tx('Monthly check-ups start when your paid plan starts.') : tx('Monthly check-ups and articles start when your paid plan starts.') }}</span>
        <span v-else class="text-muted-foreground">{{ noScan ? tx('No new articles until you turn it back on (top right).') : noContent ? tx('No monthly check-ups until you turn it back on (top right).') : tx('No monthly check-ups or new articles until you turn it back on (top right).') }}</span>
      </div>
    </DashCard>

    <!-- AI Content without SEO & GEO Scan: the month's articles, where the scan cards are for an account that scans. -->
    <DashCard v-if="noScan && !noContent" class="mt-6" :title="tx('Your articles this month')" :subtitle="tx('The articles AI Content plans, writes and publishes for {site}.', { site: selected })">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">{{ autopilot?.articles }}</p>
        <NuxtLink to="/app/content" class="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ tx('Open Content') }}<AppIcon name="arrow" class="h-4 w-4" /></NuxtLink>
      </div>
      <!-- The website is read for the writer before the first article: grey while we read it, red when that failed. -->
      <DashContentReading v-if="reading && reading.status !== 'ready'" class="mt-4" :reading="reading" :can-edit="can('content.publish')" />
    </DashCard>

    <!-- The one module of the two this account does not hold, offered in one small card. -->
    <DashModuleLocked v-if="offer" class="mt-6" :module="offer" small />
    <!-- A plan the account holds that does not work on this website, or that this person has no seat in. -->
    <DashModuleLocked v-for="m in shut" :key="m" class="mt-6" :module="m" :reason="planCover.shut(m) ?? undefined" small />

    <!-- The report could not be loaded: the parts below that read it say so, and this offers to try again. -->
    <p v-if="reportFailed" role="alert" class="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
      {{ tx('We could not load your latest report') }}
      <button type="button" :disabled="reloading" class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60" @click="reloadReport">
        <span v-if="reloading" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Try again') }}
      </button>
    </p>

    <!-- Visitors come from Google Search Console, scanned or not. Without a scan there is no "latest scan" card, so this one takes the whole row. -->
    <div class="mt-6 grid gap-6 xl:grid-cols-3">
      <DashCard v-if="traffic" :class="scanned ? 'xl:col-span-2' : 'xl:col-span-3'" :title="tx('Visitors from Google')" :subtitle="tx('Visits to {site} from Google search, last 28 days.', { site: selected })">
        <DashChart :series="visitsChart.series" :labels="visitsChart.labels" :label="tx('Daily visits from Google over the last 28 days')" />
        <dl class="mt-4 grid grid-cols-3 gap-3 text-center">
          <div class="rounded-2xl bg-muted/50 p-3"><dt class="text-xs font-semibold text-muted-foreground">{{ tx('Times shown on Google') }}</dt><dd class="mt-1 text-lg font-extrabold">{{ compact(traffic.totals.impressions) }}</dd></div>
          <div class="rounded-2xl bg-muted/50 p-3"><dt class="text-xs font-semibold text-muted-foreground">{{ tx('People who clicked') }}</dt><dd class="mt-1 text-lg font-extrabold">{{ traffic.totals.ctr }}%</dd></div>
          <div class="rounded-2xl bg-muted/50 p-3"><dt class="text-xs font-semibold text-muted-foreground">{{ tx('Average position') }}</dt><dd class="mt-1 text-lg font-extrabold">{{ traffic.totals.position || '–' }}</dd></div>
        </dl>
      </DashCard>
      <DashCard v-else :class="scanned ? 'xl:col-span-2' : 'xl:col-span-3'" :title="tx('Visitors from Google')" :subtitle="tx('How many people find you on Google.')">
        <div class="grid place-items-center rounded-2xl bg-muted/40 px-6 py-12 text-center">
          <span class="grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="chart" class="h-6 w-6" /></span>
          <template v-if="gState === 'loading'">
            <p class="mt-3 text-base font-extrabold">{{ tx('Checking your Google visitors…') }}</p>
          </template>
          <template v-else>
            <!-- A long address has no place to break, and a long button label needs a second line on a small phone:
                 without these the box grew wider than the screen. -->
            <p class="mt-3 text-base font-extrabold [overflow-wrap:anywhere]" :class="(gState === 'error' || gState === 'no-property') && 'text-rose-600'">{{ gState === 'no-property' || gState === 'error' ? trafficNote.text : tx('Visitor numbers aren\'t connected yet') }}</p>
            <p v-if="gState !== 'no-property' && gState !== 'error'" class="mt-1 max-w-sm text-sm text-muted-foreground [overflow-wrap:anywhere]">{{ tx('Connect Google Search Console to see how many people visit {site} from Google. Your scan can\'t measure that by itself.', { site: selected }) }}</p>
            <a v-if="trafficNote.href" :href="trafficNote.href" target="_blank" rel="noopener" class="mt-4 inline-flex min-h-10 items-center rounded-full bg-primary px-5 py-2 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ trafficNote.action }}</a>
            <button v-else type="button" :disabled="connectingGoogle" class="mt-4 inline-flex min-h-10 items-center rounded-full bg-primary px-5 py-2 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="trafficAction">{{ trafficNote.action }}</button>
            <DashGoogleApprovalNote v-if="!trafficNote.href && gState !== 'error'" class="mt-4 max-w-sm" />
          </template>
        </div>
      </DashCard>

      <DashCard v-if="scanned" :title="tx('Your latest scan')" :subtitle="tx('What we found on your website.')">
        <p v-if="!scanActivity.length" class="text-sm" :class="reportNoteClass">{{ reportNote }}</p>
        <ol v-else class="relative space-y-4 border-l border-border pl-5">
          <li v-for="a in scanActivity" :key="a.title" class="relative">
            <span class="absolute -left-[2.05rem] grid h-7 w-7 place-items-center rounded-full ring-4 ring-white" :class="a.tone"><AppIcon :name="a.icon" class="h-3.5 w-3.5" /></span>
            <p class="text-sm font-semibold leading-snug">{{ a.title }}</p>
            <p class="mt-0.5 text-xs text-muted-foreground">{{ a.meta }} · {{ a.time }}</p>
          </li>
        </ol>
      </DashCard>
    </div>

    <div class="mt-6 grid gap-6 xl:grid-cols-3">
      <!-- The three levels, easiest first, each with what it is and how much of it is left. A level opens the fix
           pack at that level, and the button under them opens it at the top: the fixes are there, not here. -->
      <DashCard v-if="scanned" class="xl:col-span-2" collapsible :title="tx('What to fix first')" :subtitle="mode === 'real' ? tx('The biggest gains from your scan, most helpful first.') : reportNote" :alert="reportFailed">
        <template #badge><span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span></template>
        <ul v-if="mode === 'real'" class="divide-y divide-border">
          <li v-for="(l, i) in fixLevels" :key="l.level">
            <button type="button" class="group flex w-full items-start gap-3 pb-3.5 text-left" :class="i ? 'pt-3.5' : ''" @click="openFixPack('all', l.level)">
              <span class="mt-0.5 shrink-0 rounded-full px-3 py-1 text-xs font-extrabold" :class="REPORT_PART_TONE[l.part]">{{ tx(l.label) }}</span>
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-extrabold leading-snug tracking-tight [overflow-wrap:anywhere] group-hover:text-primary sm:text-base">{{ l.title }}</span>
                <span class="mt-0.5 block text-sm text-muted-foreground">{{ fixLevelLine(l) }}</span>
                <span class="mt-1 block text-xs font-bold">{{ l.left }}</span>
              </span>
            </button>
          </li>
        </ul>
        <button type="button" class="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110" :class="mode === 'real' ? 'mt-2' : ''" @click="openFixPack()"><AppIcon name="bolt" class="h-4 w-4" />{{ tx('Open my fix pack') }}</button>
      </DashCard>
      <!-- Never scanned: the fix list and the AI answers both come from a full scan, so each card says so. -->
      <DashCard v-else-if="!noScan" class="xl:col-span-2" :title="tx('What to fix first')">
        <p class="rounded-xl bg-muted/50 px-3.5 py-3 text-sm text-muted-foreground">{{ tx('Your fix list appears after your first full scan.') }}</p>
      </DashCard>

      <DashCard v-if="scanned" :title="tx('Do AI assistants know you?')" :subtitle="report?.visibility ? tx('We asked each one about your business.') : tx('Share of AI answers that mention you.')">
        <p v-if="loadingReport || reportFailed" class="text-sm" :class="reportNoteClass">{{ reportNote }}</p>
        <ul v-else-if="report?.visibility" class="space-y-2.5">
          <li v-for="(e, i) in report.visibility.engines" :key="e.id" class="flex items-center justify-between rounded-xl bg-muted/50 px-3.5 py-2.5" :class="blur(i, report.visibility.engines.length)">
            <span class="text-sm font-bold">{{ e.name }}</span>
            <span class="rounded-full px-2.5 py-0.5 text-xs font-bold" :class="e.mentionRate > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'">{{ e.mentionRate > 0 ? tx('Mentions you in {rate}%', { rate: e.mentionRate }) : tx('Not yet') }}</span>
          </li>
        </ul>
        <p v-else class="rounded-xl px-3.5 py-3 text-sm" :class="aiNoticeFailed ? 'bg-rose-50 font-semibold text-rose-700' : 'bg-muted/50 text-muted-foreground'">{{ aiNotice }}</p>
        <NuxtLink to="/app/ai-visibility" class="mt-4 inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">{{ tx('Improve AI visibility') }} <AppIcon name="arrow" class="h-4 w-4" /></NuxtLink>
      </DashCard>
      <DashCard v-else-if="!noScan" :title="tx('Do AI assistants know you?')">
        <p class="rounded-xl bg-muted/50 px-3.5 py-3 text-sm text-muted-foreground">{{ tx('A full scan asks the AI assistants about your business. Their answers show here.') }}</p>
      </DashCard>
    </div>
    </template>
  </div>
</template>
