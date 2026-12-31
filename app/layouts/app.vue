<script setup lang="ts">
const route = useRoute()
const auth = useAuth()
// The languages the dashboard can be read in. The account menu offers them once there is more than one.
const { choices: uiLanguageChoices } = useUiLanguage()
const { account, sites } = auth
// The dashboard shows one website at a time. `view` changes when another one is chosen, see the page slot below.
const { selected, view, choose } = useCurrentSite()
const { can } = useCan()
// No trial or paid plan (never started, or ended): only Plan & billing opens (see middleware/auth.ts), so the rest of
// the dashboard is shown locked, and nothing here may let the account add a website or connect anything.
const locked = computed(() => !!account.value && !hasFullAccess(account.value.access))
// A tab that is not open yet (`soon` in utils/dashboard.ts) cannot be clicked, except on an account the owner tries
// new tabs on (see useEarlyTabs): there it opens, and keeps its "Coming soon" bubble so it is plain that customers
// do not have it yet.
const earlyTabs = useEarlyTabs()
// A tab whose page is switched off (shared/utils/seoFeatures.ts) opens for nobody.
const closed = (h: DashHub) => (!!h.soon && !earlyTabs.value) || seoPageClosed(h.to)
// A tab of a module the account does not hold stays in the menu with a lock, and can be opened: its page shows what
// the tab does, the price and an "Add" button (see tabLock in shared/utils/moduleTabs.ts). The answer is the module
// to offer, or null. An account on one of the plans sold before the modules holds every module: never locked.
const lockOf = (h: DashHub) => tabLock(h.modules, account.value?.modules)
// On an account sold in separate plans, a plan it holds can still be shut here: it does not work on the website
// being looked at, or this person has no seat in it (see usePlanCover). Such a tab is shown like a locked one, with
// a lock and no bubble, and its page shows the lock card that says which of the two it is. `shutOf` is every
// reason a tab cannot be used, `lockOf` among them.
const planCover = usePlanCover()
const shutOf = (h: DashHub) => planCover.tabWhy(h.modules)
const shutTitle = (h: DashHub) => {
  const shut = shutOf(h)
  if (!shut) return undefined
  const module = MODULES[shut.module].name
  return shut.reason === 'site' ? tx('{module} does not work on {domain} in your plan', { module, domain: selected.value })
    : shut.reason === 'seat' ? tx('You do not have a seat for {module}', { module })
      : tx('{tab} is part of {module}', { tab: tx(h.label), module })
}
/** In the list of websites: a plan the account holds does not work on this one (chosen on Plan & billing). */
const offAPlan = (s: Site) => !!account.value && (['scan', 'content'] as const).some(m => account.value!.modules[m] !== null && s.cover?.[m] === false)
// Without the plan, or without it here: nothing of it is promised (the check-up, the article calendar, the steps of the bell).
const noScan = computed(() => planCover.whyNot('scan') !== null)
const noContent = computed(() => planCover.whyNot('content') !== null)
// A website was just added and a plan had no room for it: said at once, above the page (see useNotCoveredNotice).
const notCoveredNotice = useNotCoveredNotice()
// A link to a public page leads to that page in the language being read: /pricing becomes /jp/pricing.
const localePath = useLocalePath()

const sidebarOpen = ref(false)
const menu = ref<'site' | 'bell' | 'user' | 'search' | null>(null)
const toggle = (m: NonNullable<typeof menu.value>) => { menu.value = menu.value === m ? null : m }

// Autopilot belongs to each website: the monthly check-up with its email, and the article calendar.
const currentSite = computed(() => sites.value.find(s => s.domain === selected.value))
const autopilot = computed(() => !!currentSite.value?.autopilot)
/** What the switch says it does: the check-up is SEO & GEO Scan's and the calendar is AI Content's, so each is only named to an account that holds it. */
const autopilotTitle = computed(() => {
  const site = currentSite.value?.domain ?? ''
  return noScan.value ? tx('Autopilot for {site}: your article calendar', { site })
    : noContent.value ? tx('Autopilot for {site}: a monthly check-up with an email of the result', { site })
      : tx('Autopilot for {site}: a monthly check-up with an email of the result, and your article calendar', { site })
})
const autopilotBusy = ref(false)
const autopilotError = ref('')
async function toggleAutopilot() {
  if (!currentSite.value || autopilotBusy.value) return
  autopilotBusy.value = true
  autopilotError.value = ''
  try {
    await auth.updateSite(currentSite.value.id, { autopilot: !autopilot.value })
  } catch (err) {
    autopilotError.value = apiErrorMessage(err)
    setTimeout(() => { autopilotError.value = '' }, 5000)
  } finally {
    autopilotBusy.value = false
  }
}

// ---------- The account's time zone ----------
// Every account starts on UTC. The first time the owner opens the dashboard on a device, the time zone of their
// browser is handed over, so the email reports arrive at 8:00 where they are. The server only takes it while nobody
// has chosen a time zone (see server/api/settings/timezone.post.ts). The Settings page reads `timeZoneFilled`, so
// its Time zone box shows the new one at once.
const timeZoneFilled = useState<string | null>('timeZoneFilled', () => null)
onMounted(async () => {
  const me = auth.me.value
  if (!me?.member.isOwner) return
  const sentKey = `postingexpress:timezone-sent:${me.account.id}`
  try {
    if (localStorage.getItem(sentKey)) return
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (!timezone) return
    const { saved } = await $fetch<{ saved: boolean }>('/api/settings/timezone', { method: 'POST', body: { timezone } })
    localStorage.setItem(sentKey, '1')
    if (saved) timeZoneFilled.value = timezone
  } catch {
    // Not saved this time (offline, or the browser keeps nothing): it is tried again the next time the dashboard opens.
  }
})

