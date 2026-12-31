<script setup lang="ts">
const props = withDefaults(defineProps<{ domain?: string }>(), { domain: 'bloomandco.hk' })

const r = sampleReport
const toolkit = dashHubs.filter(h => h.id !== 'home' && h.id !== 'brands' && !h.soon).slice(0, 5)
const range = ref<'6M' | '12M'>('12M')
const chartSeries = computed(() => {
  const n = range.value === '6M' ? 6 : 12
  return [
    { name: tx('From Google'), values: r.googleTrend.slice(-n), color: '#6c47ff' },
    { name: tx('From AI assistants'), values: r.aiTrend.slice(-n), color: '#f59e0b' }
  ]
})
const chartLabels = computed(() => monthLabels(range.value === '6M' ? 6 : 12))
const initial = computed(() => props.domain.slice(0, 1).toUpperCase() || 'B')
// The plan the sample account is on, as the real menu says it. Where the separate plans are sold (see
// useModuleSales) it names what the account holds: both plans, in the size most customers take.
const moduleSales = useModuleSales()
const trialLine = computed(() => moduleSales.value
  ? tx('{plans} · free trial', { plans: pickName({ scan: POPULAR_SIZE, content: POPULAR_SIZE, social: false }) })
  : tx('Growth plan · free trial'))
</script>

