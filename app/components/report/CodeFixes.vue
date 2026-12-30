<script setup lang="ts">
// Level 2 of the report: what needs a change to the website's code. The reader sees at once what is wrong and why
// it matters. The code and the steps of each fix come once they have read the warning and typed the word (see
// ReportCodeGate). It opens with the scan's top fixes of this level ("Start here"). The lists under the fix cards
// are advice in plain sentences, with no code, and are always shown.
const { scan, r, seo, lb, platform, atLevel, issuesAt } = useReportView()

// The top fixes have their own box above, so they are not listed here again.
const top = computed(() => atLevel('code').filter(isTopFix))
const list = computed(() => atLevel('code').filter(f => !isTopFix(f)))
const issues = computed(() => issuesAt('code'))

// What Google's speed test suggests, for the phone and the desktop test. The speed numbers themselves are facts
// (Part 1); what to change is here. `i` is the test's place in the report, for the trial blur.
const speedTips = computed(() => r.value.performance.map((p, i) => ({ p, i })).filter(({ p }) => p.opportunities.length))
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`
const hasSpeed = computed(() => !!seo.value?.performance.actions.length || !!speedTips.value.length)

const empty = computed(() => !top.value.length && !list.value.length && !issues.value.length && !seo.value?.siteSettings.length && !hasSpeed.value)
</script>

<template>
  <div class="mt-3">
    <DashCard v-if="empty" dense>
      <!-- Without the written analysis (a quick refresh, a free check) an empty list does not mean there is nothing to fix. -->
      <p class="text-sm text-muted-foreground">{{ seo ? tx('Nothing to fix here. Nice work!') : tx('A full scan writes these fixes.') }}</p>
    </DashCard>

    <!-- Only the fix cards hold code and steps. With none of them (a quick refresh that has Google's speed
         suggestions and nothing else) the warning asks for no word: there is no code to show. -->
    <ReportCodeGate v-else v-slot="{ agreed }" :domain="scan.domain" :platform="platform" :pdf="`/api/scans/${scan.id}/pdf`" :plain="!top.length && !list.length">
      <ReportStartHere level="code" :sealed="!agreed" />

      <DashCard
        v-if="list.length" dense id="code-fixes" collapsible :class="{ 'mt-3': top.length }"
        :title="agreed ? tx('Code to paste') : tx('What needs a code change')"
        :subtitle="agreed ? tx('Copy each fix into your website, then tick it off. Your next scan checks the work.') : tx('What is wrong, and why it matters.')"
      >
        <ReportFixList :items="list" :level="list" :sealed="!agreed" />
      </DashCard>

      <DashCard v-if="seo && (issues.length || seo.siteSettings.length)" dense id="technical" class="mt-3" collapsible :title="tx('Technical issues')">
        <div class="grid gap-4 lg:grid-cols-2">
          <ReportIssues level="code" />
          <div v-if="seo.siteSettings.length">
            <p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Setting suggestions') }}</p>
            <ul class="mt-2 list-disc space-y-1 pl-5 text-sm"><li v-for="(s, i) in seo.siteSettings" :key="i" :class="lb(i, seo.siteSettings.length)">{{ s }}</li></ul>
          </div>
        </div>
      </DashCard>

      <DashCard v-if="hasSpeed" dense id="speed-actions" class="mt-3" collapsible :title="tx('Make your pages load faster')" :subtitle="tx('What to change so the speed numbers in the facts get better.')">
        <ul v-if="seo?.performance.actions.length" class="list-disc space-y-1 pl-5 text-sm"><li v-for="(a, i) in seo.performance.actions" :key="i" :class="lb(i, seo.performance.actions.length)">{{ a }}</li></ul>
        <template v-if="speedTips.length">
          <p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground" :class="{ 'mt-4': seo?.performance.actions.length }">{{ tx('What Google\'s speed test suggests') }}</p>
          <p class="mt-1 text-xs text-muted-foreground">{{ tx('The time beside each one is about how much faster the page loads once it is done.') }}</p>
          <div class="mt-2 grid gap-3 md:grid-cols-2">
            <div v-for="{ p, i } in speedTips" :key="p.strategy" class="rounded-2xl border border-border p-3" :class="lb(i, r.performance.length)">
              <p class="text-sm font-bold">{{ p.strategy === 'mobile' ? tx('Phone') : tx('Desktop') }}</p>
              <ul class="mt-2 space-y-1 text-xs"><li v-for="(o, j) in p.opportunities" :key="`${j}-${o.title}`" class="flex justify-between gap-2" :class="lb(j, p.opportunities.length)"><span>{{ o.title }}</span><b class="shrink-0">−{{ seconds(o.savingsMs) }}</b></li></ul>
            </div>
          </div>
        </template>
      </DashCard>
    </ReportCodeGate>
  </div>
</template>
