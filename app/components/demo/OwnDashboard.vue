<script setup lang="ts">
/**
 * Public proof of our own seoexpress.ai full-scan scores (not sample bloomandco data), drawn as the dashboard's Home
 * (app/pages/app/index.vue): the same boxes in the same order, so when Home changes, this picture changes with it.
 *
 * Two things of Home are left out because the scan these numbers are from (ownReport) has no numbers for them, and
 * none are made up: the "Visitors from Google" chart, and how many fixes are left on each level.
 */
const props = withDefaults(defineProps<{
  /** On the home page and the Results page: stop after “Your website”, with a button to open the rest. */
  compact?: boolean
}>(), { compact: false })

const r = ownReport
const expanded = ref(false)
const showRest = computed(() => !props.compact || expanded.value)
/** The day of the scan, written as Home writes a date. */
const scanDay = computed(() => new Date(r.scanDay.year, r.scanDay.month - 1, r.scanDay.day).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short' }))
/** The shape of the four buttons under the scores in "Latest analysis", the same as on the real Home. */
const analysisButton = 'inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-center text-xs font-bold leading-tight sm:px-4 sm:text-sm'

// "What to fix first" as the real Home shows it: the three levels, each with the one line that says what it is.
// The real one also says how many fixes are left on each level. This picture has no such numbers, so it shows none.
const fixLevels = (['level1', 'level2', 'level3'] as const).map((id) => {
  const part = REPORT_PARTS.find(p => p.id === id)!
  return { id, label: part.label, title: part.title, line: id === 'level2' ? CODE_WARNING[2]! : part.blurb }
})
</script>

<template>
  <div class="overflow-hidden rounded-[2rem] border border-border bg-white shadow-pop">
    <div class="flex items-center gap-2 border-b border-border bg-muted/60 px-5 py-3">
      <span class="h-3 w-3 rounded-full bg-rose-300" /><span class="h-3 w-3 rounded-full bg-amber-300" /><span class="h-3 w-3 rounded-full bg-emerald-300" />
      <span class="ml-4 hidden flex-1 truncate rounded-full bg-white px-4 py-1 text-xs text-muted-foreground sm:block">app.seoexpress.ai/app</span>
    </div>

    <div class="grid grid-cols-1 bg-background lg:grid-cols-[220px_1fr]" :aria-label="tx('SEOExpress.ai account dashboard showing our Google SEO and AI GEO scores')">
      <aside class="hidden flex-col border-r border-border bg-white lg:flex">
        <div class="flex items-center gap-2 px-4 pb-3 pt-4">
          <LogoWord class="text-base" />
        </div>
        <div class="px-3">
          <div class="flex items-center gap-2 rounded-2xl border border-border bg-cream/60 p-2">
            <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-500 text-xs font-extrabold text-white">S</span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-xs font-bold">{{ r.domain }}</span>
              <span class="flex items-center gap-1 text-[10px] font-semibold text-emerald-600"><span class="h-1.5 w-1.5 rounded-full bg-emerald-500" />{{ tx('Autopilot on') }}</span>
            </span>
            <AppIcon name="chevron" class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </div>
        </div>
        <nav class="mt-2 flex-1 px-3 pb-3">
          <div v-for="g in dashGroups" :key="g.label" class="mt-2.5 first:mt-1">
            <p class="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">{{ tx(g.label) }}</p>
            <!-- Not Brands: this is the account of SEOExpress, which has no such tab. -->
            <span v-for="h in g.hubs.filter(x => x.id !== 'brands')" :key="h.id" class="flex items-center gap-2 rounded-xl px-2 py-1.5 text-xs font-semibold" :class="h.id === 'home' ? 'bg-secondary text-foreground' : 'text-muted-foreground'">
              <span class="grid h-6 w-6 shrink-0 place-items-center rounded-lg" :class="h.id === 'home' ? h.tone : 'bg-muted/70'"><AppIcon :name="h.icon" class="h-3 w-3" /></span>
              {{ tx(h.label) }}
              <span v-if="h.soon" class="ml-auto rounded-full bg-amber-100/70 px-1.5 py-px text-[9px] font-semibold text-amber-800/70">{{ tx('Coming soon') }}</span>
            </span>
          </div>
        </nav>
      </aside>

      <div class="min-w-0">
        <div class="flex h-14 items-center gap-3 border-b border-border/70 bg-background/85 px-4 sm:px-5">
          <!-- Where the left menu is folded away (phones and tablets), the button that opens it. -->
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-white lg:hidden"><AppIcon name="menu" class="h-4 w-4" /></span>
          <div class="flex h-9 min-w-0 max-w-xs flex-1 items-center gap-2 rounded-full border border-border bg-white px-3 text-xs text-muted-foreground">
            <AppIcon name="search" class="h-3.5 w-3.5 shrink-0" /><span class="min-w-0 flex-1 truncate">{{ tx('Jump to a tool…') }}</span>
            <span class="hidden shrink-0 rounded-md border border-border bg-muted px-1.5 text-[10px] font-bold sm:block">Ctrl K</span>
          </div>
          <div class="ml-auto flex items-center gap-2">
            <span class="hidden h-9 items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-[11px] font-bold text-emerald-700 sm:inline-flex">
              <span class="relative h-3.5 w-6 rounded-full bg-emerald-500"><span class="absolute left-3 top-0.5 h-2.5 w-2.5 rounded-full bg-white" /></span>{{ tx('Autopilot') }}
            </span>
            <span class="relative grid h-9 w-9 place-items-center rounded-full border border-border bg-white"><AppIcon name="bell" class="h-3.5 w-3.5" /></span>
            <span class="grid h-9 w-9 place-items-center rounded-full bg-primary text-xs font-extrabold text-white">S</span>
          </div>
        </div>

        <div class="space-y-6 p-4 sm:p-5">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-sm font-semibold text-muted-foreground">{{ tx('We practice what we sell') }}</p>
              <p class="mt-1 flex items-center gap-2.5 text-xl font-extrabold leading-snug tracking-tight text-foreground sm:text-3xl sm:leading-tight lg:text-4xl">
                <span class="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-secondary text-primary sm:h-10 sm:w-10"><AppIcon name="globe" class="h-4 w-4 sm:h-5 sm:w-5" /></span>
                <span class="min-w-0 break-all">{{ r.domain }}</span>
              </p>
              <TextParts tag="p" class="mt-2 text-base font-semibold text-muted-foreground sm:text-lg" :text="tx('Google sent you {mark} in the last 28 days')">
                <template #mark><span class="squiggle text-foreground">{{ tx('{count} visitors', { count: '491' }) }}</span></template>
              </TextParts>
            </div>
          </div>

          <DashCard :title="tx('Latest analysis of {site}', { site: r.domain })" :subtitle="`${tx('Full analysis')} · ${scanDay}`">
            <!-- As on the real Home: the scores first, then the buttons in two rows of two with a thin line between
                 them (the reports to read, then the scans to run). -->
            <div class="flex flex-wrap items-center gap-6">
              <div v-for="s in [{ l: tx('Google (SEO)'), v: r.scores.seo }, { l: tx('AI (GEO)'), v: r.scores.geo }]" :key="s.l" class="flex items-center gap-3">
                <DashRing :value="s.v" :size="56" />
                <p class="text-xs font-semibold text-muted-foreground">{{ s.l }}<b class="block text-lg text-foreground">{{ s.v }}/100</b></p>
              </div>
              <p class="text-sm text-muted-foreground">{{ tx('{pages} pages read · {points} points to gain', { pages: r.scores.pagesCrawled, points: r.scores.issues }) }}</p>
            </div>
            <div class="mt-4 flex flex-col gap-2 sm:max-w-md">
              <div class="grid grid-cols-2 gap-2">
                <span :class="analysisButton" class="border border-border">{{ tx('Open report') }}</span>
                <span :class="analysisButton" class="border border-border"><AppIcon name="report" class="h-3.5 w-3.5 shrink-0" />{{ tx('Monthly report') }}</span>
              </div>
              <div class="grid grid-cols-2 gap-2 border-t border-border pt-2">
                <span :class="analysisButton" class="border border-border"><AppIcon name="bolt" class="h-3.5 w-3.5 shrink-0" />{{ tx('Quick refresh') }}</span>
                <span :class="analysisButton" class="bg-primary text-white"><AppIcon name="refresh" class="h-3.5 w-3.5 shrink-0" />{{ tx('Run full scan') }}</span>
              </div>
            </div>
          </DashCard>

          <DashCard :title="tx('Your website')" :subtitle="tx('Tap any number to see what\'s behind it.')">
            <div class="flex items-center justify-between gap-3">
              <p class="flex min-w-0 items-center gap-2">
                <AppIcon name="globe" class="h-4 w-4 shrink-0 text-primary" />
                <span class="truncate font-extrabold text-primary">{{ r.domain }}</span>
              </p>
              <AppIcon name="external" class="h-4 w-4 shrink-0 text-muted-foreground" />
            </div>
            <div class="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4 xl:grid-cols-7">
              <div v-for="x in r.tiles" :key="x.label">
                <p class="text-xs font-semibold text-muted-foreground">{{ tx(x.label) }}</p>
                <div v-if="x.ring" class="mt-1 flex items-center gap-2">
                  <span class="text-xl font-extrabold text-primary">{{ x.value }}</span>
                  <DashRing :value="x.ring" :size="30" />
                </div>
                <p v-else class="mt-1 text-xl font-extrabold text-primary">{{ x.value }}</p>
                <p class="text-xs font-bold text-muted-foreground">{{ x.ring ? tx('out of 100') : tx(x.delta, x.deltaValues) }}</p>
              </div>
            </div>
            <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border/70 pt-3 text-xs">
              <span class="flex items-center gap-1.5 font-bold text-emerald-700"><span class="h-1.5 w-1.5 rounded-full bg-emerald-500" />{{ tx('Autopilot on') }}</span>
              <span class="text-muted-foreground">{{ tx('Next check-up: {date}', { date: 'Jan 1' }) }}</span>
              <span class="font-semibold text-primary">{{ tx('{published} published · {ready} ready · {planned} planned this month', { published: 0, ready: 4, planned: 0 }) }}</span>
            </div>
          </DashCard>

          <div v-if="compact || showRest" class="relative">
            <div class="space-y-6" :class="compact && !expanded && 'max-h-36 overflow-hidden'">
              <!-- On Home this box sits beside the "Visitors from Google" chart. The picture has no chart (see the
                   top of this file), so the box has the row to itself. -->
              <DashCard :title="tx('Your latest scan')" :subtitle="tx('What we found on your website.')">
                <ol class="relative space-y-4 border-l border-border pl-5">
                  <li v-for="a in r.activity" :key="a.title" class="relative">
                    <span class="absolute -left-[2.05rem] grid h-7 w-7 place-items-center rounded-full ring-4 ring-white" :class="a.tone"><AppIcon :name="a.icon" class="h-3.5 w-3.5" /></span>
                    <p class="text-sm font-semibold leading-snug">{{ tx(a.title, a.values) }}</p>
                    <p class="mt-0.5 text-xs text-muted-foreground">{{ tx(a.meta) }} · {{ scanDay }}</p>
                  </li>
                </ol>
              </DashCard>

              <div v-if="showRest" class="grid gap-6 xl:grid-cols-3">
                <DashCard class="xl:col-span-2" collapsible :title="tx('What to fix first')" :subtitle="tx('The biggest gains from your scan, most helpful first.')">
                  <template #badge><span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span></template>
                  <ul class="divide-y divide-border">
                    <li v-for="(l, i) in fixLevels" :key="l.id" class="flex items-start gap-3 pb-3.5" :class="i ? 'pt-3.5' : ''">
                      <span class="mt-0.5 shrink-0 rounded-full px-3 py-1 text-xs font-extrabold" :class="REPORT_PART_TONE[l.id]">{{ tx(l.label) }}</span>
                      <span class="min-w-0 flex-1">
                        <span class="block text-sm font-extrabold leading-snug tracking-tight [overflow-wrap:anywhere] sm:text-base">{{ tx(l.title) }}</span>
                        <span class="mt-0.5 block text-sm text-muted-foreground">{{ tx(l.line) }}</span>
                      </span>
                    </li>
                  </ul>
                  <span class="mt-2 inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop"><AppIcon name="bolt" class="h-4 w-4" />{{ tx('Open my fix pack') }}</span>
                </DashCard>
                <DashCard :title="tx('Do AI assistants know you?')" :subtitle="tx('We asked each one about your business.')">
                  <ul class="space-y-2.5">
                    <li v-for="e in r.engines" :key="e.name" class="flex items-center justify-between rounded-xl bg-muted/50 px-3.5 py-2.5">
                      <span class="text-sm font-bold">{{ e.name }}</span>
                      <span class="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">{{ tx('Mentions you in {rate}%', { rate: e.rate }) }}</span>
                    </li>
                  </ul>
                  <span class="mt-4 inline-flex items-center gap-1 text-sm font-bold text-primary">{{ tx('Improve AI visibility') }} <AppIcon name="arrow" class="h-4 w-4" /></span>
                </DashCard>
              </div>
            </div>

            <div
              v-if="compact && !expanded"
              class="pointer-events-none absolute inset-x-0 bottom-0 top-0 bg-gradient-to-b from-transparent via-background/55 to-background"
              aria-hidden="true"
            />

            <div v-if="compact" class="flex justify-center" :class="expanded ? 'mt-2' : 'absolute inset-x-0 bottom-2 z-10'">
              <button
                type="button"
                class="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-white px-5 text-sm font-bold shadow-soft transition hover:border-primary hover:text-primary"
                :aria-expanded="expanded"
                @click="expanded = !expanded"
              >
                {{ expanded ? tx('Collapse') : tx('Expand') }}
                <AppIcon name="chevron" class="h-4 w-4 transition" :class="expanded ? 'rotate-180' : 'rotate-0'" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
