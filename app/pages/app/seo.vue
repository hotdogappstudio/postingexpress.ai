<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Google Search — PostingExpress.ai'), robots: 'noindex' })

const { selected } = useCurrentSite()

// ---------- The numbers of the latest finished scan ----------
// 'loading' shows a placeholder and 'real' the scan. Without a report to read (never scanned, a first scan still
// running, or a report that could not be loaded) the page says which and shows no numbers: see DashNeedsScan.
// An account that does not hold SEO & GEO Scan sees the lock card in place of the page, and no report is asked for.
const lock = useTabLock('seo')
const { scan, fullScan, report: real, scores, mode, blur } = useSiteScan({ full: true, off: !!lock.value })
// Nor is Google asked for its numbers behind the lock card.
const { state: gState, traffic, change } = useSearchTraffic(undefined, { off: !!lock.value })
const { openFixPack, openCount } = useFixPack()
const fixButton = computed(() => {
  const n = openCount('seo')
  return mode.value === 'real' && n ? (n === 1 ? tx('Get my {n} fix', { n }) : tx('Get my {n} fixes', { n })) : tx('Get my fixes')
})
const phone = computed(() => real.value?.performance.find(p => p.strategy === 'mobile')?.performance ?? null)
/**
 * The ranked keywords the "Keywords on page 1" tile counts. A free-trial report hides the second half of the list
 * behind made-up rows (see server/services/scan/lock.ts), so only the readable half is counted there.
 */
const countedRanked = computed(() => {
  const ranked = real.value?.keywords.ranked ?? []
  return scan.value?.locked ? ranked.slice(0, visibleCount(ranked.length)) : ranked
})
const page1 = computed(() => countedRanked.value.filter(k => k.rank != null && k.rank <= 10).length)
/**
 * "Your Google rankings" opens with its first rows (the biggest search volumes) and a button shows the rest: a
 * bigger website has 50 rows, which pushed everything under the table a long way down.
 */
const RANKED_ROWS = 10
const allRanked = ref(false)
const shownRanked = computed(() => {
  const ranked = real.value?.keywords.ranked ?? []
  return allRanked.value ? ranked : ranked.slice(0, RANKED_ROWS)
})
// Another website starts with the short list again.
watch(selected, () => { allRanked.value = false })
/** Points still to gain on the Google checks of this page (not `scores.issues`, which counts the AI checks too). */
const pointsToGain = computed(() => scores.value ? googlePointsToGain(scores.value.seo) : 0)
/** The "Google visitors" tile while it has no number: what is in the way, and where to put it right. */
const noVisitors = computed<{ note: string; to?: string; href?: string }>(() => {
  switch (gState.value) {
    case 'loading': return { note: tx('Checking…') }
    // Google is connected, but this website is not in that Search Console: connecting again would change nothing.
    case 'no-property': return { note: tx('Add it in Search Console'), href: 'https://search.google.com/search-console' }
    case 'error': return { note: tx('We couldn\'t read your Google visitors just now.') }
    default: return { note: tx('Connect Search Console'), to: '/app/apps' }
  }
})
/**
 * The keyword database the scan asks often knows nothing about a new or small website, while Google already shows it
 * for some searches: our own website had no ranked keyword in six scans and 92 search words in Search Console
 * (December 2026). So when a scan found no ranked keyword, "Your Google rankings" shows the search words Google
 * itself reports for the last 28 days, if Search Console is connected, instead of saying the website does not rank.
 */
