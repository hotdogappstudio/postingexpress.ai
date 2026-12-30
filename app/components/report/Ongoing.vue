<script setup lang="ts">
// Level 3 of the report: the work that has no single fix and takes weeks to show. Which keywords to go after, what
// to write, who should link to the website, and how to be the business AI assistants name.
// It opens with the scan's top fixes that are ongoing work ("build trusted backlinks"), see ReportStartHere.
// A plan is named as this account knows it (`sizeName`), and an account without SEO & GEO Scan (`noScan`) is
// offered it where the others are sent to the plans (see ReportFacts).
const { seo, geo, lb, leftOut, inMyPlan, issuesAt, noScan, sizeName } = useReportView()

const intentLabel = KEYWORD_INTENT_LABEL
/** UX suggestions belong to the written analysis, so they are only missed on a report that has one. */
const uxLeftOut = computed(() => !!seo.value && leftOut('ux'))
</script>

<template>
  <div>
    <ReportStartHere level="ongoing" class="mt-3" />

    <!-- A quick refresh has no written analysis, and the rest of this level is all written analysis. -->
    <DashCard v-if="!seo && !geo" dense class="mt-3">
      <p class="text-sm text-muted-foreground">{{ tx('This part comes from the written analysis, which this report does not have.') }}</p>
    </DashCard>

    <template v-if="seo">
      <!-- The keyword plan: which keyword belongs on which page. Where the website ranks today is in the facts. -->
      <DashCard dense id="keyword-plan" class="mt-3" collapsible :title="tx('Keyword research')" :subtitle="tx('Search volumes from Google data, mapped to the right landing page.')">
        <div class="overflow-x-auto">
          <table class="w-full min-w-[640px] text-sm">
            <thead><tr class="text-left text-xs text-muted-foreground"><th class="py-1.5 font-semibold">{{ tx('Keyword') }}</th><th class="font-semibold">{{ tx('Monthly searches') }}</th><th class="font-semibold">{{ tx('Intent') }}</th><th class="font-semibold">{{ tx('Landing page') }}</th><th class="font-semibold">{{ tx('What to do') }}</th></tr></thead>
            <tbody class="divide-y divide-border">
              <tr v-for="(k, i) in seo.keywords" :key="`${i}-${k.keyword}`" class="align-top" :class="lb(i, seo.keywords.length)">
                <td class="py-2 pr-3 font-bold">{{ k.keyword }} <span class="block text-[10px] font-semibold text-muted-foreground">{{ k.language }}</span></td>
                <td class="pr-3">{{ k.volume?.toLocaleString(uiTag()) ?? '–' }}</td>
                <td class="pr-3 capitalize">{{ tx(intentLabel[k.intent] ?? k.intent) }}</td>
                <td class="pr-3 text-xs">{{ k.landingPage }}</td>
                <td class="text-xs text-muted-foreground">{{ k.action }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </DashCard>

      <!-- Content: what to write next, and how. Improvements to the pages that exist are in Level 1. -->
      <DashCard dense id="content" class="mt-3" collapsible :title="tx('Content plan')">
        <div class="grid gap-4 lg:grid-cols-2">
          <div>
            <p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Content intent research') }}</p>
            <ul class="mt-2 space-y-2"><li v-for="(c, i) in seo.contentIntent" :key="`${i}-${c.intent}`" class="rounded-xl border border-border p-3 text-sm" :class="lb(i, seo.contentIntent.length)"><p class="font-bold">{{ c.intent }}</p><p class="mt-0.5 text-xs text-muted-foreground">{{ c.whatUsersWant }}</p><p class="mt-1 text-xs"><b>{{ tx('Create:') }}</b> {{ c.contentToCreate }}</p></li></ul>
          </div>
          <div>
            <p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Writing guidelines') }}</p>
            <dl class="mt-2 space-y-1.5 text-sm"><div><dt class="inline font-bold">{{ tx('Tone:') }}{{ ' ' }}</dt><dd class="inline">{{ seo.contentGuidelines.tone }}</dd></div><div><dt class="inline font-bold">{{ tx('Length:') }}{{ ' ' }}</dt><dd class="inline">{{ seo.contentGuidelines.wordCount }}</dd></div></dl>
            <p class="mt-2 text-xs font-bold">{{ tx('Structure') }}</p><ul class="list-disc space-y-0.5 pl-5 text-sm"><li v-for="(s, i) in seo.contentGuidelines.structure" :key="i" :class="lb(i, seo.contentGuidelines.structure.length)">{{ s }}</li></ul>
            <p class="mt-2 text-xs font-bold">{{ tx('Always include') }}</p><ul class="list-disc space-y-0.5 pl-5 text-sm"><li v-for="(s, i) in seo.contentGuidelines.mustInclude" :key="i" :class="lb(i, seo.contentGuidelines.mustInclude.length)">{{ s }}</li></ul>
          </div>
        </div>
      </DashCard>
    </template>

    <!-- Backlinks: what to do about the numbers in the facts. -->
    <DashCard v-if="geo?.backlinks" dense id="backlink-advice" class="mt-3" collapsible :title="tx('Backlinks')" :subtitle="tx('Links from other websites. They are earned over months, not added in a day.')">
      <div class="grid gap-4 lg:grid-cols-2">
        <div><p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Anchor text & link optimisation') }}</p><ul class="mt-2 list-disc space-y-1 pl-5 text-sm"><li v-for="(a, i) in geo.backlinks.anchorText" :key="i" :class="lb(i, geo.backlinks.anchorText.length)">{{ a }}</li></ul></div>
        <div><p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Link profile notes (incl. non-contextual)') }}</p><ul class="mt-2 list-disc space-y-1 pl-5 text-sm"><li v-for="(a, i) in geo.backlinks.linkBuilding" :key="i" :class="lb(i, geo.backlinks.linkBuilding.length)">{{ a }}</li></ul></div>
      </div>
    </DashCard>

    <!-- GEO: how to be the business AI assistants name. The FAQs and the comparison table to publish are in Level 1. -->
    <DashCard v-if="geo" dense id="geo" class="mt-3" collapsible :title="tx('GEO: get recommended by AI')">
      <div id="ai-actions" class="scroll-mt-28">
        <p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('AI visibility') }}</p>
        <ul class="mt-2 list-disc space-y-1 pl-5 text-sm"><li v-for="(a, i) in geo.visibility.actions" :key="i" :class="lb(i, geo.visibility.actions.length)">{{ a }}</li></ul>
      </div>
      <div class="mt-3 grid gap-4 lg:grid-cols-2">
        <div><p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('SEO foundation for GEO') }}</p><ul class="mt-2 list-disc space-y-1 pl-5 text-sm"><li v-for="(s, i) in geo.foundation" :key="i" :class="lb(i, geo.foundation.length)">{{ s }}</li></ul></div>
        <div><p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Content structure (table of contents, paragraphs)') }}</p><ul class="mt-2 list-disc space-y-1 pl-5 text-sm"><li v-for="(s, i) in geo.contentStructure" :key="i" :class="lb(i, geo.contentStructure.length)">{{ s }}</li></ul></div>
      </div>
      <p class="mt-3 text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Local-language conversation keywords') }}</p>
      <ul class="mt-2 flex flex-wrap gap-1.5"><li v-for="(k, i) in geo.localKeywords" :key="`${i}-${k.keyword}`" class="rounded-full border border-border px-2.5 py-1 text-xs" :class="lb(i, geo.localKeywords.length)" :title="k.note"><b>{{ k.keyword }}</b> <span class="text-muted-foreground">{{ k.language }}</span></li></ul>
    </DashCard>

    <!-- How the website is put together: bigger changes than a setting or a line of code. -->
    <DashCard v-if="seo" dense id="structure" class="mt-3" collapsible :title="tx('Site structure')">
      <div class="grid gap-4 lg:grid-cols-2">
        <div><p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Site structure') }}</p><ul class="mt-2 list-disc space-y-1 pl-5 text-sm"><li v-for="(s, i) in seo.siteStructure" :key="i" :class="lb(i, seo.siteStructure.length)">{{ s }}</li></ul></div>
        <div><p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Site architecture') }}</p><ul class="mt-2 list-disc space-y-1 pl-5 text-sm"><li v-for="(s, i) in seo.architecture.suggestions" :key="i" :class="lb(i, seo.architecture.suggestions.length)">{{ s }}</li></ul></div>
      </div>
      <template v-if="issuesAt('ongoing').length">
        <p class="mb-2 mt-3 text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Technical issues') }}</p>
        <ReportIssues level="ongoing" />
      </template>
    </DashCard>

    <DashCard dense v-if="seo?.ux" id="ux" class="mt-3" collapsible :title="tx('UX & UI suggestions')">
      <ul class="list-disc space-y-1 pl-5 text-sm"><li v-for="(u, i) in seo.ux" :key="i" :class="lb(i, seo.ux.length)">{{ u }}</li></ul>
    </DashCard>
    <!-- Not part of the plan this report is read on, or the one its scan ran on. -->
    <DashCard dense v-else-if="uxLeftOut" id="ux" class="mt-3" collapsible :title="tx('UX & UI suggestions')" :subtitle="inMyPlan('ux') ? tx('This scan ran on a plan without UX suggestions. Run a new full scan to get them.') : tx('UX suggestions are part of the {plans} plans.', { plans: plansWith('ux', tx, sizeName) })">
      <p class="flex items-start gap-2 text-sm text-muted-foreground">
        <AppIcon name="lock" class="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          {{ tx('Ways to make your website easier to use: speed, phone layout, structure and calls to action.') }}
          <DashModuleOffer v-if="noScan" module="scan" class="font-bold text-primary hover:underline" />
          <NuxtLink v-else-if="!inMyPlan('ux')" to="/app/billing" class="font-bold text-primary hover:underline">{{ tx('See plans') }}</NuxtLink>
        </span>
      </p>
    </DashCard>
  </div>
</template>
