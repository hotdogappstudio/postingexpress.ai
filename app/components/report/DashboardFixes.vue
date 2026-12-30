<script setup lang="ts">
// Level 1 of the report: what can be fixed today in the settings of the tool the website is built with, no code.
// First the scan's top fixes of this level ("Start here"), then the fixes with the text to paste and the clicks to
// get there, then the lists to work through by hand.
const { scan, r, seo, geo, locked, lb, atLevel, issuesAt, isLatest, latestId } = useReportView()

// The top fixes have their own box above, so they are not listed here again.
const list = computed(() => atLevel('dashboard').filter(f => !isTopFix(f)))
const groups = computed(() => FIX_GROUPS.map(g => ({ ...g, items: list.value.filter(f => f.group === g.id) })).filter(g => g.items.length))
const hasRewrites = computed(() => !!r.value.rag?.pages.some(p => p.weak.length))
</script>

<template>
  <div>
    <!-- Emails sent before the levels link to "#fixes": they still land here, where the fixes now start. -->
    <span id="fixes" class="block scroll-mt-28" aria-hidden="true" />
    <ReportStartHere level="dashboard" class="mt-3" />

    <!-- Fixes to paste: site files, titles and descriptions, photo descriptions, headings. -->
    <DashCard dense id="onpage" class="mt-3" collapsible :title="tx('Fixes with the text to paste')" :subtitle="tx('Copy each fix into your website, then tick it off. Your next scan checks the work.')">
      <TextParts v-if="!isLatest && latestId" tag="p" class="mb-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900" :text="tx('This is an older report. Tick your fixes off on your {link}.')">
        <template #link><NuxtLink :to="`/app/report/${latestId}#level1`" class="font-bold underline">{{ tx('latest report') }}</NuxtLink></template>
      </TextParts>
      <p v-if="isLatest && scan.level === 'lite'" class="mb-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">{{ tx('Your latest scan was a quick refresh, which skips the written analysis. A full scan adds new titles, image descriptions and structured data to this list.') }}</p>
      <!-- Without the written analysis (a quick refresh, a free check) an empty list does not mean there is nothing to fix. -->
      <p v-if="!list.length" class="text-sm text-muted-foreground">{{ seo ? tx('Nothing to fix here. Nice work!') : tx('A full scan writes these fixes.') }}</p>
      <section v-for="g in groups" :key="g.id" class="mb-5 last:mb-0">
        <h3 class="mb-2 flex items-center gap-2 text-sm font-extrabold"><AppIcon :name="g.icon" class="h-4 w-4 text-primary" />{{ tx(g.label) }}<span class="text-xs font-bold text-muted-foreground">{{ g.items.length }}</span></h3>
        <ReportFixList :items="g.items" :level="list" />
      </section>
    </DashCard>

    <!-- Technical issues the analysis marked as a settings change (scans made since the levels exist). -->
    <DashCard v-if="issuesAt('dashboard').length" dense id="settings-issues" class="mt-3" collapsible :title="tx('Technical issues')" :subtitle="tx('These are fixed in your website\'s settings.')">
      <ReportIssues level="dashboard" />
    </DashCard>

    <DashCard v-if="r.facts.brokenLinks.length" dense id="broken-links" class="mt-3" collapsible :title="tx('Broken links ({broken} of {checked} checked)', { broken: r.facts.brokenLinks.length, checked: r.facts.checkedLinks })" :subtitle="tx('Open the page each link is on, then correct the link or remove it. If the page moved, forward its old address to the new one.')">
      <ul class="space-y-1 text-xs"><li v-for="(b, i) in r.facts.brokenLinks.slice(0, 12)" :key="`${i}-${b.to}`" class="truncate" :class="lb(i, r.facts.brokenLinks.length)"><b class="text-rose-600">{{ b.status || tx('error') }}</b> {{ b.to }} <span class="text-muted-foreground">{{ tx('(linked from {page})', { page: b.from }) }}</span></li></ul>
    </DashCard>

    <DashCard v-if="seo?.architecture.internalLinking.length" dense id="internal-links" class="mt-3" collapsible :title="tx('Internal links to add')" :subtitle="tx('Links from one of your pages to another. They show Google and AI which pages belong together.')">
      <!-- How a line is read and what to do with it: the lines alone do not say. -->
      <div class="mb-3 rounded-xl bg-muted/50 px-3.5 py-2.5 text-xs leading-relaxed">
        <p class="font-bold">{{ tx(INTERNAL_LINKS_HELP.read) }}</p>
        <p class="mt-2">{{ tx(INTERNAL_LINKS_HELP.todo) }}</p>
        <ol class="mt-1 list-decimal space-y-0.5 pl-5"><li v-for="s in INTERNAL_LINKS_HELP.steps" :key="s">{{ tx(s) }}</li></ol>
        <p class="mt-2 text-muted-foreground">{{ tx(INTERNAL_LINKS_HELP.newPage) }}</p>
        <p class="mt-2 rounded-lg bg-white px-2.5 py-1.5 [overflow-wrap:anywhere]">{{ internalLinksExample(seo.architecture.internalLinking, tx) }}</p>
      </div>
      <ul class="list-disc space-y-1 pl-5 text-sm"><li v-for="(s, i) in seo.architecture.internalLinking" :key="i" :class="lb(i, seo.architecture.internalLinking.length)">{{ s }}</li></ul>
    </DashCard>

    <!-- Written for this website and ready to publish. -->
    <DashCard v-if="geo" dense id="faqs" class="mt-3" collapsible :title="tx('Structured FAQs')" :subtitle="tx('Written for your website and ready to publish. Add each one to the page it belongs to.')">
      <div class="space-y-2"><details v-for="(f, i) in geo.faqs" :key="`${i}-${f.question}`" class="rounded-xl border border-border p-3" :class="lb(i, geo.faqs.length)"><summary class="cursor-pointer text-sm font-bold">{{ f.question }}</summary><p class="mt-1.5 text-sm text-muted-foreground">{{ f.answer }}</p></details></div>
      <p class="mt-3 text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Comparison table to publish: {title}', { title: geo.comparisonTable.title }) }}</p>
      <div class="mt-2 overflow-x-auto">
        <table class="w-full min-w-[520px] text-sm">
          <thead><tr class="border-b border-border text-left"><th v-for="c in geo.comparisonTable.columns" :key="c" class="py-1.5 pr-3 text-xs font-bold">{{ c }}</th></tr></thead>
          <tbody class="divide-y divide-border"><tr v-for="(row, i) in geo.comparisonTable.rows" :key="i" :class="lb(i, geo.comparisonTable.rows.length)"><td v-for="(cell, j) in row" :key="j" class="py-1.5 pr-3">{{ cell }}</td></tr></tbody>
        </table>
      </div>
    </DashCard>

    <!-- The other half of "How AI reads your landing pages": the passages to rewrite, with a suggestion for each. -->
    <DashCard v-if="r.rag && hasRewrites" dense id="rewrites" class="mt-3" collapsible :title="tx('Passages to rewrite')" :subtitle="tx('The passages on your landing pages an AI assistant cannot quote by themselves, each with a suggested rewrite.')">
      <DashRagDiagnosis :rag="r.rag" :locked="locked" show="rewrites" />
    </DashCard>

    <DashCard v-if="seo?.contentEnhancements.length" dense id="enhancements" class="mt-3" collapsible :title="tx('Content enhancements')" :subtitle="tx('What to add to the pages you already have.')">
      <div class="grid gap-3 md:grid-cols-2"><div v-for="(c, i) in seo.contentEnhancements" :key="`${i}-${c.page}`" class="rounded-xl border border-border p-3" :class="lb(i, seo.contentEnhancements.length)"><p class="text-sm font-bold">{{ c.page }}</p><ul class="mt-1 list-disc space-y-0.5 pl-5 text-xs"><li v-for="(s, j) in c.suggestions" :key="j">{{ s }}</li></ul></div></div>
    </DashCard>
  </div>
</template>
