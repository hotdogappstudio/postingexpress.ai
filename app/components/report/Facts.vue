<script setup lang="ts">
// Part 1 of the report: how Google and AI see the website. Only what we measured is here: the checks, the AI answers,
// the speed numbers, the rankings, the links, the settings. What to do about any of it, down to Google's own speed
// suggestions, is in the three levels that follow (see REPORT_PARTS). A box here at most links to its fixes.
// A plan is named as this account knows it (`sizeName`: "Growth", or "SEO & GEO Scan Growth" for an account sold in
// separate plans). An account without SEO & GEO Scan (`noScan`) is offered it where the others are told to
// subscribe or to see the plans: neither would get it what the report lacks.
const { scan, r, seo, geo, v, locked, lb, leftOut, inMyPlan, myPlan, noScan, sizeName, subscribing, subscribe } = useReportView()
const scanName = MODULES.scan.name

const mobile = computed(() => r.value.performance.find(p => p.strategy === 'mobile') ?? null)
const desktop = computed(() => r.value.performance.find(p => p.strategy === 'desktop') ?? null)
const perfCards = computed(() => [mobile.value, desktop.value].filter((p): p is NonNullable<typeof p> => !!p))
const sec = (ms: number | null) => (ms == null ? '–' : `${(ms / 1000).toFixed(1)}s`)
const statusTone = { good: 'bg-emerald-100 text-emerald-700', fair: 'bg-amber-100 text-amber-800', poor: 'bg-rose-100 text-rose-700' } as const
const barTone = { good: 'bg-emerald-500', fair: 'bg-amber-400', poor: 'bg-rose-500' } as const
const engineName = (engineId: string) => v.value?.engines.find(e => e.id === engineId)?.name ?? engineId
/** A check that counts less than the others says so, on reports scored by the rules that weigh it (see SCORE_RULES). */
const countsHalf = (c: CheckResult) => !c.unmeasured && scoreRules(scan.value.scores) >= 2 && checkWeight(c.id) < 1
const sentimentLabel: Record<string, string> = { positive: phrase('positive'), neutral: phrase('neutral'), negative: phrase('negative') }
/** One AI answer in words: "Mentioned at #2, positive, your site cited". */
const mentionText = (m: ScanMention) => m.mentioned
  ? [m.position ? tx('Mentioned at #{position}', { position: m.position }) : tx('Mentioned'), m.sentiment ? tx(sentimentLabel[m.sentiment] ?? m.sentiment) : '', m.cited ? tx('your site cited') : ''].filter(Boolean).join(', ')
  : tx('Not mentioned')

/** Level 2 has something to say about speed: the analysis's advice, or what Google's test suggests (see ReportCodeFixes). */
const hasSpeedTips = computed(() => !!seo.value?.performance.actions.length || r.value.performance.some(p => p.opportunities.length))

// AI crawlers the website's builder keeps out itself, whatever robots.txt says (Imweb, see shared/utils/aiPlatforms.ts).
// Only the names this report lists: a free-trial report hides some of them.
const keptOutBots = computed(() => {
  const kept = builderBlockedBots(r.value.facts.platform)
  return r.value.facts.aiBots.map(b => b.bot).filter(bot => kept.includes(bot))
})

