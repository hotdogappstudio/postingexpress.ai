<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Reports — PostingExpress.ai'), robots: 'noindex' })

const { selected } = useCurrentSite()
// Reports opens with SEO & GEO Scan or with AI Content. Without SEO & GEO Scan the page does not ask for a scan:
// the scan reports the account already has stay listed, and AI Content's monthly report has its place below.
const { account } = useAuth()
const noScan = computed(() => account.value?.modules.scan === null)
const contentOnly = computed(() => noScan.value && account.value?.modules.content !== null)

// ---------- The reports of this website: one for every finished scan ----------
// Before the first finished scan there is no report, and the page says so. It never shows example reports.
const { data: scans } = useScanList()
const { report: real, scores, mode } = useSiteScan()
const { state: gState, traffic } = useSearchTraffic()
const doneScans = computed(() => scans.value.filter(s => s.domain === selected.value && s.status === 'done' && s.scores))
const levelName = (l: ScanLevel) => l === 'trial' ? tx('Free-trial analysis') : l === 'lite' ? tx('Quick refresh') : tx('Full analysis')
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' })

/** Website health against the scan before, in one sentence. */
const headline = computed(() => {
  const [latest, before] = doneScans.value
  if (!latest?.scores) return ''
  if (!before?.scores) return tx('Your first report: website health {score}/100', { score: latest.scores.seo })
  const d = latest.scores.seo - before.scores.seo
  // Every case is a whole sentence of its own, so each language can put the words in its own order.
  const sameDay = fmtDay(before.createdAt) === fmtDay(latest.createdAt)
  const v = { score: latest.scores.seo, points: Math.abs(d), date: fmtDay(before.createdAt) }
  if (!d) return sameDay ? tx('Website health is steady at {score}/100 since your previous scan', v) : tx('Website health is steady at {score}/100 since {date}', v)
  const one = Math.abs(d) === 1
  if (d > 0 && sameDay) return one ? tx('Website health is up {points} point since your previous scan 🎉', v) : tx('Website health is up {points} points since your previous scan 🎉', v)
  if (d > 0) return one ? tx('Website health is up {points} point since {date} 🎉', v) : tx('Website health is up {points} points since {date} 🎉', v)
  if (sameDay) return one ? tx('Website health is down {points} point since your previous scan', v) : tx('Website health is down {points} points since your previous scan', v)
  return one ? tx('Website health is down {points} point since {date}', v) : tx('Website health is down {points} points since {date}', v)
})
/** Scores from the last 6 scans, oldest first. */
const history = computed(() => doneScans.value.slice(0, 6).reverse())
const historySeries = computed(() => [
  { name: tx('Website health'), values: history.value.map(s => s.scores!.seo), color: '#6c47ff' },
  { name: tx('AI visibility'), values: history.value.map(s => s.scores!.geo), color: '#d946ef' }
])
const historyLabels = computed(() => history.value.map(s => new Date(s.createdAt).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short' })))
</script>

<template>
  <div>
    <DashPageHeader hub="reports" bare :description="noScan ? tx('Your reports explain your progress in plain words.') : tx('Every finished scan becomes a report that explains your progress in plain words. Open it here or download it as a PDF.')" />

    <!-- THE PLACE OF THE MONTHLY CONTENT REPORT (AI Content). It is not built yet: when it is, its list goes in this
         card, for every account that holds AI Content. Until then only an account that holds AI Content without
         SEO & GEO Scan sees the card, with one plain line, so its Reports tab is not an empty page that asks for a scan. -->
    <DashCard v-if="contentOnly" :id="mode === 'none' ? 'mine' : 'content-report'" class="mb-6" :title="tx('Monthly content report')">
      <p class="text-sm text-muted-foreground">{{ tx('Your monthly content report will appear here.') }}</p>
    </DashCard>

    <DashCard v-if="mode === 'loading'"><p class="py-10 text-center text-sm text-muted-foreground">{{ tx('Loading your reports…') }}</p></DashCard>

    <!-- Reports from this website's scans -->
    <!-- grid-cols-1 and min-w-0, said out loud: a column may be narrower than its widest box. Without them the
         two buttons of a report pushed both boxes past the edge of a phone. -->
    <div v-else-if="mode === 'real' && scores" class="grid grid-cols-1 gap-6 xl:grid-cols-5">
      <DashCard id="mine" class="min-w-0 xl:col-span-3" :title="tx('My reports')" :subtitle="tx('Every finished scan of {site}, newest first.', { site: selected })">
        <ul class="divide-y divide-border">
          <!-- On a phone the two buttons go under the words, so the words keep the whole width and are not cut short. -->
          <li v-for="s in doneScans" :key="s.id" class="flex flex-wrap items-center gap-x-3 gap-y-2.5 py-3 first:pt-0 last:pb-0">
            <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lime-100 text-lime-800"><AppIcon name="report" class="h-5 w-5" /></span>
            <div class="min-w-0 flex-1">
              <p class="text-sm font-bold [overflow-wrap:anywhere]">{{ levelName(s.level) }} · {{ fmtDay(s.createdAt) }}</p>
              <p class="text-xs text-muted-foreground [overflow-wrap:anywhere]">{{ tx('Website health {score}', { score: s.scores!.seo }) }} · {{ tx('AI visibility {score}', { score: s.scores!.geo }) }} · {{ tx('{count} pages checked', { count: s.scores!.pagesCrawled }) }}</p>
            </div>
            <div class="flex w-full flex-wrap items-center gap-1.5 sm:w-auto sm:shrink-0 sm:flex-nowrap">
              <a :href="`/api/scans/${s.id}/pdf`" download class="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-border px-3.5 text-xs font-bold text-primary hover:bg-secondary"><AppIcon name="download" class="h-3.5 w-3.5" />{{ tx('Download PDF') }}</a>
              <NuxtLink :to="`/app/report/${s.id}`" class="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-border px-3.5 text-xs font-bold text-primary hover:bg-secondary">{{ tx('Open') }}<AppIcon name="arrow" class="h-3.5 w-3.5" /></NuxtLink>
            </div>
          </li>
        </ul>
      </DashCard>

      <DashCard class="min-w-0 xl:col-span-2" :title="tx('Preview: latest report')">
        <div class="rounded-2xl border border-border bg-cream/60 p-4">
          <p class="text-xs font-bold text-muted-foreground">{{ selected }} · {{ tx('Growth report') }}</p>
          <p class="mt-1 font-extrabold">{{ headline }}</p>
          <div class="mt-3 grid grid-cols-3 gap-2 text-center [overflow-wrap:anywhere]">
            <div class="rounded-xl bg-white p-2">
              <p class="font-extrabold">{{ traffic ? compact(traffic.totals.clicks) : '–' }}</p>
              <p class="text-[10px] text-muted-foreground">{{ traffic ? tx('Google visitors, 28 days') : gState === 'loading' ? tx('Checking Google…') : tx('Google visitors') }}</p>
              <NuxtLink v-if="!traffic && gState !== 'loading'" to="/app/apps" class="text-[10px] font-bold text-primary hover:underline">{{ tx('Connect Search Console') }}</NuxtLink>
            </div>
            <div class="rounded-xl bg-white p-2"><p class="font-extrabold">{{ real?.visibility ? `${real.visibility.mentionRate}%` : '–' }}</p><p class="text-[10px] text-muted-foreground">{{ real?.visibility ? tx('AI mention rate') : tx('AI not asked this scan') }}</p></div>
            <div class="rounded-xl bg-white p-2"><p class="font-extrabold">{{ scores.seo }}%</p><p class="text-[10px] text-muted-foreground">{{ tx('Site health') }}</p></div>
          </div>
          <DashChart v-if="history.length > 1" class="mt-3" :series="historySeries" :labels="historyLabels" :height="90" :label="tx('Website health and AI visibility over your last scans')" />
          <p v-else class="mt-3 text-xs text-muted-foreground">{{ tx('Your progress chart appears after your next scan.') }}</p>
        </div>
      </DashCard>
    </div>

    <!-- No report to show: never scanned, a first scan still running, or the latest report could not be loaded.
         An account without SEO & GEO Scan is not asked for a scan: it only sees this when a report failed to load. -->
    <DashCard v-else-if="!noScan || mode === 'error'" id="mine">
      <DashNeedsScan icon="report" :title="tx('No reports yet')" :text="tx('Every finished scan becomes a report here.')">
        <NuxtLink to="/app" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110"><AppIcon name="home" class="h-4 w-4" />{{ tx('Go to Home') }}</NuxtLink>
      </DashNeedsScan>
    </DashCard>

    <!-- The reports sent by email are switched on and off in Settings, per person. This page only points there. -->
    <PageText tag="p" class="mt-6 text-sm text-muted-foreground" :text="tx('Your daily, weekly and monthly reports arrive by email. Switch each one on or off in [Settings](/app/settings#reports).')" />
  </div>
</template>