const googleWords = computed(() => real.value && !real.value.keywords.ranked.length ? traffic.value?.queries ?? [] : [])
const googlePage1 = computed(() => googleWords.value.filter(q => q.position > 0 && q.position <= 10).length)
const checkRows = computed(() => {
  const list = real.value?.checks.seo ?? []
  return list.map((c, i) => ({ ...c, blur: blur(i, list.length) })).sort((a, b) => a.score - b.score)
})
const pathOf = (url: string | null) => {
  if (!url) return '–'
  try { return new URL(url).pathname || '/' } catch { return url }
}
// The raw "ideas" from DataForSEO are noisy (unrelated high-volume words), so ideas come from the AI-written keyword plan, like the report.
/**
 * The scan the ideas are read from. A quick scan writes no keyword plan, so after one the card shows the plan of the
 * last full scan (see useSiteScan) instead of going empty until the next full scan, and says which scan that is.
 */
const ideasScan = computed(() => {
  if (!real.value) return null
  const full = fullScan.value
  return real.value.level === 'lite' && !real.value.analysis.seo && full?.report?.analysis.seo ? full : scan.value
})
const ideas = computed(() => ideasScan.value?.report?.analysis.seo?.keywords ?? [])
/** The day of the full scan the ideas come from, when that is not the latest scan. Written like on the Reports page. */
const ideasDate = computed(() => ideasScan.value && ideasScan.value.id !== scan.value?.id
  ? new Date(ideasScan.value.createdAt).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' })
  : '')
/** The blur of a free-trial report follows the scan the ideas come from (`blur` is the latest scan's). */
const ideasBlur = (index: number, total: number) => ideasScan.value?.locked && index >= visibleCount(total) ? 'locked-blur' : ''
type Idea = (typeof ideas.value)[number]
/**
 * The pages the scan knows: the ones it read and the ones it found ranking on Google. An idea for a page that is
 * not among them is for a page to make (see shared/utils/keywordPages.ts). A locked report hides half of its pages
 * behind filler, so nothing is said there.
 */
const knownPages = computed(() => scan.value?.locked
  ? []
  : [...(scan.value?.pages ?? []).filter(p => (p.status ?? 200) < 400).map(p => p.url), ...(real.value?.keywords.ranked ?? []).map(k => k.url)])
/**
 * The page of an idea. The plan mostly writes an address ("/pricing"), which is said to be a page to use or a page
 * to make. About one idea in ten is written as a sentence instead ("New page: /guide/…", "New store page"): that is
 * shown as it is written, because "use on" in front of it would say the opposite.
 */
const ideaPage = (page: string) => pagePathKey(page) == null
  ? page
  : isPageToMake(page, knownPages.value) ? tx('new page: {page}', { page }) : tx('use on {page}', { page })
/** Under an idea: how often it is searched (only when that was measured), what kind of search it is, and its page. */
const ideaNote = (k: Idea) => [
  k.volume != null ? tx('{count} searches a month', { count: k.volume.toLocaleString(uiTag()) }) : '',
  tx(KEYWORD_INTENT_LABEL[k.intent] ?? k.intent),
  ideaPage(k.landingPage)
].filter(Boolean).join(' · ')
/** The card shows the first ideas of the plan; the report has them all. */
const shownIdeas = computed(() => ideas.value.slice(0, 8))
/** None of the ideas on the card has a search number: the card says so once, instead of "–" on every line. */
const ideasUnmeasured = computed(() => shownIdeas.value.length > 0 && shownIdeas.value.every(k => k.volume == null))
/** The account's plan has no backlink analysis (see PLAN_EXTRAS), so the server sends the report without it. */
const { account } = useAuth()
const backlinksNeedPlan = computed(() => !!real.value?.notInPlan?.includes('backlinks') && !planIncludes(account.value?.plan ?? 'starter', 'backlinks'))
/** The same for Competitor gap: on a plan without it the card says so, instead of asking for a new scan. */
const gapNeedsPlan = computed(() => !planIncludes(account.value?.plan ?? 'starter', 'rivals'))
const backlinkTiles = computed(() => {
  const b = real.value?.backlinks
  if (!b?.available) return []
  return [
    { l: tx('Backlinks'), v: b.backlinks?.toLocaleString(uiTag()) ?? '–' },
    { l: tx('Linking websites'), v: b.referringDomains?.toLocaleString(uiTag()) ?? '–' },
    { l: tx('Domain rank'), v: b.rank ?? '–' },
    { l: tx('Nofollow share'), v: b.nofollowShare != null ? `${b.nofollowShare}%` : '–' }
  ]
})