// ---------- Scan status for the top bar ----------
// The bar only says "we're scanning" while a scan of the selected site is really running.
// The list holds the selected website's scans only (see useScanList).
const { data: siteScans, loaded: scansLoaded, refresh: refreshScans } = useScanList()
// A scan older than this was stopped by the server, even if its row still says running.
const SCAN_WINDOW_MS = 30 * 60_000
const runningScan = computed(() => siteScans.value.find(s =>
  (s.status === 'queued' || s.status === 'running') && Date.now() - new Date(s.createdAt).getTime() < SCAN_WINDOW_MS))
const scanRunning = computed(() => !!runningScan.value)
// A full scan's length follows the plan's AI check; a quick refresh asks no AI assistants and is done in a minute or two.
const scanReadyIn = computed(() => runningScan.value?.level === 'lite' ? tx('a minute or two') : fullScanTime(account.value?.plan ?? 'starter', tx))
// The server's answer covers every scan the account ever ran; the recent list covers a scan that finished a moment ago.
const hasReport = computed(() =>
  !!sites.value.find(s => s.domain === selected.value)?.hasReport || siteScans.value.some(s => s.status === 'done'))
const path = computed(() => route.path.replace(/\/$/, '') || '/')
// Plan & billing and the switch to the new plans are about what the account pays, not about a website. An account
// that has a running plan and no website yet must still be able to change its plan, update its card or cancel there
// (found in the Stripe rehearsal of 30 December 2026: every tab showed the setup guide, so it could not).
const planPage = computed(() => path.value === '/app/billing' || path.value === '/app/switch')
// Brands open without a website too: a business that only sells on social media may have none.
// While the SEO parts are switched off no page is about a website, so every page opens without one.
const opensWithoutSite = computed(() => planPage.value || !SEO_FEATURES_LIVE || path.value === '/app/brands' || path.value.startsWith('/app/brands/') || path.value === '/app/campaigns' || path.value.startsWith('/app/campaigns/') || path.value === '/app/approvals' || path.value === '/app/calendar')
// The notice at the top of every page while a website's first scan is running: its pages have nothing to show
// until that scan is done (they never show example numbers), so this says when the report will be ready. Once a
// scan of the website has finished it does not show again. Until that website's scan list has loaded we can't tell,
// so it stays hidden. The setup guide on the Home page says the same thing itself.
const guide = useSetupGuide()
const guideOnPage = computed(() => guide.active.value && path.value === '/app')
const showScanNotice = computed(() =>
  !locked.value && scansLoaded.value && !hasReport.value && !guideOnPage.value && scanRunning.value)

let scanTimer: ReturnType<typeof setTimeout> | undefined
const pollScans = () => {
  clearTimeout(scanTimer)
  if (scanRunning.value) scanTimer = setTimeout(async () => { await refreshScans(); pollScans() }, 4000)
}
watch(scanRunning, () => pollScans())
// Starting a scan sends the user to the report page, so look again whenever they move around the app.
watch(() => route.fullPath, () => refreshScans())
onBeforeUnmount(() => clearTimeout(scanTimer))
const addSiteOpen = useState('addSiteOpen', () => false)

const activeHub = computed(() =>
  [...dashHubs].reverse().find(h => h.to === '/app' ? route.path === '/app' : route.path.startsWith(h.to)))

const daysLeft = computed(() => account.value
  ? Math.max(0, Math.ceil((new Date(account.value.periodEnd).getTime() - Date.now()) / 86400000))
  : 0)
const periodEndLabel = computed(() => account.value
  ? new Date(account.value.periodEnd).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' })
  : '')
const atSiteLimit = computed(() => !!account.value && sites.value.length >= account.value.siteLimit)

const initials = computed(() => (account.value?.name || '?').slice(0, 1).toUpperCase())

// ---------- Jump to a tool ----------
const query = ref('')
const searchInput = ref<HTMLInputElement>()
const results = computed(() => {
  const q = query.value.trim().toLowerCase()
  const all = shownHubs.filter(h => !closed(h)).flatMap(h => [
    { label: tx(h.label), sub: tx(h.blurb), to: h.to, icon: h.icon, tone: h.tone, locked: !!shutOf(h) },
    ...hubSections(h).map(s => ({ label: tx(s.label), sub: tx(h.label), to: `${h.to}#${s.id}`, icon: h.icon, tone: h.tone, locked: false }))
  ])
  return (q ? all.filter(r => `${r.label} ${r.sub}`.toLowerCase().includes(q)) : all.filter(r => !r.to.includes('#'))).slice(0, 8)
})
function go(to: string) {
  menu.value = null
  query.value = ''
  navigateTo(to)
}

