<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Traffic & Rivals — PostingExpress.ai'), robots: 'noindex' })

// Everything on this page comes from the owner's Google account. Until it is connected the page says what to
// connect and what will show then; it never shows example numbers.
// The period at the top of the page (1 week to 1 year, or two picked dates) is the one every number below is for.
// Only the "Since your first article" card keeps its own two stretches of time.
const period = useTrafficPeriod()
// ---------- Google Search Console: visits from Google search ----------
const { state, traffic, message, change, chart, pending, refresh } = useSearchTraffic(period)
// ---------- Google Analytics 4: every visit, not only the ones from Google ----------
const { state: gaState, analytics, message: gaMessage, change: gaChange, chart: gaChart, pending: gaPending, refresh: refreshAnalytics } = useAnalytics(period)

/**
 * The period can be picked once there are numbers: without them there is nothing it could change. It also stays
 * while another period than the usual one is on, so a period Google could not answer for can always be changed back.
 */
const pickerShown = computed(() => !!traffic.value || !!analytics.value || !('days' in period.value) || period.value.days !== TRAFFIC_DEFAULT_DAYS)
/** Under each number: the time it is for. */
const periodHint = computed(() => 'days' in period.value ? tx('last {count} days', { count: period.value.days }) : tx('in the chosen period'))
const delta = (percent: number | null) => percent == null ? '' : signed(percent, '%')

// ---------- What is behind a tile: the long list of search words or pages (components/dash/TrafficDetail.vue) ----------
const detail = ref<SearchRowsBy | null>(null)
/** What a screen reader says for a tile that opens a list. */
const seeList = (name: string) => tx('{name}: see the full list', { name })
const shownChange = computed(() => traffic.value ? changePct(traffic.value.totals.impressions, traffic.value.previous?.impressions) : null)
/** The part of the Google numbers that came from Google's AI answers (AI Overviews and AI Mode). Null when Google did not give it. */
const googleAi = computed(() => traffic.value?.ai ?? null)

const gaConnecting = ref(false)
// `action` stays in English here, because the code below looks at it; the button shows it in the reader's language.
const gaNote = computed(() => {
  switch (gaState.value) {
    case 'needs-permission': return { text: gaMessage.value, action: phrase('Allow Google Analytics') }
    case 'no-property': return { text: gaMessage.value, action: phrase('Open Google Analytics'), href: 'https://analytics.google.com' }
    case 'error': return { text: gaMessage.value || tx('We couldn\'t read your Google Analytics numbers just now.'), action: phrase('Try again') }
    default: return null
  }
})
const gaNoteAction = () => gaNote.value?.action === 'Try again' ? refreshAnalytics() : (gaConnecting.value = true, connectGoogle('/app/traffic'))