const statusStyle = {
  good: 'bg-emerald-100 text-emerald-700',
  fair: 'bg-amber-100 text-amber-800',
  poor: 'bg-rose-100 text-rose-600'
}
const statusText = { good: phrase('Looks good'), fair: phrase('Could be better'), poor: phrase('Needs a fix') }
</script>

<template>
  <DashModuleLocked v-if="lock" :module="lock" hub="seo" />
  <div v-else>
    <DashPageHeader hub="seo" :bare="!(real && scores)" :loading="mode === 'loading'" :description="tx('How you show up on Google: your website\'s health, where you rank, new keyword ideas and the sites that link to you.')">
      <template #actions>
        <button type="button" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110" @click="openFixPack('seo')"><AppIcon name="bolt" class="h-4 w-4" />{{ fixButton }}</button>
      </template>
    </DashPageHeader>

    <DashCard v-if="mode === 'loading'"><p class="py-10 text-center text-sm text-muted-foreground">{{ tx('Loading your results…') }}</p></DashCard>

    <!-- Real numbers from your latest scan -->
    <template v-else-if="real && scores">
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashStat v-if="traffic" :label="tx('Google visitors')" :value="compact(traffic.totals.clicks)" :delta="change == null ? '' : signed(change, '%')" :hint="tx('last 28 days')" icon="chart" tone="bg-emerald-100 text-emerald-700" />
        <NuxtLink v-else-if="noVisitors.to" :to="noVisitors.to" class="block"><DashStat :label="tx('Google visitors')" value="–" :delta="noVisitors.note" icon="chart" tone="bg-emerald-100 text-emerald-700" /></NuxtLink>
        <a v-else-if="noVisitors.href" :href="noVisitors.href" target="_blank" rel="noopener noreferrer" class="block"><DashStat :label="tx('Google visitors')" value="–" :delta="noVisitors.note" icon="chart" tone="bg-emerald-100 text-emerald-700" /></a>
        <DashStat v-else :label="tx('Google visitors')" value="–" :delta="noVisitors.note" icon="chart" tone="bg-emerald-100 text-emerald-700" />
        <DashStat v-if="googleWords.length" :label="tx('Keywords on page 1')" :value="googlePage1" :hint="tx('of your top {count}', { count: googleWords.length })" icon="search" tone="bg-violet-100 text-violet-700" />
        <!-- No ranked keyword in the scan and no search word from Google: nothing was measured, which is not a zero. -->
        <DashStat v-else-if="countedRanked.length" :label="tx('Keywords on page 1')" :value="page1" :hint="tx('of your top {count}', { count: countedRanked.length })" icon="search" tone="bg-violet-100 text-violet-700" />
        <DashStat v-else :label="tx('Keywords on page 1')" value="–" :delta="gState === 'loading' ? tx('Checking…') : tx('Not measured yet')" icon="search" tone="bg-violet-100 text-violet-700" />
        <DashStat :label="tx('Phone speed')" :value="phone != null ? `${phone}/100` : '–'" :delta="phone != null ? tx(scoreBand(phone).label) : tx('Not measured yet')" icon="eye" tone="bg-sky-100 text-sky-700" />
        <DashStat :label="tx('Backlinks')" :value="real.backlinks.available && real.backlinks.backlinks != null ? compact(real.backlinks.backlinks) : '–'" :delta="real.backlinks.available && real.backlinks.referringDomains != null ? tx('from {count} sites', { count: real.backlinks.referringDomains.toLocaleString(uiTag()) }) : backlinksNeedPlan ? tx('With a bigger plan') : tx('Not measured yet')" icon="link" tone="bg-amber-100 text-amber-800" />
      </div>

      <div class="mt-6 grid gap-6 xl:grid-cols-3">
        <DashCard id="health" :title="tx('Website health')" :subtitle="tx('We checked {count} pages.', { count: scores.pagesCrawled })">
          <div class="flex items-center gap-4">
            <DashRing :value="scores.seo" :size="104" :label="tx('Health')" />
            <div class="text-sm">
              <p class="font-extrabold">{{ tx(scoreBand(scores.seo).label) }}</p>
              <p class="mt-1 text-muted-foreground">{{ tx('{count} points to gain.', { count: pointsToGain }) }} <NuxtLink v-if="scan" :to="`/app/report/${scan.id}#level1`" class="font-bold text-primary hover:underline">{{ tx('See the fixes') }}</NuxtLink></p>
            </div>
          </div>
        </DashCard>

        <DashCard class="xl:col-span-2" :title="tx('What we checked')" :subtitle="tx('Plain-English checks, worst first.')">
          <ul class="grid gap-2 sm:grid-cols-2">
            <li v-for="c in checkRows" :key="c.id" class="flex items-center gap-3 rounded-xl border border-border p-3" :class="c.blur">
              <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg" :class="c.unmeasured ? 'bg-zinc-100 text-zinc-500' : statusStyle[c.status]"><AppIcon :name="c.icon" class="h-4 w-4" /></span>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-bold">{{ tx(c.name) }}</p>
                <p v-if="c.unmeasured" class="text-xs font-semibold text-muted-foreground">{{ tx('Not measured this time') }}</p>
                <p v-else class="text-xs font-semibold" :class="statusStyle[c.status].split(' ')[1]">{{ tx(statusText[c.status]) }} · {{ c.score }}/10</p>
              </div>
            </li>
          </ul>
        </DashCard>
      </div>

      <DashCard id="rankings" class="mt-6" :title="tx('Your Google rankings')" :subtitle="googleWords.length ? tx('The words Google showed your website for in the last 28 days, from your Search Console. Position 1–10 means page one.') : tx('The keywords you appear for on Google, biggest search volume first. Position 1–10 means page one.')">
        <template v-if="googleWords.length" #action><NuxtLink to="/app/traffic#keywords" class="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-bold hover:border-primary hover:text-primary">{{ tx('See the full list') }}<AppIcon name="arrow" class="h-3.5 w-3.5" /></NuxtLink></template>
        <!-- The scan found no ranked keyword. That says what the keyword database knows, not what Google does: with
             Search Console connected, the words Google itself reports are shown. -->
        <template v-if="!real.keywords.ranked.length">
          <p class="text-sm text-muted-foreground">{{ real.keywords.available ? tx('Our keyword database has no Google rankings for this website in your market yet, which is common when a website is new or small.') : real.keywords.reason }}</p>
          <div v-if="googleWords.length" class="-mx-5 mt-3 overflow-x-auto sm:-mx-6">
            <table class="w-full min-w-[480px] text-sm">
              <thead class="text-left text-xs font-bold text-muted-foreground">
                <tr class="border-b border-border"><th class="px-5 py-2 sm:px-6">{{ tx('Search') }}</th><th class="px-3 py-2">{{ tx('Position') }}</th><th class="px-3 py-2 text-right">{{ tx('Visits') }}</th><th class="px-5 py-2 text-right sm:px-6">{{ tx('Shown') }}</th></tr>
              </thead>
              <tbody>
                <tr v-for="q in googleWords" :key="q.query" class="border-b border-border/60 last:border-0">
                  <td class="px-5 py-3 font-semibold sm:px-6">{{ q.query }}</td>
                  <td class="px-3 py-3"><span class="inline-grid h-7 min-w-7 place-items-center rounded-lg px-1.5 text-xs font-extrabold" :class="q.position <= 0 ? 'bg-muted' : q.position <= 3 ? 'bg-emerald-500 text-white' : q.position <= 10 ? 'bg-emerald-100 text-emerald-700' : 'bg-muted'">{{ q.position > 0 ? q.position.toLocaleString(uiTag()) : '–' }}</span></td>
                  <td class="px-3 py-3 text-right font-extrabold">{{ q.clicks.toLocaleString(uiTag()) }}</td>
                  <td class="px-5 py-3 text-right text-muted-foreground sm:px-6">{{ q.impressions.toLocaleString(uiTag()) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else-if="gState === 'not-connected'" class="mt-2 text-sm text-muted-foreground">
            {{ tx('That does not mean nobody finds you on Google. Connect Google Search Console to see the words Google shows you for.') }}
            <NuxtLink to="/app/apps" class="font-bold text-primary hover:underline">{{ tx('Connect Search Console') }}</NuxtLink>
          </p>
          <p v-else-if="traffic" class="mt-2 text-sm text-muted-foreground">{{ tx('Google hasn\'t shared any search words for this period.') }}</p>
        </template>
        <template v-else>
        <div class="-mx-5 overflow-x-auto sm:-mx-6">
          <table class="w-full min-w-[520px] text-sm">
            <thead class="text-left text-xs font-bold text-muted-foreground">
              <tr class="border-b border-border"><th class="px-5 py-2 sm:px-6">{{ tx('Keyword') }}</th><th class="px-3 py-2">{{ tx('Position') }}</th><th class="px-3 py-2">{{ tx('Searches / mo') }}</th><th class="px-5 py-2 sm:px-6">{{ tx('Page') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="(k, i) in shownRanked" :key="`${i}-${k.keyword}`" class="border-b border-border/60 last:border-0" :class="blur(i, real.keywords.ranked.length)">
                <td class="px-5 py-3 font-semibold sm:px-6">{{ k.keyword }}</td>
                <td class="px-3 py-3"><span class="inline-grid h-7 min-w-7 place-items-center rounded-lg px-1.5 text-xs font-extrabold" :class="k.rank == null ? 'bg-muted' : k.rank <= 3 ? 'bg-emerald-500 text-white' : k.rank <= 10 ? 'bg-emerald-100 text-emerald-700' : 'bg-muted'">{{ k.rank ?? '–' }}</span></td>
                <td class="px-3 py-3 text-muted-foreground">{{ k.volume?.toLocaleString(uiTag()) ?? '–' }}</td>
                <td class="max-w-xs truncate px-5 py-3 text-xs text-muted-foreground sm:px-6">{{ pathOf(k.url) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <button v-if="real.keywords.ranked.length > RANKED_ROWS" type="button" :aria-expanded="allRanked" class="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-bold text-primary hover:bg-secondary" @click="allRanked = !allRanked">
          <AppIcon name="chevron" class="h-3.5 w-3.5 transition" :class="allRanked && 'rotate-180'" />{{ allRanked ? tx('Show fewer') : tx('Show all {count}', { count: real.keywords.ranked.length }) }}
        </button>
        </template>
      </DashCard>

      <!-- Fact, from Search Console: the words closest to the top. "Keyword ideas" under it is the scan's advice. -->
      <DashSearchChances class="mt-6" />

      <!-- `min-w-0`: without it a long keyword (kept on one line) makes the two boxes wider than a phone's screen. -->
      <div class="mt-6 grid gap-6 xl:grid-cols-2">
        <DashCard id="keywords" class="min-w-0" :title="tx('Keyword ideas')" :subtitle="tx('Words we suggest you aim for, and the page to use each one on. They are ideas from your last scan, not measurements.')">
          <template v-if="ideas.length">
            <!-- After a quick scan, which writes no ideas, these are the ones of the last full scan. -->
            <p v-if="ideasDate" class="mb-2 text-xs text-muted-foreground">{{ tx('These ideas are from your full scan of {date}.', { date: ideasDate }) }}</p>
            <ul class="divide-y divide-border">
              <li v-for="(k, i) in shownIdeas" :key="`${i}-${k.keyword}`" class="flex items-center gap-3 py-2.5" :class="ideasBlur(i, ideas.length)">
                <div class="min-w-0 flex-1">
                  <!-- The whole keyword, on two lines when it is long: cut short, the idea cannot be read on a phone. -->
                  <p class="text-sm font-semibold [overflow-wrap:anywhere]">{{ k.keyword }}</p>
                  <p class="text-xs text-muted-foreground [overflow-wrap:anywhere]">{{ ideaNote(k) }}</p>
                </div>
              </li>
            </ul>
            <p v-if="ideasUnmeasured" class="mt-3 text-xs text-muted-foreground">{{ tx('These words come from what your pages say, not from measured searches, so they have no search numbers.') }}</p>
          </template>
          <p v-else class="text-sm text-muted-foreground">{{ tx('Keyword ideas come from the written AI analysis, which didn\'t run on this scan.') }}</p>
        </DashCard>

        <DashRivalGap class="min-w-0" :gap="real.rivalGap" :needs-plan="gapNeedsPlan" :blur="blur" />
      </div>

      <DashCard id="backlinks" class="mt-6" :title="tx('Backlinks')" :subtitle="tx('Other websites that link to you. Trusted links help Google and AI believe in you.')">
        <p v-if="!real.backlinks.available" class="text-sm text-muted-foreground">
          {{ real.backlinks.reason }}
          <NuxtLink v-if="backlinksNeedPlan" to="/app/billing" class="font-bold text-primary hover:underline">{{ tx('See plans') }}</NuxtLink>
        </p>
        <div v-else class="grid gap-6 lg:grid-cols-3">
          <div class="grid grid-cols-2 gap-3 lg:grid-cols-1">
            <div v-for="(t, i) in backlinkTiles" :key="t.l" class="rounded-2xl bg-sky-50 p-4" :class="blur(i, backlinkTiles.length)"><p class="text-xs font-semibold text-sky-800">{{ t.l }}</p><p class="mt-1 text-2xl font-extrabold">{{ t.v }}</p></div>
          </div>
          <div class="lg:col-span-2">
            <p class="mb-2 text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Strongest linking websites') }}</p>
            <ul v-if="real.backlinks.topDomains.length" class="divide-y divide-border">
              <li v-for="(d, i) in real.backlinks.topDomains" :key="`${i}-${d.domain}`" class="flex items-center gap-3 py-3 first:pt-0" :class="blur(i, real.backlinks.topDomains.length)">
                <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-muted text-xs font-extrabold uppercase">{{ d.domain.slice(0, 2) }}</span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-bold">{{ d.domain }}</p>
                  <p class="text-xs text-muted-foreground">{{ d.backlinks === 1 ? tx('{count} link to you', { count: d.backlinks.toLocaleString(uiTag()) }) : tx('{count} links to you', { count: d.backlinks.toLocaleString(uiTag()) }) }}</p>
                </div>
                <span v-if="d.rank != null" class="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-bold text-primary">{{ tx('Rank {rank}', { rank: d.rank }) }}</span>
              </li>
            </ul>
            <p v-else class="text-sm text-muted-foreground">{{ tx('No linking websites found yet.') }}</p>
          </div>
        </div>
      </DashCard>
    </template>

    <!-- No report to read: never scanned, a first scan still running, or the report could not be loaded. The card
         says which. No numbers are shown. -->
    <DashCard v-else>
      <DashNeedsScan icon="search" :title="tx('We have not analysed {site} yet', { site: selected })" :text="tx('Run your first full scan and this page fills with your website health, Google rankings, keyword ideas and backlinks.')" />
    </DashCard>
  </div>
</template>
