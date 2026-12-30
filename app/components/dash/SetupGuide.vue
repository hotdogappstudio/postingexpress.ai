<script setup lang="ts">
// The first-time setup guide: one numbered box per step, in the order a new customer needs them.
//   1. Add the website, with where the company or store is and where it serves customers (asked here once, so no
//      scan has to ask).
//   2. Connect Google Search Console.   3. Connect Google Analytics 4.   4. Connect the blog (optional).
//   5. Run the first scan, which fills the dashboard.
// Shown instead of the dashboard while the account has no website (layouts/app.vue), and on the Home page for the
// website added here until its first scan starts or the customer skips the rest (see useSetupGuide).
// Only step 1 is required. The Home page starts the scan itself, so this component only asks for it (`scan`).
defineProps<{ busy?: boolean; error?: string }>()
const emit = defineEmits<{ scan: [] }>()
/** A message from the trip to Google's sign-in page, e.g. "Google Search Console is connected." */
const notice = defineModel<string>('notice', { default: '' })

const { account, sites } = useAuth()
const { selected } = useCurrentSite()
const { can } = useCan()
const guide = useSetupGuide()

const site = computed(() => sites.value.find(s => s.domain === selected.value) ?? null)
const domain = computed(() => site.value?.domain ?? '')
// A step of a module the account does not hold is left out: the blog is AI Content's, the first scan is SEO & GEO
// Scan's. An account that holds both (every plan sold before the modules does) has all five steps, as before.
const noScan = computed(() => account.value?.modules.scan === null)
const noContent = computed(() => account.value?.modules.content === null)

// ---------- Step 1: the website and where the business is ----------
const { data: place, status: placeStatus } = useAsyncData(
  'setup-guide-place',
  () => domain.value
    ? $fetch<ContentSetup>('/api/content-setup', { query: { domain: domain.value } }).then(s => s.business)
    : Promise.resolve(null),
  { watch: [domain], server: false, lazy: true, default: () => null }
)
/** The website is added but we were never told where the business is (it was added before this guide asked). */
const placeMissing = computed(() => !!site.value && placeStatus.value === 'success' && !place.value?.country)
const canEditPlace = computed(() => can('sites.add') || can('sites.scan'))
const editPlace = ref(false)
function placeSaved(saved: BusinessInfo) {
  place.value = saved
  editPlace.value = false
}

// ---------- Steps 2 and 3: Google (Search Console and Analytics share one connection) ----------
const { data: google, status: googleLoad } = useFetch<GoogleStatus>('/api/google/status', {
  default: () => ({ configured: false, connected: false, email: null, searchConsole: false, analytics: false, business: false })
})
const googleChecking = computed(() => googleLoad.value === 'idle' || googleLoad.value === 'pending')
const canConnect = computed(() => !googleChecking.value && google.value.configured && can('integrations.connect'))
const connecting = ref(false)
const connect = () => { connecting.value = true; connectGoogle('/app') }

// ---------- Step 4: the blog, where articles are published ----------
const { data: blog } = useAsyncData(
  'setup-guide-blog',
  () => domain.value && !noContent.value
    ? $fetch<{ connection: BlogConnection | null }>('/api/connections', { query: { domain: domain.value } }).then(r => r.connection).catch(() => null)
    : Promise.resolve(null),
  { watch: [domain], server: false, lazy: true, default: () => null }
)
const blogName = computed(() => blog.value ? BLOG_PLATFORM_NAMES[blog.value.platform] : '')

// ---------- Step 5: the first scan ----------
const { data: usage } = useFetch<ScanUsage>('/api/scans/usage')
const fullScansLeft = computed(() => usage.value?.main ? usage.value.main.limit - usage.value.main.used : 0)
const { data: scans } = useScanList()
const siteScans = computed(() => scans.value.filter(s => s.domain === domain.value))
/** A website that was removed and added again keeps its earlier reports, so there is nothing to wait for. */
const hasReport = computed(() => !!site.value?.hasReport || siteScans.value.some(s => s.status === 'done'))
/** A scan started from another page while the guide was still open. One older than half an hour was stopped by the server. */
const running = computed(() => siteScans.value.find(s =>
  (s.status === 'queued' || s.status === 'running') && Date.now() - new Date(s.createdAt).getTime() < 30 * 60_000) ?? null)