<template>
  <div class="overflow-hidden rounded-[2rem] border border-border bg-white shadow-pop">
    <div class="flex items-center gap-2 border-b border-border bg-muted/60 px-5 py-3">
      <span class="h-3 w-3 rounded-full bg-rose-300" /><span class="h-3 w-3 rounded-full bg-amber-300" /><span class="h-3 w-3 rounded-full bg-emerald-300" />
      <span class="ml-4 hidden flex-1 truncate rounded-full bg-white px-4 py-1 text-xs text-muted-foreground sm:block">app.postingexpress.ai/app</span>
    </div>

    <div class="grid grid-cols-1 bg-background lg:grid-cols-[220px_1fr]" :aria-label="tx('Sample PostingExpress.ai dashboard')">
      <!-- Sidebar -->
      <aside class="hidden flex-col border-r border-border bg-white lg:flex">
        <div class="flex items-center gap-2 px-4 pb-3 pt-4">
          <LogoWord class="text-base" />
        </div>
        <div class="px-3">
          <div class="flex items-center gap-2 rounded-2xl border border-border bg-cream/60 p-2">
            <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-500 text-xs font-extrabold text-white">{{ initial }}</span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-xs font-bold">{{ domain }}</span>
              <span class="flex items-center gap-1 text-[10px] font-semibold text-emerald-600"><span class="h-1.5 w-1.5 rounded-full bg-emerald-500" />{{ tx('Autopilot on') }}</span>
            </span>
            <AppIcon name="chevron" class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </div>
        </div>
        <nav class="mt-2 flex-1 px-3 pb-3">
          <div v-for="g in dashGroups" :key="g.label" class="mt-2.5 first:mt-1">
            <p class="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">{{ tx(g.label) }}</p>
            <span v-for="h in g.hubs" :key="h.id" class="flex items-center gap-2 rounded-xl px-2 py-1.5 text-xs font-semibold" :class="h.id === 'home' ? 'bg-secondary text-foreground' : 'text-muted-foreground'">
              <span class="grid h-6 w-6 shrink-0 place-items-center rounded-lg" :class="h.id === 'home' ? h.tone : 'bg-muted/70'"><AppIcon :name="h.icon" class="h-3 w-3" /></span>
              {{ tx(h.label) }}
              <span v-if="h.soon" class="ml-auto rounded-full bg-amber-100/70 px-1.5 py-px text-[9px] font-semibold text-amber-800/70">{{ tx('Coming soon') }}</span>
            </span>
          </div>
        </nav>
        <div class="border-t border-border p-3">
          <div class="rounded-2xl bg-gradient-to-br from-primary to-violet-500 p-3 text-white">
            <p class="text-[10px] font-bold text-white/80">{{ trialLine }}</p>
            <p class="text-sm font-extrabold">{{ tx('5 days left') }}</p>
            <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/25"><div class="h-full w-[28%] rounded-full bg-amber-300" /></div>
          </div>
        </div>
      </aside>

      <!-- Main -->
      <div class="min-w-0">
        <div class="flex h-14 items-center gap-3 border-b border-border/70 bg-background/85 px-4 sm:px-5">
          <div class="flex h-9 max-w-xs flex-1 items-center gap-2 rounded-full border border-border bg-white px-3 text-xs text-muted-foreground">
            <AppIcon name="search" class="h-3.5 w-3.5 shrink-0" />{{ tx('Jump to a tool…') }}
          </div>
          <div class="ml-auto flex items-center gap-2">
            <span class="hidden h-9 items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-[11px] font-bold text-emerald-700 sm:inline-flex">
              <span class="relative h-3.5 w-6 rounded-full bg-emerald-500"><span class="absolute left-3 top-0.5 h-2.5 w-2.5 rounded-full bg-white" /></span>{{ tx('Autopilot') }}
            </span>
            <span class="relative grid h-9 w-9 place-items-center rounded-full border border-border bg-white"><AppIcon name="bell" class="h-3.5 w-3.5" /><span class="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-rose-500" /></span>
            <span class="grid h-9 w-9 place-items-center rounded-full bg-primary text-xs font-extrabold text-white">M</span>
          </div>
        </div>

        <div class="space-y-4 p-4 sm:p-5">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p class="text-xs font-semibold text-muted-foreground">{{ tx('Good morning, {name}', { name: 'Mei Ling' }) }}</p>
              <p class="mt-0.5 flex items-center gap-2 text-xl font-extrabold tracking-tight sm:text-2xl">
                <span class="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><AppIcon name="globe" class="h-4 w-4" /></span>
                <span class="break-all">{{ domain }}</span>
              </p>
              <TextParts tag="p" class="mt-1 text-sm font-semibold text-muted-foreground" :text="tx('Google sent you {mark} in the last 28 days')"><template #mark><span class="squiggle text-foreground">{{ tx('2,400 visitors') }}</span></template></TextParts>
            </div>
            <span class="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-bold"><AppIcon name="report" class="h-3.5 w-3.5" />{{ tx('Monthly report') }}</span>
          </div>

          <DashCard :title="tx('Latest analysis of {domain}', { domain })" :subtitle="tx('Full analysis · today, 9:04')">
            <template #action>
              <span class="inline-flex h-8 items-center rounded-full border border-border px-3.5 text-xs font-bold">{{ tx('Open report') }}</span>
            </template>
            <div class="flex flex-wrap items-center gap-6">
              <div v-for="s in [{ l: tx('Google (SEO)'), v: r.scores.seo }, { l: tx('AI (GEO)'), v: r.scores.geo }]" :key="s.l" class="flex items-center gap-3">
                <DashRing :value="s.v" :size="52" />
                <p class="text-xs font-semibold text-muted-foreground">{{ s.l }}<b class="block text-lg text-foreground">{{ s.v }}/100</b></p>
              </div>
              <p class="text-sm text-muted-foreground">{{ tx('{pages} pages read · {points} points to gain', { pages: r.scores.pagesCrawled, points: r.scores.issues }) }}</p>
            </div>
          </DashCard>

          <div class="-mx-1 flex gap-2.5 overflow-hidden px-1">
            <div v-for="t in toolkit" :key="t.id" class="w-44 shrink-0 rounded-2xl border border-border bg-white p-3">
              <span class="grid h-8 w-8 place-items-center rounded-xl" :class="t.tone"><AppIcon :name="t.icon" class="h-3.5 w-3.5" /></span>
              <p class="mt-2 text-xs font-extrabold">{{ tx(t.label) }}</p>
              <p class="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{{ tx(t.blurb) }}</p>
            </div>
          </div>

          <DashCard :title="tx('Your websites')" :subtitle="tx('Tap any number to see what\'s behind it.')">
            <div class="rounded-2xl border border-primary/40 bg-secondary/40 p-4">
              <p class="flex items-center gap-2 text-sm">
                <AppIcon name="globe" class="h-4 w-4 text-primary" /><span class="truncate font-extrabold text-primary">{{ domain }}</span>
                <span class="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-white">{{ tx('Viewing') }}</span>
              </p>
              <div class="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 xl:grid-cols-7">
                <div v-for="x in r.tiles" :key="x.label">
                  <p class="text-[11px] font-semibold text-muted-foreground">{{ tx(x.label) }}</p>
                  <div v-if="x.ring" class="mt-1 flex items-center gap-2"><span class="text-lg font-extrabold text-primary">{{ x.value }}</span><DashRing :value="x.ring" :size="26" /></div>
                  <p v-else class="mt-1 text-lg font-extrabold text-primary">{{ x.value }}</p>
                  <p class="text-[11px] font-bold" :class="x.delta.startsWith('+') ? 'text-emerald-600' : 'text-muted-foreground'">{{ tx(x.delta, x.deltaValues) }}</p>
                </div>
              </div>
            </div>
          </DashCard>

          <div class="grid gap-4 xl:grid-cols-3">
            <DashCard class="xl:col-span-2" :title="tx('Visitors to your website')" :subtitle="tx('2.4K people found {domain} last month', { domain })">
              <template #action>
                <div class="inline-flex rounded-full bg-muted p-1 text-xs font-bold">
                  <button v-for="x in ['6M', '12M'] as const" :key="x" type="button" class="rounded-full px-3 py-1 transition" :class="range === x ? 'bg-white text-primary shadow-sm' : 'text-muted-foreground'" @click="range = x">{{ x === '6M' ? tx('6M') : tx('12M') }}</button>
                </div>
              </template>
              <DashChart :series="chartSeries" :labels="chartLabels" :height="170" :label="tx('Sample chart: monthly visitors from Google and AI assistants')" />
            </DashCard>
            <DashCard :title="tx('Your latest scan')" :subtitle="tx('What we found on your website.')">
              <ol class="relative space-y-3.5 border-l border-border pl-5">
                <li v-for="a in r.activity" :key="a.title" class="relative">
                  <span class="absolute -left-[2.05rem] grid h-7 w-7 place-items-center rounded-full ring-4 ring-white" :class="a.tone"><AppIcon :name="a.icon" class="h-3.5 w-3.5" /></span>
                  <p class="text-sm font-semibold leading-snug">{{ tx(a.title) }}</p>
                  <p class="mt-0.5 text-xs text-muted-foreground">{{ tx(a.meta) }} · {{ tx(a.time) }}</p>
                </li>
              </ol>
            </DashCard>
          </div>

          <div class="grid gap-4 xl:grid-cols-3">
            <DashCard class="xl:col-span-2" :title="tx('What to fix first')" :subtitle="tx('The biggest gains from your scan, most helpful first.')">
              <ul class="divide-y divide-border">
                <li v-for="(f, i) in r.topFixes.slice(0, 4)" :key="f.title" class="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-extrabold text-white">{{ i + 1 }}</span>
                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-semibold">{{ tx(f.title) }}</p>
                    <p class="text-xs text-muted-foreground"><span class="font-bold" :class="f.impact === 'high' ? 'text-rose-600' : 'text-amber-700'">{{ tx(sampleImpactLabel(f.impact)) }}</span> · {{ tx(f.effort) }}</p>
                  </div>
                  <span class="hidden h-8 shrink-0 items-center rounded-full border border-border px-3 text-xs font-bold text-primary sm:inline-flex">{{ tx('Show me how') }}</span>
                </li>
              </ul>
            </DashCard>
            <DashCard :title="tx('Do AI assistants know you?')" :subtitle="tx('We asked each one about your business.')">
              <ul class="space-y-2">
                <li v-for="e in r.engines" :key="e.name" class="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2">
                  <span class="text-sm font-bold">{{ e.name }}</span>
                  <span class="rounded-full px-2.5 py-0.5 text-xs font-bold" :class="e.rate > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'">{{ e.rate > 0 ? tx('Mentions you in {rate}%', { rate: e.rate }) : tx('Not yet') }}</span>
                </li>
              </ul>
            </DashCard>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