const onKey = (e: KeyboardEvent) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !locked.value) {
    e.preventDefault()
    menu.value = 'search'
    searchInput.value?.focus()
  }
  if (e.key === 'Escape') {
    menu.value = null
    sidebarOpen.value = false
    addSiteOpen.value = false
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

watch(() => route.fullPath, () => {
  sidebarOpen.value = false
  menu.value = null
})

// ---------- The "Try me" bubble in the left menu ----------
// Most new customers run their scan and leave. A tab they tend to miss (`tryMe` in utils/dashboard.ts: Content) has
// a blinking "Try me" bubble, where "Coming soon" sits on a tab that is not open yet. It goes away the first time the
// person opens the tab, however they get there, and that is remembered in this browser. On another device it shows
// again, until the website has what the tab makes: a written article (see useFirstArticle).
const { hasArticle } = useFirstArticle()
const openedKey = (hub: string) => `postingexpress:tab-opened:${hub}:${account.value?.id ?? ''}`
/** Which of those tabs this person has opened. Null until the browser has been asked, so the bubble never shows for a moment to someone who has. */
const openedTabs = ref<Record<string, boolean> | null>(null)
onMounted(() => {
  const opened: Record<string, boolean> = {}
  try {
    for (const h of dashHubs) if (h.tryMe) opened[h.id] = localStorage.getItem(openedKey(h.id)) === '1'
  } catch {
    // The browser keeps nothing (a private window): the bubble shows until the tab is opened in this visit.
  }
  openedTabs.value = opened
  // Without a website every tab shows the setup guide, not the tab itself: that visit does not count as opening it,
  // so the bubble is still there once the website is added (also when it is added on that very page).
  watch([() => activeHub.value, () => sites.value.length > 0], ([h, hasSite]) => {
    if (!h?.tryMe || !hasSite || locked.value || openedTabs.value?.[h.id]) return
    openedTabs.value = { ...openedTabs.value, [h.id]: true }
    try { localStorage.setItem(openedKey(h.id), '1') } catch { /* private window */ }
  }, { immediate: true })
})
// It shows from the first login, before the account has a website: it is what a new person sees when the tour ends.
// Never on a tab the account cannot use (see `shutOf`): there is nothing to try behind a lock.
const tryMe = (h: DashHub) => !!h.tryMe && !locked.value && !shutOf(h) && !!openedTabs.value
  && !openedTabs.value[h.id] && !(h.id === 'content' && hasArticle.value)
/** On a phone the left menu is closed, so the menu button carries a dot while a bubble is waiting inside. */
const tryMeWaiting = computed(() => shownHubs.some(tryMe))

// ---------- The bell: the welcome guide ----------
// Three steps to a complete analysis and a fourth to the first article, each ticked from what is really so for this
// account and the selected website.
// Nothing in this menu is an example: a step stays open until it is done, and the red dot on the bell shows only
// while one is open. (Notices of real events, such as a finished scan, can be added to this menu later.)
// Released on 25 December 2026, so it carries the "Beta" label (see .cursor/rules/beta-before-new.mdc).
const { data: google, status: googleLoad, refresh: refreshGoogle } = useFetch<GoogleStatus>('/api/google/status', {
  key: 'welcome-google', server: false, lazy: true, immediate: SEO_FEATURES_LIVE && !locked.value,
  default: () => ({ configured: false, connected: false, email: null, searchConsole: false, analytics: false, business: false })
})
// Google's last answer. It stays while the same question is asked again (each time the bell opens), so a finished
// guide does not show "Checking…" for a moment; it is dropped when Google could not be asked.
const googleSeen = ref<GoogleStatus | null>(null)
watch([googleLoad, google], () => {
  if (googleLoad.value === 'success') googleSeen.value = google.value
  else if (googleLoad.value === 'error') googleSeen.value = null
}, { immediate: true })
interface WelcomeStep { id: 'site' | 'scan' | 'google' | 'article' | 'brand' | 'brain'; done: boolean | null; text: string; to?: string; action?: string }
// While the SEO parts are switched off, the guide is about the brand: add one, then say what it sells and how it speaks.
const brandList = useBrandList({ lazy: true, server: false, immediate: !SEO_FEATURES_LIVE && !locked.value })
const brandsReady = ref(false)
onMounted(() => { brandsReady.value = true })
const brandSteps = computed<WelcomeStep[]>(() => {
  // Only once the page is in the browser: the page itself may bring the list with it, and this bar is drawn before it.
  const list = brandsReady.value ? brandList.data.value?.brands.filter(b => !b.archivedAt) : undefined
  const next = list && nextBrand(list)
  return [
    { id: 'brand', done: list ? list.length > 0 : null, text: tx('Add your brand: a business, shop or product line you post for.'), to: '/app/brands', action: tx('Open Brands') },
    { id: 'brain', done: list ? list.length > 0 && !next : null, text: tx('Fill in its Brand Brain: what it sells, how it speaks and what it never says.'), to: next ? `/app/brands/${next.id}` : '/app/brands', action: tx('Open the Brand Brain') }
  ]
})
/**
 * `done` is null while we do not know yet (Google has not answered): the step is then neither ticked nor asked for.
 * A step of a module the account does not hold is left out: no scan without SEO & GEO Scan, no article without AI
 * Content.
 */
const welcomeSteps = computed(() => !SEO_FEATURES_LIVE ? brandSteps.value : ([
  { id: 'site', done: sites.value.length > 0, text: tx('Add your website, so we can read its pages.') },
  { id: 'scan', done: hasReport.value, text: tx('Run your first full scan to get your scores and your fix list.'), to: '/app', action: tx('Go to Home') },
  {
    id: 'google',
    done: googleSeen.value ? googleSeen.value.searchConsole && googleSeen.value.analytics : null,
    // Without SEO & GEO Scan there is no analysis: Google's numbers are shown on Traffic & Rivals.
    text: noScan.value
      ? tx('Connect Google Search Console and Google Analytics 4, so {tab} shows your real visitor numbers.', { tab: tx('Traffic & Rivals') })
      : tx('Connect Google Search Console and Google Analytics 4, so your analysis uses your real visitor numbers.'),
    to: '/app/apps#connected',
    action: tx('Open Integrations')
  },
  // What most people leave without trying. Ticked once the selected website has a written article.
  {
    id: 'article',
    done: hasArticle.value,
    text: tx('Write your first article, so Google and the AI assistants have something new to find.'),
    to: '/app/content#write',
    action: tx('Open Content')
  }
] as WelcomeStep[])
  .filter(s => !(s.id === 'scan' && noScan.value) && !(s.id === 'article' && noContent.value)))
/** What the steps are for, said above them: it names only what this account's steps lead to. */
const welcomeIntro = computed(() => !SEO_FEATURES_LIVE ? tx('Two steps, so every post sounds like your brand and says only what is true.')
  : noScan.value ? tx('Three steps get your website ready, and your first article written.')
  : noContent.value ? tx('Three steps give you the most accurate SEO and GEO analysis.')
    : tx('Four steps give you the most accurate SEO and GEO analysis, and your first article.'))
/**
 * The parts of a page the left menu links to. A page with nothing to show yet has no parts to jump to: Google Search
 * and AI Visibility before the website's first finished scan, Traffic before Google is connected. The open page also
 * says so itself (DashPageHeader's `bare`), which covers what only the page knows: Google is connected, but has
 * nothing for this website.
 */
const bareHubs = useState<Record<string, boolean>>('dashBareHubs', () => ({}))
const hubSections = (h: DashHub) => {
  if (bareHubs.value[h.id] || shutOf(h)) return []
  if ((h.id === 'seo' || h.id === 'ai') && !hasReport.value) return []
  if (h.id === 'traffic' && googleSeen.value && !googleSeen.value.searchConsole && !googleSeen.value.analytics) return []
  return h.sections
}
const welcomeOpen = computed(() => welcomeSteps.value.some(s => s.done === false))
const welcomeDone = computed(() => welcomeSteps.value.every(s => s.done === true))
function openBell() {
  toggle('bell')
  // Google may have been connected or disconnected on another page since this was last asked.
  if (menu.value !== 'bell') return
  if (SEO_FEATURES_LIVE) refreshGoogle()
  else brandList.refresh()
}
</script>

<template>
  <div class="min-h-screen bg-background font-sans antialiased">
    <!-- Sidebar -->
    <div v-if="sidebarOpen" class="fixed inset-0 z-40 bg-zinc-900/30 lg:hidden" @click="sidebarOpen = false" />
    <aside
      class="fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-border bg-white transition-transform lg:z-40 lg:w-64 lg:translate-x-0"
      :class="sidebarOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <div class="flex items-center justify-between px-5 pb-3 pt-5">
        <NuxtLink :to="locked ? '/app/billing' : '/app'" class="flex items-center gap-2">
          <LogoWord class="text-xl" />
        </NuxtLink>
        <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted lg:hidden" :aria-label="tx('Close menu')" @click="sidebarOpen = false"><AppIcon name="x" class="h-4 w-4" /></button>
      </div>

      <!-- Site switcher -->
      <div v-if="SEO_FEATURES_LIVE && !locked" class="relative px-3">
        <button type="button" class="flex w-full items-center gap-2.5 rounded-2xl border border-border bg-cream/60 p-2.5 text-left transition hover:border-primary/40" :aria-expanded="menu === 'site'" @click="toggle('site')">
          <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-500 text-sm font-extrabold uppercase text-white">{{ selected.slice(0, 1) || '+' }}</span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm font-bold">{{ selected || tx('Add your website') }}</span>
            <span class="flex items-center gap-1 text-[11px] font-semibold" :class="autopilot ? 'text-emerald-600' : 'text-muted-foreground'">
              <span class="h-1.5 w-1.5 rounded-full" :class="autopilot ? 'bg-emerald-500' : 'bg-zinc-400'" />{{ autopilot ? tx('Autopilot on') : tx('Autopilot paused') }}
            </span>
          </span>
          <AppIcon name="chevron" class="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
        <Transition name="fade">
          <div v-if="menu === 'site'" class="absolute inset-x-3 top-full z-50 mt-1.5 rounded-2xl border border-border bg-white p-1.5 shadow-soft">
            <p class="flex justify-between px-3 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {{ tx('Your websites') }}<span>{{ sites.length }} / {{ account?.siteLimit }}</span>
            </p>
            <button v-for="s in sites" :key="s.id" type="button" class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-semibold hover:bg-secondary" @click="menu = null; choose(s.domain)">
              <span class="truncate">{{ s.domain }}</span>
              <!-- A plan the account holds does not work on this website: a lock, so the list does not promise it. -->
              <span v-if="offAPlan(s)" class="ml-auto mr-1.5 shrink-0 text-muted-foreground" :title="tx('One of your plans does not work on this website. Choose the websites of each plan in Plan & billing.')"><AppIcon name="lock" class="h-3.5 w-3.5" /><span class="sr-only">{{ tx('One of your plans does not work on this website. Choose the websites of each plan in Plan & billing.') }}</span></span>
              <AppIcon v-if="s.domain === selected" name="check" class="h-4 w-4 text-primary" />
            </button>
            <button v-if="can('sites.add')" type="button" class="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-border px-3 py-2 text-left text-sm font-bold text-primary hover:bg-secondary" @click="addSiteOpen = true; menu = null">
              <AppIcon name="plus" class="h-4 w-4" />{{ tx('Add a website') }}
            </button>
          </div>
        </Transition>
      </div>

      <nav class="mt-3 flex-1 overflow-y-auto px-3 pb-4" :aria-label="tx('Dashboard')">
        <div v-for="g in shownGroups" :key="g.label" class="mt-3 first:mt-1">
          <p class="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/80">{{ tx(g.label) }}</p>
          <div v-for="h in g.hubs" :key="h.id">
            <div
              v-if="closed(h)"
              class="flex cursor-not-allowed items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-semibold text-muted-foreground/70"
              aria-disabled="true"
              :title="tx('Coming soon')"
            >
              <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-muted/70"><AppIcon :name="h.icon" class="h-3.5 w-3.5" /></span>
              {{ tx(h.label) }}
              <span class="ml-auto rounded-full bg-amber-100/70 px-1.5 py-px text-[9px] font-semibold text-amber-800/70">{{ tx('Coming soon') }}</span>
            </div>
            <div
              v-else-if="locked"
              class="flex cursor-not-allowed items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-semibold text-muted-foreground/70"
              aria-disabled="true"
              :title="SEO_FEATURES_LIVE ? tx('Start your 7-day free trial to open your dashboard.') : tx('Your dashboard opens when your plan starts.')"
            >
              <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-muted/70"><AppIcon :name="h.icon" class="h-3.5 w-3.5" /></span>
              {{ tx(h.label) }}
              <AppIcon name="lock" class="ml-auto h-3.5 w-3.5" />
            </div>
            <NuxtLink
              v-else
              :to="h.to"
              :data-tour="shutOf(h) ? undefined : h.tour"
              :title="shutTitle(h)"
              class="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-semibold transition"
              :class="activeHub?.id === h.id ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'"
            >
              <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg transition" :class="activeHub?.id === h.id ? h.tone : 'bg-muted/70'"><AppIcon :name="h.icon" class="h-3.5 w-3.5" /></span>
              {{ tx(h.label) }}
              <!-- A module the account does not hold (see `lockOf` above): a lock, and the tab still opens. The first-login
                   tour does not point at it (no `data-tour`), so it never explains a tab the person cannot use. -->
              <span v-if="lockOf(h)" class="ml-auto shrink-0"><AppIcon name="lock" class="h-3.5 w-3.5" /><span class="sr-only">{{ tx('Locked') }}</span></span>
              <!-- A plan the account holds, shut on this website or for this person (see `shutOf` above): the same lock. -->
              <span v-else-if="shutOf(h)" class="ml-auto shrink-0" :data-tab-shut="shutOf(h)!.reason"><AppIcon name="lock" class="h-3.5 w-3.5" /><span class="sr-only">{{ tx('Locked') }}</span></span>
              <!-- Not released: open on this account only (see `closed` above), with the bubble customers see. -->
              <span v-if="h.soon" class="shrink-0 rounded-full bg-amber-100 px-1.5 py-px text-[9px] font-semibold text-amber-800" :class="shutOf(h) ? '' : 'ml-auto'">{{ tx('Coming soon') }}</span>
              <template v-else>
                <span v-if="tryMe(h)" class="try-me ml-auto shrink-0 rounded-full bg-primary px-1.5 py-px text-[9px] font-bold text-white">{{ tx('Try me') }}</span>
                <!-- Just released (`beta` in utils/dashboard.ts): "Beta", where "Coming soon" sat before the tab was open. -->
                <span v-if="h.beta" class="shrink-0 rounded-full bg-emerald-100 px-1.5 py-px text-[9px] font-bold text-emerald-700" :class="tryMe(h) || shutOf(h) ? '' : 'ml-auto'">{{ tx('Beta') }}</span>
              </template>
            </NuxtLink>
            <div v-if="activeHub?.id === h.id && hubSections(h).length" class="mb-1 ml-[1.35rem] mt-0.5 border-l border-border pl-3">
              <a v-for="s in hubSections(h)" :key="s.id" :href="`#${s.id}`" class="block rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-muted-foreground hover:bg-muted/70 hover:text-foreground">{{ tx(s.label) }}</a>
            </div>
          </div>
        </div>
      </nav>

      <div class="border-t border-border p-3">
        <div v-if="locked && account" class="rounded-2xl border border-border bg-cream/60 p-4">
          <p class="flex items-center gap-1.5 text-xs font-bold">
            <span class="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] text-zinc-700">{{ tx('No plan') }}</span>
            <span v-if="account.access === 'expired'" class="text-rose-600">{{ tx('Expired') }}</span>
          </p>
          <p class="mt-2 text-xs text-muted-foreground">{{ !SEO_FEATURES_LIVE ? tx('Your dashboard opens when your plan starts.') : account.access === 'expired' ? tx('Renew your plan to open your dashboard again.') : tx('Start your 7-day free trial to open your dashboard.') }}</p>
          <NuxtLink v-if="can('billing.view')" to="/app/billing" class="mt-3 inline-flex min-h-8 flex-col justify-center rounded-2xl bg-primary px-3.5 py-1.5 text-white">
            <span class="text-xs font-bold">{{ !SEO_FEATURES_LIVE ? tx('Plan & billing') : account.access === 'expired' ? tx('Renew my plan') : tx('Start 7-day free trial') }}</span>
            <TrialCancelLine v-if="SEO_FEATURES_LIVE && account.access !== 'expired'" class="mt-0.5" />
          </NuxtLink>
        </div>
        <div v-else-if="account?.status === 'trialing'" class="rounded-2xl bg-gradient-to-br from-primary to-violet-500 p-4 text-white">
          <!-- An account sold in separate plans is told what it holds ("AI Content Growth"), not only its largest size. -->
          <p class="text-xs font-bold text-white/80">{{ account.billingModel === 'modules' ? tx('{plans} · free trial', { plans: heldPlanName(account) }) : tx('{plan} plan · free trial', { plan: account.planName }) }}</p>
          <p class="mt-0.5 font-extrabold">{{ tx('{days} days left', { days: daysLeft }) }}</p>
          <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25"><div class="h-full rounded-full bg-amber-300" :style="{ width: `${Math.min(100, (7 - daysLeft) / 7 * 100)}%` }" /></div>
          <NuxtLink v-if="can('billing.view')" to="/app/billing" class="mt-3 inline-flex h-8 items-center rounded-full bg-white px-3.5 text-xs font-bold text-primary">{{ account.cancelAtPeriodEnd ? tx('Keep my plan') : tx('Plan & billing') }}</NuxtLink>
        </div>
        <div v-else-if="account" class="rounded-2xl border border-border bg-cream/60 p-4">
          <p class="flex items-center gap-1.5 text-xs font-bold">
            <span class="rounded-full bg-primary px-2 py-0.5 text-[10px] text-white">{{ account.planName }}</span>
            <span :class="account.status === 'active' && !account.cancelAtPeriodEnd ? 'text-emerald-600' : 'text-rose-600'">{{ account.status === 'active' ? (account.cancelAtPeriodEnd ? tx('Canceling') : tx('Active')) : account.status === 'past_due' ? tx('Payment failed') : tx('Canceled') }}</span>
          </p>
          <p class="mt-2 text-xs text-muted-foreground">{{ !SEO_FEATURES_LIVE ? (account.status === 'active' && !account.cancelAtPeriodEnd ? tx('Renews on {date}', { date: periodEndLabel }) : tx('Ends on {date}', { date: periodEndLabel })) : account.status === 'active' && !account.cancelAtPeriodEnd ? tx('{count} of {limit} websites · renews {date}', { count: sites.length, limit: account.siteLimit, date: periodEndLabel }) : tx('{count} of {limit} websites · ends {date}', { count: sites.length, limit: account.siteLimit, date: periodEndLabel }) }}</p>
          <NuxtLink v-if="can('billing.view')" to="/app/billing" class="mt-2 inline-flex text-xs font-bold text-primary hover:underline">{{ tx('Manage plan') }}</NuxtLink>
        </div>
      </div>
    </aside>

    <!-- Main -->
    <div class="lg:pl-64">
      <LazyBillingBanner v-if="account?.access === 'grace'" />
      <div v-if="menu" class="fixed inset-0 z-30" @click="menu = null" />

      <header class="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur">
        <div class="flex h-16 items-center gap-3 px-4 sm:px-6">
          <button type="button" class="relative grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border bg-white lg:hidden" :aria-label="tx('Open menu')" @click="sidebarOpen = true">
            <AppIcon name="menu" class="h-5 w-5" /><span v-if="tryMeWaiting" class="try-me absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
          </button>

          <div v-if="!locked" class="relative z-40 max-w-md flex-1">
            <div class="flex h-10 items-center gap-2 rounded-full border border-border bg-white px-3.5 focus-within:border-primary">
              <AppIcon name="search" class="h-4 w-4 shrink-0 text-muted-foreground" />
              <input ref="searchInput" v-model="query" type="search" :placeholder="tx('Jump to a tool…')" :aria-label="tx('Jump to a tool')" class="h-full w-full min-w-0 bg-transparent text-sm outline-none" @focus="menu = 'search'" @keydown.enter="results[0] && go(results[0].to)" />
              <kbd class="hidden shrink-0 rounded-md border border-border bg-muted px-1.5 text-[10px] font-bold text-muted-foreground sm:block">Ctrl K</kbd>
            </div>
            <Transition name="fade">
              <ul v-if="menu === 'search'" class="absolute inset-x-0 top-full mt-1.5 max-h-96 overflow-y-auto rounded-2xl border border-border bg-white p-1.5 shadow-soft">
                <li v-for="r in results" :key="r.to">
                  <button type="button" class="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-secondary" @click="go(r.to)">
                    <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg" :class="r.tone"><AppIcon :name="r.icon" class="h-4 w-4" /></span>
                    <span class="min-w-0"><span class="block truncate text-sm font-bold">{{ r.label }}</span><span class="block truncate text-xs text-muted-foreground">{{ r.sub }}</span></span>
                    <span v-if="r.locked" class="ml-auto shrink-0 text-muted-foreground"><AppIcon name="lock" class="h-3.5 w-3.5" /><span class="sr-only">{{ tx('Locked') }}</span></span>
                  </button>
                </li>
                <li v-if="!results.length" class="px-3 py-4 text-center text-sm text-muted-foreground">{{ tx('No tools match "{query}"', { query }) }}</li>
              </ul>
            </Transition>
          </div>

          <div class="ml-auto flex items-center gap-2">
            <div v-if="SEO_FEATURES_LIVE && currentSite && !locked" class="relative hidden sm:block">
              <button
                type="button"
                class="inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-60"
                :class="autopilot ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-border bg-white text-muted-foreground'"
                :aria-pressed="autopilot"
                :disabled="autopilotBusy || !can('autopilot.toggle')"
                :title="can('autopilot.toggle') ? autopilotTitle : tx('Ask the account owner to change Autopilot')"
                @click="toggleAutopilot"
              >
                <span class="relative h-4 w-7 rounded-full transition" :class="autopilot ? 'bg-emerald-500' : 'bg-zinc-300'"><span class="absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all" :class="autopilot ? 'left-3.5' : 'left-0.5'" /></span>
                {{ tx('Autopilot') }}
              </button>
              <p v-if="autopilotError" role="alert" class="absolute right-0 top-full z-50 mt-1.5 w-64 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 shadow-soft">{{ autopilotError }}</p>
            </div>

            <div v-if="!locked" class="relative z-40">
              <button type="button" data-tour="bell" class="relative grid h-10 w-10 place-items-center rounded-full border border-border bg-white hover:bg-muted" :aria-label="tx('Notifications')" :aria-expanded="menu === 'bell'" @click="openBell">
                <AppIcon name="bell" class="h-4 w-4" /><span v-if="welcomeOpen" class="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
              </button>
              <Transition name="fade">
                <div v-if="menu === 'bell'" class="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-white p-2 shadow-soft">
                  <p class="flex items-center gap-2 px-2.5 pb-1 pt-1 text-sm font-extrabold">
                    {{ welcomeDone ? tx('Notifications') : tx('Welcome to PostingExpress.ai') }}
                    <span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span>
                  </p>
                  <p v-if="welcomeDone" class="px-2.5 pb-2 text-sm text-muted-foreground">{{ tx('You\'re all set. Nothing new right now.') }}</p>
                  <template v-else>
                    <p class="px-2.5 pb-1 text-xs text-muted-foreground">{{ welcomeIntro }}</p>
                    <ol>
                      <li v-for="(s, i) in welcomeSteps" :key="s.id" class="flex gap-3 rounded-xl p-2.5">
                        <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold" :class="s.done ? 'bg-emerald-100 text-emerald-700' : 'bg-secondary text-primary'">
                          <AppIcon v-if="s.done" name="check" class="h-3.5 w-3.5" /><template v-else>{{ i + 1 }}</template>
                        </span>
                        <div class="min-w-0">
                          <p class="text-sm leading-snug" :class="s.done && 'text-muted-foreground'">{{ s.text }}</p>
                          <p v-if="s.done" class="mt-0.5 text-xs font-bold text-emerald-700">{{ tx('Done') }}</p>
                          <p v-else-if="s.done === null" class="mt-0.5 text-xs text-muted-foreground">{{ tx('Checking…') }}</p>
                          <button v-else-if="s.id === 'site'" v-show="can('sites.add')" type="button" class="mt-0.5 text-xs font-bold text-primary hover:underline" @click="addSiteOpen = true; menu = null">{{ tx('Add a website') }}</button>
                          <NuxtLink v-else-if="s.to" :to="s.to" class="mt-0.5 inline-flex text-xs font-bold text-primary hover:underline" @click="menu = null">{{ s.action }}</NuxtLink>
                        </div>
                      </li>
                    </ol>
                  </template>
                </div>
              </Transition>
            </div>

            <div class="relative z-40">
              <button type="button" class="grid h-10 w-10 place-items-center rounded-full bg-primary text-sm font-extrabold text-white" :aria-label="tx('Account menu')" :aria-expanded="menu === 'user'" @click="toggle('user')">{{ initials }}</button>
              <Transition name="fade">
                <div v-if="menu === 'user'" class="absolute right-0 mt-2 w-64 rounded-2xl border border-border bg-white p-1.5 shadow-soft">
                  <div class="border-b border-border px-3 pb-2.5 pt-2">
                    <p class="flex items-center gap-2 font-bold">{{ account?.name }}<span class="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-primary">{{ account?.planName }}</span></p>
                    <p class="truncate text-xs text-muted-foreground">{{ account?.email }}</p>
                  </div>
                  <NuxtLink v-if="!locked" to="/app/settings" class="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-secondary"><AppIcon name="settings" class="h-4 w-4 text-muted-foreground" />{{ tx('Settings') }}</NuxtLink>
                  <NuxtLink v-if="can('billing.view')" to="/app/billing" class="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-secondary"><AppIcon name="card" class="h-4 w-4 text-muted-foreground" />{{ tx('Plan & billing') }}</NuxtLink>
                  <NuxtLink v-if="!locked" to="/app/review" class="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-secondary"><AppIcon name="star" class="h-4 w-4 text-muted-foreground" />{{ tx('Write a review') }}</NuxtLink>
                  <!-- The language the dashboard is shown in. -->
                  <div v-if="uiLanguageChoices.length > 1" class="flex items-center gap-2.5 px-3 py-1.5"><AppIcon name="globe" class="h-4 w-4 shrink-0 text-muted-foreground" /><UiLanguageSelect class="h-9 min-w-0 flex-1" /></div>
                  <NuxtLinkLocale to="/contact" class="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-secondary"><AppIcon name="chat" class="h-4 w-4 text-muted-foreground" />{{ tx('Help & support') }}</NuxtLinkLocale>
                  <button type="button" class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-rose-600 hover:bg-rose-50" @click="auth.logout()"><AppIcon name="logout" class="h-4 w-4" />{{ tx('Log out') }}</button>
                </div>
              </Transition>
            </div>
          </div>
        </div>
      </header>

      <main class="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <!-- No website yet (a new account, or the last website was removed): the setup guide, step by step.
             Not on the pages that open without a website (`opensWithoutSite`): the plan, and Brands. -->
        <template v-if="!sites.length && !locked && !opensWithoutSite">
          <DashTrialWelcome />
          <DashSetupGuide />
        </template>
        <template v-else>
        <!-- A website was just added and a plan the account holds had no room for it. A heads-up, not a failure:
             the website is added. It stays until it is closed, so it is still there when the "Add a website" box shuts. -->
        <div v-if="notCoveredNotice && !locked" role="status" class="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-not-covered-notice>
          <AppIcon name="lock" class="mt-0.5 h-4 w-4 shrink-0" />
          <div class="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <p class="font-bold">{{ tx('{domain} is added.', { domain: notCoveredNotice.domain }) }}</p>
            <p v-for="p in notCoveredNotice.plans" :key="p" class="mt-1">{{ tx('{plan} does not work on it yet, because that plan has no room for another website.', { plan: MODULES[p].name }) }}</p>
            <PageText v-if="can('billing.plan')" tag="p" class="mt-1" :text="tx('[Choose the websites each plan works on](/app/billing#plan-websites) in Plan & billing, or move that plan up a size.')" />
            <p v-else class="mt-1">{{ tx('Ask the account owner to choose the websites each plan works on, or to move that plan up a size.') }}</p>
          </div>
          <button type="button" class="grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-amber-100" :aria-label="tx('Close')" @click="notCoveredNotice = null"><AppIcon name="x" class="h-4 w-4" /></button>
        </div>
        <div v-if="showScanNotice" class="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AppIcon name="clock" class="mt-0.5 h-4 w-4 shrink-0" />
          <TextParts tag="p" class="min-w-0 flex-1 [overflow-wrap:anywhere]" :text="tx('We\'re scanning {site} now. Your report will be ready in {time}.')"><template #site><b class="break-all">{{ selected }}</b></template><template #time><b>{{ scanReadyIn }}</b></template></TextParts>
        </div>
        <!-- Choosing another website starts the page again from nothing, so whatever was loaded, typed or picked
             for the last website is gone and every part of the page is about the new one. -->
        <div :key="view"><slot /></div>
        </template>
      </main>
    </div>

    <DashFixPackPanel v-if="SEO_FEATURES_LIVE && sites.length && !locked" />
    <!-- The first-login tour. Plan & billing is where a new account starts its trial, so the tour waits for the next page.
         Its steps explain the SEO tabs, so it waits until there is a social dashboard to walk through. -->
    <DashTour v-model:sidebar="sidebarOpen" :ready="SEO_FEATURES_LIVE && !locked && path !== '/app/billing'" />
    <!-- Every "Subscribe" button of a free trial opens this box. Nothing is charged before its own button is pressed. -->
    <DashSubscribeDialog />

    <!-- Add a website: the same form as step 1 of the setup guide, so every website is asked where its business is. -->
    <Transition name="fade">
      <div v-if="SEO_FEATURES_LIVE && addSiteOpen && !locked" class="fixed inset-0 z-[60] overflow-y-auto bg-zinc-900/30 p-4" role="dialog" aria-modal="true" aria-labelledby="add-site-title" @click.self="addSiteOpen = false">
        <div class="mx-auto my-6 w-full max-w-md rounded-3xl bg-white p-6 shadow-pop sm:p-7">
          <div class="flex items-start justify-between">
            <span class="grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="globe" class="h-5 w-5" /></span>
            <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" @click="addSiteOpen = false"><AppIcon name="x" class="h-4 w-4" /></button>
          </div>
          <h2 id="add-site-title" class="mt-4 text-xl font-extrabold">{{ tx('Add a website') }}</h2>
          <p class="mt-1 text-sm text-muted-foreground">{{ tx('Tell us its address and where the business is. Every scan of this website uses your answers, so we only ask once.') }}</p>
          <TextParts v-if="atSiteLimit" tag="p" class="mt-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900" :text="tx('You\'re using all {limit} websites on your {plan} plan. {link} to add more.', { limit: account?.siteLimit ?? '', plan: account?.planName ?? '' })">
            <template #link><NuxtLink :to="can('billing.plan') ? '/app/billing' : localePath('/pricing')" class="font-bold underline">{{ tx('Upgrade') }}</NuxtLink></template>
          </TextParts>
          <DashWebsiteForm class="mt-5" :disabled="atSiteLimit" @added="addSiteOpen = false" />
        </div>
      </div>
    </Transition>
  </div>
</template>