// ---------- How big the AI check is (it follows the plan, see AI_SCAN_LIMITS) ----------
const myAiLimits = computed(() => AI_SCAN_LIMITS[myPlan.value])
/** The size this report's scan ran at. Missing in reports made before the size followed the plan. */
const aiLimits = computed(() => r.value.aiLimits ?? null)
const aiSubtitle = computed(() => {
  const x = v.value
  if (!x) return tx('Not measured this time.')
  if (aiLimits.value) return aiBasisText(x, locked.value)
  const left = r.value.lockedQuestions
  const asked = x.questions.length
  const size = { asked, total: asked + left, engines: x.engines.length, runs: x.runsPerQuestion, more: x.runsPerQuestion + 1 }
  if (x.runsPerQuestion > 1) {
    return left
      ? tx('{asked} of {total} customer questions × {engines} AI assistants, each asked {runs}–{more} times and averaged.', size)
      : tx('{asked} customer questions × {engines} AI assistants, each asked {runs}–{more} times and averaged.', size)
  }
  return left
    ? tx('{asked} of {total} customer questions × {engines} AI assistants, each asked {runs} time and averaged.', size)
    : tx('{asked} customer questions × {engines} AI assistants, each asked {runs} time and averaged.', size)
})
/** Who was asked and as a customer from where: the line above the AI numbers. The page puts in the {words}. */
const askedText = computed(() => {
  const s = r.value.survey
  const based = !!s?.location && s.location !== s.serviceArea
  if (s?.serviceArea) return based ? tx('Asked {engines} as a customer in {area} (business based in {location}).') : tx('Asked {engines} as a customer in {area}.')
  return based ? tx('Asked {engines} (business based in {location}).') : tx('Asked {engines}.')
})
/**
 * The assistants named in that line. A free-trial report carries filler names for the hidden ones (see
 * server/services/scan/lock.ts), so when some are hidden the line counts them instead: "Asked 2 AI assistants".
 */
const askedEngines = computed(() => {
  const engines = v.value?.engines ?? []
  return locked.value && engines.length > visibleCount(engines.length)
    ? tx('{count} AI assistants', { count: engines.length })
    : engines.map(e => e.name).join(', ')
})
/** The account has moved to a plan with a bigger AI check since this scan ran. */
const myPlanIsBigger = computed(() => !!aiLimits.value && (myAiLimits.value.engines > aiLimits.value.engines || myAiLimits.value.questions > aiLimits.value.questions))
const biggerChecks = computed(() => (aiLimits.value ? biggerAiChecks(aiLimits.value, tx, sizeName) : []))
</script>