const duration = (s: number) => s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`
const channelColors = ['#6c47ff', '#94a3b8', '#ec4899', '#0ea5e9', '#f97316', '#10b981', '#f59e0b', '#64748b']
const channelTotal = computed(() => (analytics.value?.channels ?? []).reduce((s, c) => s + c.sessions, 0) || 1)
const gaDevices = computed(() => {
  const list = analytics.value?.devices ?? []
  const total = list.reduce((s, d) => s + d.sessions, 0) || 1
  return list.map(d => ({ name: deviceName[d.name] ?? d.name, pct: Math.round(d.sessions / total * 100) }))
})
const gaTopViews = computed(() => Math.max(1, ...(analytics.value?.pages ?? []).map(p => p.views)))
const gaAiMax = computed(() => Math.max(1, ...(analytics.value?.ai ?? []).map(a => a.sessions)))
const gaCountryMax = computed(() => Math.max(1, ...(analytics.value?.countries ?? []).map(c => c.users)))

const fmtDay = (iso: string) => trafficDay(iso)
const pathOf = (url: string) => { try { const u = new URL(url); return u.pathname + u.search } catch { return url } }
// Put in the reader's language here, once: a kind of device that is not in this list is shown as Google names it.
const deviceName: Record<string, string> = { mobile: tx('Phone'), desktop: tx('Computer'), tablet: tx('Tablet') }
const realDevices = computed(() => {
  const list = traffic.value?.devices ?? []
  const total = list.reduce((s, d) => s + d.clicks, 0) || 1
  return list.map(d => ({ name: deviceName[d.name] ?? d.name, pct: Math.round(d.clicks / total * 100) }))
})
const topClicks = computed(() => Math.max(1, ...(traffic.value?.pages ?? []).map(p => p.clicks)))
const note = computed(() => {
  switch (state.value) {
    case 'no-property': return { text: message.value, action: phrase('Add it in Search Console'), href: 'https://search.google.com/search-console' }
    case 'error': return { text: message.value || tx('We couldn\'t read your Google visitors just now.'), action: phrase('Try again') }
    default: return { text: tx('Connect Google Search Console and Google Analytics 4 to see your real visitors, search words and top pages here.'), action: phrase('Connect Google') }
  }
})
/** Google is not connected at all (not a website missing from Search Console, not a failed read): the card lists what connecting brings. */
const needsConnect = computed(() => state.value !== 'no-property' && state.value !== 'error')
const connecting = ref(false)
const noteAction = () => note.value.action === 'Try again' ? refresh() : (connecting.value = true, connectGoogle('/app/traffic'))
/**
 * Google Analytics has numbers and Search Console has none: the Search Console half of the page says why, with a
 * button. Not while Search Console is still being asked, so the card never flashes past.
 */
const searchMissing = computed(() => !!analytics.value && !traffic.value && state.value !== 'loading' && state.value !== 'ok')
/**
 * What that card says. Analytics works there, so Google is connected and only Search Console was left out: the
 * card asks for that alone. For a website missing from Search Console or a failed read it is the same as `note`.
 */
const searchNote = computed<{ text: string; action: string; href?: string }>(() => state.value === 'not-connected'
  ? { text: tx('Google Search Console was not allowed. Connect again and keep the Search Console box ticked.'), action: phrase('Allow Search Console') }
  : note.value)
</script>

<template>
  <div>
    <DashPageHeader hub="traffic" :bare="!traffic && !analytics" :loading="state === 'loading' || gaState === 'loading'" :description="tx('Where your visitors come from, including AI assistants, and what people search for on Google to find you.')">
      <template v-if="pickerShown" #actions><DashPeriodPicker v-model="period" /></template>
    </DashPageHeader>

    <DashCard v-if="gaNote" class="mb-6" :title="tx('Google Analytics is not reading your visitors yet')" :subtitle="gaNote.text" alert>
      <a v-if="gaNote.href" :href="gaNote.href" target="_blank" rel="noopener" class="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ tx(gaNote.action) }}</a>
      <button v-else type="button" :disabled="gaConnecting" class="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="gaNoteAction">{{ tx(gaNote.action) }}</button>
      <DashGoogleApprovalNote v-if="!gaNote.href && gaNote.action !== 'Try again'" class="mt-3" />
    </DashCard>

    <!-- Google visits now against before the website's first article. It shows itself only when it has something to say. -->
    <DashTrafficImpact class="mb-6" />

    <!-- The numbers of the period before stay on screen, a little paler, until the ones of a newly picked period arrive. -->
    <div class="transition-opacity" :class="pending || gaPending ? 'opacity-60' : ''" :aria-busy="pending || gaPending">
    <!-- Real: Google Analytics 4 is connected. Every visit, whatever sent it. -->
    <template v-if="analytics">
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <!-- Every visit in the period, and the visits that came from an AI assistant. The titles say just that:
             neither number is the traffic PostingExpress.ai brought. -->
        <DashStat :label="tx('All visits')" :value="compact(analytics.totals.sessions)" :delta="delta(gaChange)" :hint="periodHint" icon="users" tone="bg-sky-100 text-sky-700" />
        <DashStat :label="tx('Visits from AI')" :value="compact(analytics.ai.reduce((s, a) => s + a.sessions, 0))" :hint="tx('ChatGPT, Perplexity and others')" icon="sparkle" tone="bg-amber-100 text-amber-800" />
        <DashStat :label="tx('Pages per visit')" :value="analytics.totals.pagesPerVisit ? String(analytics.totals.pagesPerVisit) : '–'" :hint="tx('{rate}% stayed and looked around', { rate: analytics.totals.engagementRate })" icon="list" tone="bg-violet-100 text-violet-700" />
        <DashStat :label="tx('Avg. time on site')" :value="analytics.totals.avgSeconds ? duration(analytics.totals.avgSeconds) : '–'" :hint="tx('per visit')" icon="clock" tone="bg-emerald-100 text-emerald-700" />
      </div>

      <div id="sources" class="mt-6 grid scroll-mt-24 gap-6 xl:grid-cols-3">
        <DashCard class="xl:col-span-2" :title="tx('All visits')" :subtitle="gaChart.weekly ? tx('Every week from {start} to {end}, from Google Analytics ({property}).', { start: fmtDay(analytics.range.start), end: fmtDay(analytics.range.end), property: analytics.propertyName }) : tx('Every day from {start} to {end}, from Google Analytics ({property}).', { start: fmtDay(analytics.range.start), end: fmtDay(analytics.range.end), property: analytics.propertyName })">
          <DashChart :series="gaChart.series" :labels="gaChart.labels" :label="tx('Visits from every source, from {start} to {end}', { start: fmtDay(analytics.range.start), end: fmtDay(analytics.range.end) })" />
        </DashCard>
        <DashCard :title="tx('Where visitors come from')" :subtitle="tx('From {start} to {end}.', { start: fmtDay(analytics.range.start), end: fmtDay(analytics.range.end) })">
          <template v-if="analytics.channels.length">
            <div class="flex h-3 overflow-hidden rounded-full">
              <div v-for="(c, i) in analytics.channels" :key="c.name" :style="{ width: `${c.sessions / channelTotal * 100}%`, background: channelColors[i % channelColors.length] }" />
            </div>
            <ul class="mt-4 space-y-2.5">
              <li v-for="(c, i) in analytics.channels" :key="c.name" class="flex items-center gap-2.5 text-sm">
                <span class="h-3 w-3 shrink-0 rounded-full" :style="{ background: channelColors[i % channelColors.length] }" />
                <span class="flex-1 truncate">{{ c.name }}</span><b>{{ Math.round(c.sessions / channelTotal * 100) }}%</b>
              </li>
            </ul>
          </template>
          <p v-else class="text-sm text-muted-foreground">{{ tx('Google Analytics has no visits for this period yet.') }}</p>
        </DashCard>
      </div>

      <div class="mt-6 grid gap-6 xl:grid-cols-3">
        <DashCard id="pages" class="xl:col-span-2" :title="tx('Top pages')" :subtitle="tx('The pages people visit most.')">
          <ul class="space-y-3">
            <li v-for="p in analytics.pages" :key="p.path">
              <div class="flex justify-between gap-3 text-sm font-semibold"><span class="truncate">{{ p.path }}</span><span>{{ p.views.toLocaleString() }}</span></div>
              <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-primary" :style="{ width: `${p.views / gaTopViews * 100}%` }" /></div>
            </li>
          </ul>
          <p v-if="!analytics.pages.length" class="text-sm text-muted-foreground">{{ tx('No page views to show for this period.') }}</p>
        </DashCard>
        <DashCard :title="tx('Visits from AI assistants')" :subtitle="tx('People who clicked a link in an AI answer.')">
          <ul v-if="analytics.ai.length" class="space-y-3">
            <li v-for="a in analytics.ai" :key="a.name">
              <div class="flex justify-between text-sm font-semibold"><span>{{ a.name }}</span><span>{{ a.sessions.toLocaleString() }}</span></div>
              <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-amber-400" :style="{ width: `${a.sessions / gaAiMax * 100}%` }" /></div>
            </li>
          </ul>
          <p v-else class="text-sm text-muted-foreground">{{ tx('No visits from AI assistants in this period. Many AI answers don\'t pass on where a visit came from, so this is the minimum.') }}</p>
        </DashCard>
      </div>

      <div id="audience" class="mt-6 grid scroll-mt-24 gap-6 lg:grid-cols-2">
        <DashCard :title="tx('Where visitors are')" :subtitle="tx('Top countries.')">
          <ul v-if="analytics.countries.length" class="space-y-2.5">
            <li v-for="c in analytics.countries" :key="c.name" class="flex items-center gap-3 text-sm">
              <span class="w-32 shrink-0 truncate">{{ c.name }}</span>
              <div class="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-sky-400" :style="{ width: `${c.users / gaCountryMax * 100}%` }" /></div>
              <b class="w-14 text-right">{{ c.users.toLocaleString() }}</b>
            </li>
          </ul>
          <p v-else class="text-sm text-muted-foreground">{{ tx('No countries to show for this period.') }}</p>
        </DashCard>
        <DashCard :title="tx('How they visit')" :subtitle="tx('Devices used.')">
          <div class="grid grid-cols-3 gap-3">
            <div v-for="d in gaDevices" :key="d.name" class="rounded-2xl bg-muted/50 p-4 text-center">
              <p class="text-2xl font-extrabold">{{ d.pct }}%</p>
              <p class="mt-1 text-xs font-semibold text-muted-foreground">{{ d.name }}</p>
            </div>
          </div>
        </DashCard>
      </div>

      <h2 v-if="traffic || searchMissing" class="mb-1 mt-10 text-lg font-extrabold">{{ tx('On Google search') }}</h2>
    </template>

    <!-- Real: Google Search Console is connected -->
    <template v-if="traffic">
      <!-- A tile with an arrow opens the long list behind its number. With Google's AI answers there are six tiles,
           three to a row: visits, times shown, and how well the website did. -->
      <div class="grid grid-cols-2 gap-3" :class="googleAi ? 'lg:grid-cols-3' : 'lg:grid-cols-4'">
        <DashStat :label="tx('Visits from Google')" :value="compact(traffic.totals.clicks)" :delta="delta(change)" :hint="periodHint" icon="users" tone="bg-sky-100 text-sky-700" :detail="seeList(tx('Visits from Google'))" @open="detail = 'query'" />
        <DashStat :label="tx('Times shown on Google')" :value="compact(traffic.totals.impressions)" :delta="delta(shownChange)" :hint="periodHint" icon="eye" tone="bg-violet-100 text-violet-700" :detail="seeList(tx('Times shown on Google'))" @open="detail = 'page'" />
        <DashStat :label="tx('People who clicked')" :value="`${traffic.totals.ctr}%`" :hint="tx('of those who saw you')" icon="chart" tone="bg-emerald-100 text-emerald-700" />
        <template v-if="googleAi">
          <DashStat :label="tx('Visits from Google\'s AI answers')" :value="compact(googleAi.clicks)" :delta="delta(changePct(googleAi.clicks, googleAi.previous?.clicks))" :hint="tx('AI Overviews and AI Mode')" icon="sparkle" tone="bg-fuchsia-100 text-fuchsia-700" :detail="seeList(tx('Visits from Google\'s AI answers'))" @open="detail = 'ai'" />
          <DashStat :label="tx('Times shown in Google\'s AI answers')" :value="compact(googleAi.impressions)" :delta="delta(changePct(googleAi.impressions, googleAi.previous?.impressions))" :hint="tx('AI Overviews and AI Mode')" icon="sparkle" tone="bg-fuchsia-100 text-fuchsia-700" :detail="seeList(tx('Times shown in Google\'s AI answers'))" @open="detail = 'ai'" />
        </template>
        <DashStat :label="tx('Average position')" :value="traffic.totals.position ? String(traffic.totals.position) : '–'" :hint="tx('on Google, 1 is the top')" icon="search" tone="bg-amber-100 text-amber-800" />
      </div>

      <div :id="analytics ? undefined : 'sources'" class="mt-6 grid scroll-mt-24 gap-6 xl:grid-cols-3">
        <DashCard class="xl:col-span-2" :title="tx('Visits from Google')" :subtitle="chart.weekly ? tx('Every week from {start} to {end}.', { start: fmtDay(traffic.range.start), end: fmtDay(traffic.range.end) }) : tx('Every day from {start} to {end}.', { start: fmtDay(traffic.range.start), end: fmtDay(traffic.range.end) })">
          <DashChart :series="chart.series" :labels="chart.labels" :label="tx('Visits from Google, from {start} to {end}', { start: fmtDay(traffic.range.start), end: fmtDay(traffic.range.end) })" />
        </DashCard>
        <DashCard :title="tx('Where visitors come from')" :subtitle="analytics ? tx('See all sources above.') : tx('Other sources need Google Analytics.')">
          <p v-if="analytics" class="text-sm text-muted-foreground">{{ tx('This section shows visits from Google search only. Visits from every other source are in the Google Analytics numbers above.') }}</p>
          <p v-else class="text-sm text-muted-foreground">{{ tx('This page shows visits from Google search. Visits from direct links, social media, AI assistants and ads need Google Analytics. Connect it on the Integrations page to see them here.') }}</p>
        </DashCard>
      </div>

      <div class="mt-6 grid gap-6 xl:grid-cols-3">
        <!-- "Top search keywords" under the page title and in the left menu jumps here. -->
        <DashCard id="keywords" class="xl:col-span-2" :title="tx('Top search keywords')" :subtitle="tx('What people really typed into Google when your website was shown, most visits first. From your Google Search Console.')">
          <template v-if="traffic.queries.length" #action><button type="button" class="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-bold hover:border-primary hover:text-primary" @click="detail = 'query'">{{ tx('See the full list') }}<AppIcon name="arrow" class="h-3.5 w-3.5" /></button></template>
          <div class="-mx-5 overflow-x-auto sm:-mx-6">
            <table class="w-full min-w-[480px] text-sm">
              <thead class="text-left text-xs font-bold text-muted-foreground">
                <tr class="border-b border-border"><th class="px-5 py-2 sm:px-6">{{ tx('Search') }}</th><th class="px-2 py-2 text-right">{{ tx('Visits') }}</th><th class="px-2 py-2 text-right">{{ tx('Shown') }}</th><th class="px-5 py-2 text-right sm:px-6">{{ tx('Position') }}</th></tr>
              </thead>
              <tbody>
                <tr v-for="q in traffic.queries" :key="q.query" class="border-b border-border/60 last:border-0">
                  <td class="px-5 py-2.5 font-semibold sm:px-6">{{ q.query }}</td>
                  <td class="px-2 py-2.5 text-right font-extrabold">{{ q.clicks.toLocaleString() }}</td>
                  <td class="px-2 py-2.5 text-right text-muted-foreground">{{ q.impressions.toLocaleString() }}</td>
                  <td class="px-5 py-2.5 text-right text-xs font-bold sm:px-6">{{ q.position }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="!traffic.queries.length" class="text-sm text-muted-foreground">{{ tx('Google hasn\'t shared any search words for this period.') }}</p>
        </DashCard>
        <DashCard :id="analytics ? undefined : 'pages'" :title="tx('Top pages')" :subtitle="tx('The pages Google sends people to.')">
          <ul class="space-y-3">
            <li v-for="p in traffic.pages" :key="p.page">
              <div class="flex justify-between gap-3 text-sm font-semibold"><span class="truncate">{{ pathOf(p.page) }}</span><span>{{ p.clicks.toLocaleString() }}</span></div>
              <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-primary" :style="{ width: `${p.clicks / topClicks * 100}%` }" /></div>
            </li>
          </ul>
          <p v-if="!traffic.pages.length" class="text-sm text-muted-foreground">{{ tx('No page visits to show for this period.') }}</p>
        </DashCard>
      </div>

      <div id="rivals" class="mt-6 grid scroll-mt-24 gap-6 lg:grid-cols-2">
        <DashCard :id="analytics ? undefined : 'audience'" class="scroll-mt-24" :title="tx('How they visit')" :subtitle="tx('Devices used for Google visits.')">
          <div class="grid grid-cols-3 gap-3">
            <div v-for="d in realDevices" :key="d.name" class="rounded-2xl bg-muted/50 p-4 text-center">
              <p class="text-2xl font-extrabold">{{ d.pct }}%</p>
              <p class="mt-1 text-xs font-semibold text-muted-foreground">{{ d.name }}</p>
            </div>
          </div>
        </DashCard>
        <!-- Not built yet: the label says so, and the card promises no numbers. -->
        <DashCard :title="tx('You vs. your rivals')">
          <template #badge><span class="rounded-full bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground">{{ tx('Coming soon') }}</span></template>
          <p class="text-sm text-muted-foreground">{{ tx('Comparing you with rival websites isn\'t available yet. We\'ll add it here when it is.') }}</p>
        </DashCard>
      </div>
    </template>

    <!-- No numbers from Google: still asking, or not connected. The card says what to connect and what shows then. -->
    <template v-else-if="!analytics">
      <DashCard v-if="state === 'loading'">
        <p class="flex items-center gap-2.5 text-sm text-muted-foreground"><span class="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />{{ tx('Checking your Google visitors…') }}</p>
      </DashCard>
      <DashCard v-else :title="tx('Your real visitors are not connected yet')" :subtitle="note.text" :alert="!needsConnect">
        <ul v-if="needsConnect" class="mb-4 space-y-2 text-sm">
          <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" bold="" :text="tx('**Visits from Google search**: how many, which search words brought them and which pages they landed on.')" /></li>
          <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" bold="" :text="tx('**Every visit, whatever sent it**: Google, social media, AI assistants, ads and direct links.')" /></li>
          <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" bold="" :text="tx('**Who your visitors are**: their countries and the devices they use.')" /></li>
        </ul>
        <a v-if="note.href" :href="note.href" target="_blank" rel="noopener" class="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ tx(note.action) }}</a>
        <button v-else type="button" :disabled="connecting" class="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="noteAction">{{ tx(note.action) }}</button>
        <DashGoogleApprovalNote v-if="!note.href && note.action !== 'Try again'" class="mt-3" />
      </DashCard>
    </template>

    <!-- Google Analytics has numbers, Search Console has none: under the "On Google search" heading above, why, and
         what to do. "Top search keywords" and "Rival watch" (under the page title and in the left menu) jump here. -->
    <template v-else-if="searchMissing">
      <div id="rivals" class="mt-3 scroll-mt-24">
        <DashCard id="keywords">
          <p class="mb-4 text-sm" :class="needsConnect && state !== 'not-connected' ? 'text-muted-foreground' : 'font-semibold text-rose-600'">{{ searchNote.text }}</p>
          <a v-if="searchNote.href" :href="searchNote.href" target="_blank" rel="noopener" class="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ tx(searchNote.action) }}</a>
          <button v-else type="button" :disabled="connecting" class="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="noteAction">{{ tx(searchNote.action) }}</button>
          <DashGoogleApprovalNote v-if="!searchNote.href && searchNote.action !== 'Try again'" class="mt-3" />
        </DashCard>
      </div>
    </template>
    </div>

    <!-- The long list behind a tile: what people searched, the pages seen most, the pages seen most in Google's AI answers. -->
    <DashTrafficDetail v-if="traffic" :by="detail" :traffic="traffic" :period="period" @close="detail = null" />
  </div>
</template>