/** The step to do next. Google is skipped when this person cannot connect it. */
const next = computed(() => {
  if (!site.value || placeMissing.value) return 'site'
  if (canConnect.value && !google.value.searchConsole) return 'search'
  if (canConnect.value && !google.value.analytics) return 'analytics'
  return 'scan'
})
const TOTAL = computed(() => 5 - (noScan.value ? 1 : 0) - (noContent.value ? 1 : 0))
/** The number on the first-scan step: the blog step before it is only there with AI Content. */
const scanStep = computed(() => noContent.value ? 4 : 5)
// Nothing counts as done before there is a website, even if Google was connected for an earlier one.
const doneCount = computed(() => site.value
  ? [!placeMissing.value, google.value.searchConsole, google.value.analytics, !noContent.value && !!blog.value, !noScan.value && hasReport.value].filter(Boolean).length
  : 0)

const button = 'inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-bold disabled:opacity-60'
const primary = `${button} bg-primary text-white shadow-pop hover:brightness-110`
const quiet = `${button} border border-border bg-white hover:bg-muted`
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <p class="text-sm font-semibold text-muted-foreground">{{ account?.name ? tx('Welcome, {name}', { name: account.name }) : tx('Welcome') }}</p>
    <h1 class="mt-1 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">{{ tx('Let\'s set up your website') }}</h1>
    <p class="mt-2 text-base text-muted-foreground">
      {{ tx('A few short steps, about two minutes. Only the first one is needed; you can connect the rest later from Integrations.') }}
    </p>
    <div class="mt-4 flex items-center gap-3" role="progressbar" :aria-label="tx('Setup progress')" aria-valuemin="0" :aria-valuemax="TOTAL" :aria-valuenow="doneCount">
      <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-primary transition-all" :style="{ width: `${doneCount / TOTAL * 100}%` }" /></div>
      <p class="shrink-0 text-xs font-bold text-muted-foreground">{{ tx('{done} of {total} done', { done: doneCount, total: TOTAL }) }}</p>
    </div>

    <p v-if="notice" role="status" class="mt-5 flex items-center justify-between gap-3 rounded-xl bg-secondary px-4 py-3 text-sm font-semibold text-secondary-foreground">
      {{ notice }}
      <button type="button" class="shrink-0 text-xs font-bold text-primary hover:underline" @click="notice = ''">{{ tx('Dismiss') }}</button>
    </p>

    <ol class="mt-6 space-y-4">
      <!-- 1. Website, location and service area -->
      <DashSetupStep :n="1" :title="site ? tx('Your website') : tx('Add your website')" :state="!site ? 'active' : placeMissing ? 'warn' : 'done'">
        <template v-if="site && canEditPlace && !editPlace" #action>
          <button type="button" :class="placeMissing ? primary : quiet" @click="editPlace = true">{{ placeMissing ? tx('Add location') : tx('Change location') }}</button>
        </template>
        <template v-if="!site">
          {{ tx('Tell us which website to grow, where your company or store is, and where you serve customers.') }}
          <template v-if="!noScan">{{ tx('We use it for your Google keyword numbers and for the questions we ask the AI assistants.') }}</template>
        </template>
        <template v-else>
          <b class="break-all text-foreground">{{ site.domain }}</b>
          <template v-if="place?.country"> · {{ tx('located in {place}', { place: place.location || countryLabel(place.country) }) }}<template v-if="typedServiceArea(place)"> · {{ tx('serving {area}', { area: place.serviceArea }) }}</template></template>
          <template v-else-if="placeMissing"> · {{ noScan ? tx('We don\'t know where this business is yet. Add it so your articles are written for the right country.') : tx('We don\'t know where this business is yet. Add it so your scans look at the right country.') }}</template>
        </template>
        <template #body>
          <DashWebsiteForm v-if="!site && can('sites.add')" class="mt-5" />
          <p v-else-if="!site" class="mt-3 text-sm font-semibold text-muted-foreground">{{ tx('Ask the account owner to add a website, or to allow you to.') }}</p>
          <DashWebsiteForm v-else-if="editPlace" class="mt-5" :site="site" @saved="placeSaved" @cancel="editPlace = false" />
        </template>
      </DashSetupStep>

      <!-- 2 and 3. Google -->
      <template v-if="site">
        <DashSetupGoogleStep service="search" :n="2" :next="next === 'search'" :domain="domain" :google="google" :checking="googleChecking" :busy="connecting" @connect="connect" />
        <DashSetupGoogleStep service="analytics" :n="3" :next="next === 'analytics'" :domain="domain" :google="google" :checking="googleChecking" :busy="connecting" @connect="connect" />
      </template>
      <template v-else>
        <DashSetupStep :n="2" :title="tx('Connect Google Search Console')" state="locked">{{ tx('See how many people really visit your website from Google, and what they searched for.') }}</DashSetupStep>
        <DashSetupStep :n="3" :title="tx('Connect Google Analytics 4')" state="locked">{{ tx('See every visit to your website, where it came from, and how many came from AI assistants.') }}</DashSetupStep>
      </template>

      <!-- 4. Blog (AI Content) -->
      <DashSetupStep v-if="!noContent" :n="4" :title="tx('Connect your blog')" :state="!site ? 'locked' : blog ? 'done' : 'todo'" optional>
        <template v-if="site && !blog && can('integrations.connect')" #action>
          <NuxtLink to="/app/apps#blog" :class="quiet"><AppIcon name="link" class="h-4 w-4" />{{ tx('Connect my blog') }}</NuxtLink>
        </template>
        <template v-if="blog">{{ tx('{platform} is connected ({url}). New articles can be published straight to your blog.', { platform: blogName, url: blog.siteUrl }) }}</template>
        <template v-else>
          {{ tx('Let the articles we write publish straight to your blog.') }} {{ blogPlatformsSentence(undefined, tx) }}
          <template v-if="site">{{ tx('This opens Integrations. Come back to Home afterwards to finish.') }}</template>
        </template>
      </DashSetupStep>

      <!-- 5. First scan (SEO & GEO Scan) -->
      <DashSetupStep v-if="!noScan" :n="scanStep" :title="hasReport ? tx('Your dashboard is ready') : tx('Run your first scan')" :state="!site ? 'locked' : hasReport ? 'done' : next === 'scan' ? 'active' : 'todo'">
        <template v-if="site" #action>
          <button v-if="hasReport" type="button" :class="primary" @click="guide.finish()">{{ tx('Open my dashboard') }}<AppIcon name="arrow" class="h-4 w-4" /></button>
          <NuxtLink v-else-if="running" :to="`/app/report/${running.id}`" :class="primary" @click="guide.finish()">{{ tx('See progress') }}<AppIcon name="arrow" class="h-4 w-4" /></NuxtLink>
          <template v-else-if="can('sites.scan') && usage">
            <NuxtLink v-if="!usage.allowed" to="/app/billing" :class="primary">{{ tx('Choose a plan') }}</NuxtLink>
            <NuxtLink v-else-if="usage.prescan && fullScansLeft <= 0" to="/app/billing" :class="primary">{{ tx('See plans') }}</NuxtLink>
            <button v-else type="button" :disabled="busy" :class="next === 'scan' ? primary : quiet" @click="emit('scan')">
              <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2" :class="next === 'scan' ? 'border-white/40 border-t-white' : 'border-primary/30 border-t-primary'" />
              <AppIcon v-else name="refresh" class="h-4 w-4" />
              {{ busy ? tx('Starting…') : tx('Run my full scan') }}
            </button>
          </template>
        </template>
        <template v-if="!site">{{ tx('We read your website and fill your dashboard with your real Google and AI results.') }}</template>
        <template v-else-if="hasReport">{{ tx('Your earlier reports for {domain} are still here, so your dashboard already shows real numbers. You can run a new scan from there any time.', { domain }) }}</template>
        <template v-else-if="running"><TextParts :text="tx('We\'re scanning {domain} now. You can leave the page while it runs.')"><template #domain><b class="break-all text-foreground">{{ domain }}</b></template></TextParts></template>
        <template v-else-if="!can('sites.scan')">{{ tx('Ask the account owner to run the first scan, or to allow you to.') }}</template>
        <template v-else-if="usage && !usage.allowed">{{ tx('Choose a plan to run your first scan and fill your dashboard with real numbers.') }}</template>
        <template v-else-if="usage?.prescan && fullScansLeft <= 0">{{ tx('You have used the full scan in your trial. Subscribe to reveal the full report for {domain}.', { domain }) }}</template>
        <template v-else>{{ tx('We read {domain} and ask the AI assistants about you. It takes {time}, and you can leave the page while it runs.', { domain, time: fullScanTime(account?.plan ?? 'starter', tx) }) }} <template v-if="usage?.prescan">{{ tx('During the trial, about 50% of each section is readable. The full report opens with your first payment.') }}</template></template>
        <template #body>
          <p v-if="error" role="alert" class="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{{ error }}</p>
        </template>
      </DashSetupStep>
    </ol>

    <!-- Without SEO & GEO Scan there is no scan to end the guide with: its last step is this button. -->
    <p v-if="site && noScan" class="mt-6 text-center">
      <button type="button" :class="primary" @click="guide.finish()">{{ tx('Open my dashboard') }}<AppIcon name="arrow" class="h-4 w-4" /></button>
    </p>
    <p v-else-if="site && !hasReport" class="mt-6 text-center">
      <button type="button" class="text-sm font-bold text-muted-foreground hover:text-foreground hover:underline" @click="guide.finish()">{{ tx('Skip the rest for now and open my dashboard') }}</button>
    </p>
  </div>
</template>