<template>
  <div>
    <!-- 16 checks -->
    <DashCard id="checks" dense class="mt-3" collapsible :title="tx('Google (SEO) and AI (GEO) checks')">
      <div class="grid gap-4 lg:grid-cols-2 lg:gap-0 lg:divide-x lg:divide-border">
        <div v-for="(g, gi) in [{ title: tx('Google (SEO) checks'), items: r.checks.seo }, { title: tx('AI (GEO) checks'), items: r.checks.geo }]" :key="g.title" class="min-w-0" :class="gi ? 'lg:pl-4' : 'lg:pr-4'">
          <p class="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ g.title }}</p>
          <ul class="divide-y divide-border">
            <li v-for="(c, i) in g.items" :key="c.id" class="flex items-center gap-3 py-2 first:pt-0 last:pb-0" :class="lb(i, g.items.length)">
              <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><AppIcon :name="c.icon" class="h-4 w-4" /></span>
              <div class="min-w-0 flex-1">
                <p class="text-sm font-bold">{{ tx(c.name) }}</p>
                <p class="text-xs text-muted-foreground">{{ c.detail }}</p>
                <p v-if="countsHalf(c)" class="text-[11px] text-muted-foreground">{{ tx('Counts half towards your score.') }}</p>
                <div v-if="!c.unmeasured" class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-100"><div class="h-full rounded-full" :class="barTone[c.status]" :style="{ width: `${c.score * 10}%` }" /></div>
              </div>
              <span v-if="c.unmeasured" class="w-16 shrink-0 text-right text-[10px] font-bold text-muted-foreground">{{ tx('Not measured') }}</span>
              <span v-else class="w-16 shrink-0 text-right"><b class="text-sm">{{ c.score }}/10</b><span class="mt-0.5 block rounded-full px-2 py-0.5 text-center text-[10px] font-bold" :class="statusTone[c.status]">{{ c.status === 'good' ? tx('Good') : c.status === 'fair' ? tx('Needs work') : tx('Fix first') }}</span></span>
            </li>
          </ul>
        </div>
      </div>
    </DashCard>

    <!-- AI visibility -->
    <DashCard dense id="ai" class="mt-3" collapsible :title="tx('AI visibility & share of voice')" :subtitle="aiSubtitle">
      <template v-if="v">
        <p v-if="r.survey?.competitors.length || r.survey?.serviceArea" class="mb-4 rounded-xl bg-secondary/60 px-3.5 py-2.5 text-xs text-secondary-foreground">
          <TextParts :text="askedText"><template #engines>{{ askedEngines }}</template><template #area><b>{{ r.survey?.serviceArea }}</b></template><template #location>{{ r.survey?.location }}</template></TextParts>
          <template v-if="r.survey?.competitors.length">{{ ' ' }}<TextParts :text="tx('Share of voice compares you with the competitors you named: {names}.')"><template #names><b>{{ r.survey?.competitors.join(', ') }}</b></template></TextParts></template>
        </p>
        <div class="grid grid-cols-2 gap-3 md:grid-cols-5">
          <div v-for="(m, i) in [
            { label: tx('Mentioned in'), value: `${v.mentionRate}%`, sub: tx('of unbranded answers') },
            { label: tx('Share of voice'), value: `${v.shareOfVoice}%`, sub: v.competitors.some(c => c.chosen) ? tx('vs. the competitors you named') : tx('vs. competitors named') },
            { label: tx('Cited (linked)'), value: `${v.citationRate}%`, sub: tx('of all answers') },
            { label: tx('AI impressions'), value: `${v.appearances}`, sub: tx('of {total} answers', { total: v.totalAnswers }) },
            { label: tx('Sentiment'), value: `${v.sentiment.positive}/${v.sentiment.neutral}/${v.sentiment.negative}`, sub: tx('positive / neutral / negative') }
          ]" :key="m.label" class="rounded-2xl bg-muted/50 p-3.5" :class="lb(i, 5)">
            <p class="text-xs font-semibold text-muted-foreground">{{ m.label }}</p>
            <p class="mt-1 text-xl font-extrabold">{{ m.value }}</p>
            <p class="text-[11px] text-muted-foreground">{{ m.sub }}</p>
          </div>
        </div>
        <div class="mt-3 grid gap-4 lg:grid-cols-2">
          <div>
            <p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('By assistant') }}</p>
            <table class="mt-2 w-full text-sm">
              <thead><tr class="text-left text-xs text-muted-foreground"><th class="py-1.5 font-semibold">{{ tx('Assistant') }}</th><th class="font-semibold">{{ tx('Mentions') }}</th><th class="font-semibold">{{ tx('Cited') }}</th><th class="font-semibold">{{ tx('Avg. position') }}</th></tr></thead>
              <tbody class="divide-y divide-border">
                <tr v-for="(e, i) in v.engines" :key="e.id" :class="lb(i, v.engines.length)"><td class="py-2 font-bold">{{ e.name }}</td><td>{{ e.mentionRate }}%</td><td>{{ e.citationRate }}%</td><td>{{ e.avgPosition ?? '–' }}</td></tr>
                <tr v-for="name in r.lockedEngines" :key="name" class="text-muted-foreground"><td class="py-2 font-bold">{{ name }}</td><td colspan="3"><AppIcon name="lock" class="inline h-3 w-3" /> {{ aiLimits ? tx('with a bigger plan') : tx('in the full analysis') }}</td></tr>
              </tbody>
            </table>
            <p class="mt-3 text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ v.competitors.some(c => c.chosen) ? tx('Your competitors, and who else AI recommends') : tx('Competitors AI recommends instead') }}</p>
            <ul class="mt-2 flex flex-wrap gap-1.5">
              <li v-for="(c, i) in v.competitors" :key="`${i}-${c.name}`" class="rounded-full border px-2.5 py-1 text-xs font-semibold" :class="[lb(i, v.competitors.length), c.chosen ? 'border-primary bg-secondary/60' : 'border-border']">{{ c.name }} <span class="text-muted-foreground">×{{ c.mentions }}</span></li>
              <li v-if="!v.competitors.length" class="text-xs text-muted-foreground">{{ tx('None named.') }}</li>
            </ul>
          </div>
          <div>
            <p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Questions we asked') }}</p>
            <ul class="mt-2 divide-y divide-border">
              <li v-for="(q, i) in v.questions" :key="`${i}-${q.text}`" class="flex items-center justify-between gap-3 py-2 text-sm" :class="lb(i, v.questions.length)">
                <span class="min-w-0">{{ q.text }} <span v-if="q.branded" class="ml-1 rounded-full bg-zinc-100 px-1.5 text-[10px] font-bold text-zinc-600">{{ tx('brand') }}</span></span>
                <span class="shrink-0 rounded-full px-2 py-0.5 text-xs font-bold" :class="q.mentionRate >= 50 ? 'bg-emerald-100 text-emerald-700' : q.mentionRate > 0 ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-600'">{{ q.mentionRate }}%</span>
              </li>
              <!-- A plan with a smaller AI check: one line says how many more a bigger plan asks. Older reports list each locked question. -->
              <li v-if="aiLimits && r.lockedQuestions" class="flex items-center justify-between gap-3 py-2 text-sm text-muted-foreground">
                <span class="flex min-w-0 items-center gap-2"><AppIcon name="lock" class="h-3.5 w-3.5 shrink-0" />{{ tx('{count} more questions with a bigger plan', { count: r.lockedQuestions }) }}</span>
                <span class="shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-bold">{{ tx('Locked') }}</span>
              </li>
              <template v-else>
                <li v-for="n in r.lockedQuestions" :key="`locked-${n}`" class="flex items-center justify-between gap-3 py-2 text-sm text-muted-foreground">
                  <span class="flex min-w-0 items-center gap-2"><AppIcon name="lock" class="h-3.5 w-3.5 shrink-0" />{{ tx('Question {number}', { number: v.questions.length + n }) }}<span class="h-2.5 w-40 rounded bg-zinc-200 blur-[2px]" /></span>
                  <span class="shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-bold">{{ tx('Locked') }}</span>
                </li>
              </template>
            </ul>
          </div>
        </div>
        <p v-if="aiLimits && (myPlanIsBigger || biggerChecks.length)" class="mt-3 rounded-xl bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">
          {{ tx('This scan ran on the {plan} plan: {check}.', { plan: sizeName(aiLimits.plan), check: aiCheckText(aiLimits, tx) }) }}
          <!-- Without SEO & GEO Scan no new scan can be run, whatever the size: the plan itself is offered. -->
          <template v-if="noScan">{{ tx('New scans are part of {module}.', { module: scanName }) }} <DashModuleOffer module="scan" class="font-bold text-primary hover:underline" /></template>
          <template v-else-if="myPlanIsBigger">{{ tx('Your {plan} plan now covers {check}.', { plan: sizeName(myPlan), check: aiCheckText(myAiLimits, tx) }) }} {{ tx('Run a new full scan to use it.') }}</template>
          <template v-else>
            {{ tx('A bigger plan asks more.') }} {{ biggerChecks.join('. ') }}.
            <NuxtLink to="/app/billing" class="font-bold text-primary hover:underline">{{ tx('See plans') }}</NuxtLink>
          </template>
        </p>
        <details v-if="scan.mentions?.length" class="mt-3 rounded-2xl border border-border p-3">
          <summary class="cursor-pointer text-sm font-bold">{{ tx('Citation tracking: every answer ({count})', { count: scan.mentions.length }) }}</summary>
          <ul class="mt-3 max-h-96 divide-y divide-border overflow-y-auto text-xs">
            <li v-for="(m, i) in scan.mentions" :key="i" class="py-2" :class="m.locked && 'locked-blur'">
              <p><b>{{ engineName(m.engine) }}</b> · {{ tx('run {number}', { number: m.run }) }} · {{ m.question }}</p>
              <p class="mt-0.5" :class="m.mentioned ? 'text-emerald-700' : 'text-muted-foreground'">{{ mentionText(m) }}</p>
              <p v-if="m.citedUrls.length" class="mt-0.5 truncate text-muted-foreground">{{ tx('Sources: {list}', { list: m.citedUrls.slice(0, 4).join(' · ') }) }}</p>
            </li>
          </ul>
        </details>
      </template>
      <!-- Asking the AI assistants is SEO & GEO Scan's: an account without it is offered that, not "Subscribe". -->
      <DashModuleLocked v-else-if="locked && noScan" module="scan" small :text="tx('This scan did not ask the AI assistants. Asking them is part of a full scan.')" />
      <DashAiLocked v-else-if="locked" :busy="subscribing" @subscribe="subscribe" />
      <p v-if="geo" class="mt-3 text-sm leading-relaxed">{{ geo.visibility.summary }}</p>
      <p v-if="geo?.visibility.actions.length" class="mt-2 text-xs text-muted-foreground"><a href="#ai-actions" class="font-bold text-primary hover:underline">{{ tx('What to do about it is in Level 3.') }}</a></p>
    </DashCard>

    <!-- How AI reads the landing pages: full scans made since this part exists. What we found; the rewrites are in Level 1. -->
    <DashCard v-if="r.rag" dense id="rag" class="mt-3" collapsible :title="tx('How AI reads your landing pages')" :subtitle="tx('An AI assistant does not quote a whole page. It cuts the page into passages and uses the few that answer the question by themselves.')">
      <DashRagDiagnosis :rag="r.rag" :locked="locked" show="diagnosis" />
      <p v-if="r.rag.pages.some(p => p.weak.length)" class="mt-3 text-xs text-muted-foreground"><a href="#rewrites" class="font-bold text-primary hover:underline">{{ tx('The passages to rewrite are in Level 1.') }}</a></p>
    </DashCard>

    <!-- Performance: Google's numbers. What to do about them is code work, in Level 2. -->
    <DashCard dense id="performance" class="mt-3" collapsible :title="tx('Website performance')" :subtitle="tx('Google PageSpeed test of your homepage.')">
      <div v-if="r.performance.length" class="grid gap-4 lg:grid-cols-2">
        <div v-for="(p, i) in perfCards" :key="p.strategy" class="rounded-2xl border border-border p-3" :class="lb(i, perfCards.length)">
          <p class="font-bold capitalize">{{ p.strategy === 'mobile' ? tx('Phone') : tx('Desktop') }}</p>
          <div class="mt-3 grid grid-cols-4 gap-2 text-center">
            <div v-for="s in [{ l: tx('Speed'), v: p.performance }, { l: tx('SEO'), v: p.seo }, { l: tx('Access.'), v: p.accessibility }, { l: tx('Best pr.'), v: p.bestPractices }]" :key="s.l">
              <DashRing v-if="s.v != null" :value="s.v" :size="52" class="mx-auto" />
              <p class="mt-1 text-[11px] font-semibold text-muted-foreground">{{ s.l }}</p>
            </div>
          </div>
          <dl class="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div><dt class="text-muted-foreground">{{ tx('Main content (LCP)') }}</dt><dd class="font-bold">{{ sec(p.lcpMs) }}</dd></div>
            <div><dt class="text-muted-foreground">{{ tx('Layout shift (CLS)') }}</dt><dd class="font-bold">{{ p.cls?.toFixed(2) ?? '–' }}</dd></div>
            <div><dt class="text-muted-foreground">{{ tx('Blocking (TBT)') }}</dt><dd class="font-bold">{{ p.tbtMs != null ? `${Math.round(p.tbtMs)}ms` : '–' }}</dd></div>
          </dl>
        </div>
      </div>
      <p v-else class="text-sm text-muted-foreground">{{ tx('Google\'s speed test couldn\'t test this site this time.') }}</p>
      <p v-if="seo" class="mt-3 text-sm">{{ seo.performance.summary }}</p>
      <p v-if="hasSpeedTips" class="mt-2 text-xs text-muted-foreground"><a href="#speed-actions" class="font-bold text-primary hover:underline">{{ tx('What to change is in Level 2.') }}</a></p>
    </DashCard>

    <!-- Keywords: the real Google rankings. The plan (which keyword on which page) is in Level 3. -->
    <DashCard dense id="keywords" class="mt-3" collapsible :title="tx('Where you rank on Google today')" :subtitle="!r.keywords.available ? r.keywords.reason : tx('Search volumes from Google data.')">
      <ul v-if="r.keywords.ranked.length" class="grid gap-1.5 text-xs sm:grid-cols-2"><li v-for="(k, i) in r.keywords.ranked.slice(0, KEYWORD_LIMITS[myPlan].reportRanked)" :key="`${i}-${k.keyword}`" class="flex justify-between gap-2 rounded-lg bg-muted/50 px-2.5 py-1.5" :class="lb(i, r.keywords.ranked.length)"><span class="truncate">{{ k.keyword }}</span><b class="shrink-0">#{{ k.rank ?? '–' }} · {{ tx('{count}/mo', { count: k.volume?.toLocaleString(uiTag()) ?? '–' }) }}</b></li></ul>
      <p v-else-if="r.keywords.available" class="text-sm text-muted-foreground">{{ tx('Our keyword database has no Google rankings for this website in your market yet, which is common when a website is new or small.') }}</p>
    </DashCard>

    <!-- Backlinks: the numbers and what they show. What to do about them is in Level 3. -->
    <DashCard dense id="backlinks" class="mt-3" collapsible :title="tx('Backlink profile')" :subtitle="r.backlinks.available ? tx('From the DataForSEO backlink index.') : r.backlinks.reason">
      <div v-if="r.backlinks.available" class="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div v-for="(m, i) in [{ l: tx('Backlinks'), v: r.backlinks.backlinks }, { l: tx('Linking websites'), v: r.backlinks.referringDomains }, { l: tx('Domain rank'), v: r.backlinks.rank }, { l: tx('Nofollow share'), v: r.backlinks.nofollowShare != null ? `${r.backlinks.nofollowShare}%` : null }]" :key="m.l" class="rounded-2xl bg-muted/50 p-3.5" :class="lb(i, 4)">
          <p class="text-xs font-semibold text-muted-foreground">{{ m.l }}</p><p class="mt-1 text-xl font-extrabold">{{ m.v?.toLocaleString(uiTag()) ?? '–' }}</p>
        </div>
      </div>
      <div v-if="r.backlinks.available" class="mt-3 grid gap-4 lg:grid-cols-2">
        <div><p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Top anchor text') }}</p><ul class="mt-2 space-y-1 text-sm"><li v-for="(a, i) in r.backlinks.anchors" :key="`${i}-${a.anchor}`" class="flex justify-between gap-2" :class="lb(i, r.backlinks.anchors.length)"><span class="truncate">{{ a.anchor }}</span><b>{{ a.backlinks }}</b></li></ul></div>
        <div><p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Strongest linking websites') }}</p><ul class="mt-2 space-y-1 text-sm"><li v-for="(d, i) in r.backlinks.topDomains" :key="`${i}-${d.domain}`" class="flex justify-between gap-2" :class="lb(i, r.backlinks.topDomains.length)"><span class="truncate">{{ d.domain }}</span><b>{{ d.backlinks }}</b></li></ul></div>
      </div>
      <!-- Not part of the plan: the subtitle above says so, and this says what it would show. -->
      <p v-if="leftOut('backlinks')" class="flex items-start gap-2 text-sm text-muted-foreground">
        <AppIcon name="lock" class="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          {{ tx('Total links, linking websites, top anchor text and what they show.') }}
          <DashModuleOffer v-if="noScan" module="scan" class="font-bold text-primary hover:underline" />
          <NuxtLink v-else-if="!inMyPlan('backlinks')" to="/app/billing" class="font-bold text-primary hover:underline">{{ tx('See plans') }}</NuxtLink>
        </span>
      </p>
      <p v-if="geo?.backlinks" class="mt-3 text-sm">{{ geo.backlinks.assessment }}</p>
    </DashCard>

    <!-- Site audit: what is switched on, and which AI crawlers may read the website. -->
    <DashCard dense id="audit" class="mt-3" collapsible :title="tx('Site settings')">
      <div class="grid gap-4 lg:grid-cols-2">
        <ul class="space-y-1.5 text-sm">
          <li v-for="(f, i) in [
            { ok: r.facts.https, text: r.facts.https ? tx('HTTPS is on') : tx('No HTTPS') },
            { ok: r.facts.httpToHttps, text: r.facts.httpToHttps ? tx('http:// forwards to https://') : tx('http:// does not forward to https://') },
            { ok: r.facts.robotsTxt, text: r.facts.robotsTxt ? tx('robots.txt found') : tx('No robots.txt') },
            { ok: r.facts.sitemap.found, text: r.facts.sitemap.found ? tx('Sitemap with {count} pages', { count: r.facts.sitemap.urls }) : tx('No sitemap found') },
            { ok: r.facts.llmsTxt, optional: true, text: r.facts.llmsTxt ? tx('llms.txt found (an optional extra)') : tx('No llms.txt (an optional extra)') },
            { ok: !!r.facts.lang, text: r.facts.lang ? tx('Page language: {language}', { language: r.facts.lang }) : tx('Page language not set') }
          ]" :key="f.text" class="flex items-center gap-2" :class="lb(i, 6)">
            <!-- A missing optional file is not a fault, so it gets a grey dash and not a red cross. -->
            <span v-if="'optional' in f && !f.ok" class="w-4 shrink-0 text-center font-bold leading-4 text-zinc-400" aria-hidden="true">–</span>
            <AppIcon v-else :name="f.ok ? 'check' : 'x'" class="h-4 w-4 shrink-0" :class="f.ok ? 'text-emerald-600' : 'text-rose-500'" />{{ f.text }}
          </li>
        </ul>
        <div>
          <p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('AI crawler access (robots.txt)') }}</p>
          <ul class="mt-2 flex flex-wrap gap-1.5"><li v-for="(b, i) in r.facts.aiBots" :key="`${i}-${b.bot}`" class="rounded-full px-2.5 py-1 text-xs font-bold" :class="[keptOutBots.includes(b.bot) ? 'bg-amber-100 text-amber-800' : b.allowed ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700', lb(i, r.facts.aiBots.length)]">{{ keptOutBots.includes(b.bot) ? tx('{bot} kept out by {platform}', { bot: b.bot, platform: r.facts.platform ?? '' }) : b.allowed ? tx('{bot} allowed', { bot: b.bot }) : tx('{bot} blocked', { bot: b.bot }) }}</li></ul>
          <p v-if="keptOutBots.length" class="mt-2 text-xs text-muted-foreground"><a href="#blocked" class="font-bold text-primary hover:underline">{{ tx('Why {platform} keeps them out', { platform: r.facts.platform ?? '' }) }}</a></p>
          <p class="mt-3 text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Broken links ({broken} of {checked} checked)', { broken: r.facts.brokenLinks.length, checked: r.facts.checkedLinks }) }}</p>
          <p v-if="r.facts.brokenLinks.length" class="mt-1 text-xs text-muted-foreground"><a href="#broken-links" class="font-bold text-primary hover:underline">{{ tx('The list is in Level 1.') }}</a></p>
        </div>
      </div>
    </DashCard>
  </div>
</template>
