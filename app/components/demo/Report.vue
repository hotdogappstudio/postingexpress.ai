<script setup lang="ts">
type Part = 'scores' | 'fixes' | 'checks' | 'ai' | 'rag'

const props = withDefaults(defineProps<{ domain?: string; parts?: Part[]; locked?: boolean }>(), {
  domain: 'bloomandco.hk',
  parts: () => ['scores', 'checks', 'ai', 'rag', 'fixes'],
  locked: true
})
const emit = defineEmits<{ unlock: [] }>()

const r = sampleReport
const show = (p: Part) => props.parts.includes(p)
const lb = (i: number, total: number) => props.locked && i >= visibleCount(total) ? 'locked-blur' : ''
// The same bar as the real report: its five parts (shared/utils/reportSections.ts). What the sample shows below is
// in the report's order: what we measured (the facts), then the fixes, which the real report has in its three levels.
const sections = REPORT_PARTS
// The sample fixes as the real report shows them: each level opens with its own ("Start here"), and every fix keeps
// its place in the order the scan ranked them.
const fixLevels = (['dashboard', 'code', 'ongoing'] as const).map(level => ({
  ...FIX_LEVEL_LABEL[level],
  title: REPORT_PARTS.find(p => p.id === FIX_LEVEL_LABEL[level].part)!.title,
  items: r.topFixes.map((f, i) => ({ f, i })).filter(({ f }) => f.where === level)
}))
// The sample of "How AI reads your landing pages", in the visitor's language and shaped like a real one, so the
// report's own component draws it. A real free-trial report marks the questions it keeps back; the sample does it here.
const rag = computed<RagDiagnosis>(() => ({
  rating: r.rag.rating,
  matched: true,
  pages: r.rag.pages.map(p => ({
    ...p, url: `https://${props.domain}${p.path}`,
    weak: p.weak.map(w => ({ ...w, heading: tx(w.heading), text: tx(w.text), ...(w.rewrite ? { rewrite: tx(w.rewrite) } : {}) }))
  })),
  questions: r.rag.questions.map((q, i) => ({
    ...q, text: tx(r.questions[i]!.q), heading: q.heading && tx(q.heading), reason: tx(q.reason),
    ...(props.locked && i >= visibleCount(r.rag.questions.length) ? { locked: true } : {})
  }))
}))
const today = computed(() => new Date().toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' }))
</script>

<template>
  <div class="overflow-hidden rounded-[2rem] border border-border bg-white shadow-pop">
    <div class="flex items-center gap-2 border-b border-border bg-muted/60 px-5 py-3">
      <span class="h-3 w-3 rounded-full bg-rose-300" /><span class="h-3 w-3 rounded-full bg-amber-300" /><span class="h-3 w-3 rounded-full bg-emerald-300" />
      <span class="ml-4 hidden flex-1 truncate rounded-full bg-white px-4 py-1 text-xs text-muted-foreground sm:block">app.postingexpress.ai/app/report</span>
    </div>

    <div class="bg-background p-4 sm:p-6">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p class="flex items-center gap-2 text-sm font-bold text-primary">
            {{ locked ? tx('Free-trial full scan') : tx('Full analysis') }}
            <span class="rounded-full bg-secondary px-2 py-0.5 text-[10px] uppercase">{{ today }}</span>
          </p>
          <p class="mt-0.5 break-all text-xl font-extrabold leading-snug tracking-tight sm:text-2xl">{{ domain }}</p>
        </div>
        <span class="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-bold"><AppIcon name="external" class="h-3.5 w-3.5" />{{ tx('Open website') }}</span>
      </div>

      <!-- One line that runs off the edge on a phone, as in the real report. Wider screens show every part. -->
      <div class="mt-4 flex gap-1.5 overflow-hidden sm:flex-wrap">
        <span v-for="s in sections" :key="s.id" class="shrink-0 rounded-full border border-border bg-white px-3 py-1 text-[11px] font-bold text-muted-foreground">{{ tx(s.label) }}</span>
      </div>

      <div v-if="show('scores')" class="mt-4 grid gap-4 lg:grid-cols-4">
        <DashCard v-for="s in [{ label: tx('Google (SEO)'), value: r.scores.seo }, { label: tx('AI (GEO)'), value: r.scores.geo }]" :key="s.label">
          <div class="flex items-center gap-4">
            <DashRing :value="s.value" :size="70" />
            <div>
              <p class="text-xs font-semibold text-muted-foreground">{{ s.label }}</p>
              <p class="text-2xl font-extrabold">{{ s.value }}<span class="text-sm text-muted-foreground">/100</span></p>
              <span class="mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold" :class="scoreBand(s.value).badge">{{ tx(scoreBand(s.value).label) }}</span>
            </div>
          </div>
        </DashCard>
        <DashCard class="lg:col-span-2">
          <p class="text-sm leading-relaxed">{{ tx(r.summary) }}</p>
          <p class="mt-3 text-xs text-muted-foreground">{{ tx('{pages} pages read · {points} points to gain · market {market}', { pages: r.scores.pagesCrawled, points: r.scores.issues, market: tx(r.market) }) }}</p>
        </DashCard>
      </div>

      <div v-if="show('checks')" class="mt-4 grid gap-4 lg:grid-cols-2">
        <DashCard v-for="g in [{ title: tx('Google (SEO) checks'), items: r.checks.seo }, { title: tx('AI (GEO) checks'), items: r.checks.geo }]" :key="g.title" :title="g.title">
          <ul class="divide-y divide-border">
            <li v-for="(c, i) in g.items" :key="c.id" class="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0" :class="lb(i, g.items.length)">
              <span class="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><AppIcon :name="c.icon" class="h-4 w-4" /></span>
              <div class="min-w-0 flex-1">
                <p class="text-sm font-bold">{{ tx(c.name) }}</p>
                <p class="text-xs text-muted-foreground">{{ tx(c.detail) }}</p>
                <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-100"><div class="h-full rounded-full" :class="sampleBarTone[c.status]" :style="{ width: `${c.score * 10}%` }" /></div>
              </div>
              <span class="w-16 shrink-0 text-right"><b class="text-sm">{{ c.score }}/10</b><span class="mt-0.5 block rounded-full px-2 py-0.5 text-center text-[10px] font-bold" :class="sampleStatusTone[c.status]">{{ c.status === 'good' ? tx('Good') : c.status === 'fair' ? tx('Needs work') : tx('Fix first') }}</span></span>
            </li>
          </ul>
        </DashCard>
      </div>

      <DashCard v-if="show('ai')" class="mt-4" :title="tx('AI visibility & share of voice')" :subtitle="tx('Customer questions asked to 5 AI assistants. Who did they recommend?')">
        <div class="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          <ul class="space-y-2">
            <li v-for="(e, i) in r.engines" :key="e.name" class="flex items-center justify-between rounded-xl bg-muted/50 px-3.5 py-2.5" :class="lb(i, r.engines.length)">
              <span class="text-sm font-bold">{{ e.name }}</span>
              <span class="rounded-full px-2.5 py-0.5 text-xs font-bold" :class="e.rate > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'">{{ e.rate > 0 ? tx('Mentions you in {rate}%', { rate: e.rate }) : tx('Not yet') }}</span>
            </li>
          </ul>
          <ul class="divide-y divide-border rounded-2xl border border-border">
            <li v-for="(q, i) in r.questions" :key="q.q" class="flex items-center gap-3 px-4 py-3" :class="lb(i, r.questions.length)">
              <AppIcon name="chat" class="h-4 w-4 shrink-0 text-primary" />
              <div class="min-w-0 flex-1">
                <p class="text-sm font-semibold">"{{ tx(q.q) }}"</p>
                <p class="text-xs text-muted-foreground">{{ tx('Most recommended: {name}', { name: q.rival }) }}</p>
              </div>
              <span class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold" :class="q.you ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'">{{ q.you ? tx('You are listed') : tx('Missing') }}</span>
            </li>
          </ul>
        </div>
      </DashCard>

      <DashCard v-if="show('rag')" class="mt-4" :title="tx('How AI reads your landing pages')" :subtitle="tx('An AI assistant does not quote a whole page. It cuts the page into passages and uses the few that answer the question by themselves.')">
        <DashRagDiagnosis :rag="rag" :locked="locked" />
      </DashCard>

      <!-- The fixes come after the facts, level by level, as in the real report. -->
      <DashCard v-if="show('fixes')" class="mt-4" :title="tx('Start here')" :subtitle="tx('The fixes from your scan that help most, in the order the scan ranked them.')">
        <section v-for="level in fixLevels" :key="level.part" class="mb-5 last:mb-0">
          <h3 class="mb-2 flex flex-wrap items-center gap-2 text-sm font-extrabold"><span class="rounded-full bg-zinc-900 px-2.5 py-0.5 text-[11px] text-white">{{ tx(level.label) }}</span>{{ tx(level.title) }}</h3>
          <ul class="grid gap-3 md:grid-cols-2">
            <li v-for="{ f, i } in level.items" :key="f.title" class="rounded-2xl border border-border p-4" :class="lb(i, r.topFixes.length)">
              <p class="text-sm font-bold">{{ tx(f.title) }}</p>
              <p class="mt-1 flex flex-wrap gap-1.5 text-[10px] font-bold">
                <span class="rounded-full bg-zinc-900 px-2 py-0.5 text-white">{{ tx('Priority {place} of {total}', { place: i + 1, total: r.topFixes.length }) }}</span>
                <span class="rounded-full px-2 py-0.5" :class="sampleSeverityTone(f.impact)">{{ tx(sampleImpactLabel(f.impact)) }}</span>
                <span class="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">{{ tx(f.effort) }}</span>
              </p>
              <p class="mt-1.5 text-xs leading-relaxed text-muted-foreground">{{ tx(f.why) }}</p>
              <p class="mt-1.5 text-xs leading-relaxed"><b>{{ tx('How:') }}</b> {{ tx(f.how) }}</p>
            </li>
          </ul>
        </section>
      </DashCard>

      <div v-if="locked" class="mt-4 flex flex-col gap-3 rounded-2xl border border-violet-200 bg-secondary p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
        <PageText tag="p" bold="" :text="tx('**Your free trial shows about 50% of every section.** The blurred parts are your remaining fixes, checks and AI answers. Subscribe any time to see all of it.')" />
        <button type="button" class="flex shrink-0 flex-col items-center justify-center rounded-full bg-primary px-5 py-2 text-center text-white hover:brightness-110" @click="emit('unlock')">
          <span class="inline-flex items-center gap-1.5 text-sm font-bold"><AppIcon name="sparkle" class="h-4 w-4" />{{ tx('Start 7-day free trial') }}</span>
          <TrialCancelLine class="mt-0.5" />
        </button>
      </div>
    </div>
  </div>
</template>
