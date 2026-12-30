<script setup lang="ts">
// Part 5 of the report: background to look things up in. The AI platforms and every page we read.
// The platforms are the assistants this scan asked (see platformsFor), each with its result. A report whose scan
// asked none (a quick refresh, or one made before the tick list) lists the usual ones, without results.
const { scan, r, v, lb } = useReportView()

/** The list follows what the owner picked for this scan. */
const picked = computed(() => !!v.value && !!r.value.survey?.engines.length)
const resultOf = (engineId: string | null) => (engineId && v.value?.engines.find(e => e.id === engineId)) || null

/** The size this report's scan ran at. Missing in reports made before the size followed the plan. */
const aiLimits = computed(() => r.value.aiLimits ?? null)
/** Why an AI platform has no numbers in this report. */
function untestedText(engineId: string | null) {
  if (!engineId || !r.value.lockedEngines.length) return tx('Not tested')
  if (!aiLimits.value) return tx('Full analysis')
  const name = SCAN_ENGINES.find(e => e.id === engineId)?.name
  return name && r.value.lockedEngines.includes(name) ? tx('With a bigger plan') : tx('Not tested')
}
</script>

<template>
  <div>
    <DashCard dense id="platforms" class="mt-3" collapsible :open="false" :title="tx('Mainstream AI platforms')" :subtitle="picked ? tx('The AI assistants you picked for this scan.') : tx('Where each assistant gets its answers, which crawler to allow, and what it costs your customers.')">
      <div class="overflow-x-auto">
        <table class="w-full min-w-[720px] text-sm">
          <thead><tr class="text-left text-xs text-muted-foreground"><th class="py-1.5 font-semibold">{{ tx('Platform') }}</th><th class="font-semibold">{{ picked ? tx('Your result') : tx('Your status') }}</th><th class="font-semibold">{{ tx('Answers come from') }}</th><th class="font-semibold">{{ tx('Crawlers') }}</th><th class="font-semibold">{{ tx('Fees') }}</th><th class="font-semibold">{{ tx('Tip') }}</th></tr></thead>
          <tbody class="divide-y divide-border">
            <tr v-for="(p, i) in r.platforms" :key="`${i}-${p.name}`" class="align-top" :class="lb(i, r.platforms.length)">
              <td class="py-2 pr-3 font-bold">{{ p.name }}<span class="block text-[11px] font-normal text-muted-foreground">{{ p.owner }}</span></td>
              <td class="whitespace-nowrap pr-3 text-xs">
                <template v-if="resultOf(p.engine)">
                  <b class="block">{{ tx('{rate}% mentions', { rate: resultOf(p.engine)!.mentionRate }) }}</b>
                  <span class="block text-muted-foreground">{{ tx('Cited') }} {{ resultOf(p.engine)!.citationRate }}%</span>
                  <span class="block text-muted-foreground">{{ tx('Avg. position') }} {{ resultOf(p.engine)!.avgPosition ?? '–' }}</span>
                </template>
                <span v-else class="text-muted-foreground">{{ untestedText(p.engine) }}</span>
              </td>
              <td class="pr-3 text-xs">{{ tx(p.sources) }}</td>
              <td class="pr-3 text-xs">{{ p.crawlers.join(', ') || '–' }}</td>
              <td class="pr-3 text-xs">{{ tx(p.fees) }}</td>
              <td class="text-xs text-muted-foreground">{{ tx(p.tip) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </DashCard>

    <DashCard dense id="pages" class="mt-3" collapsible :open="false" :title="tx('Pages we read')" :subtitle="tx('{count} pages', { count: scan.pages?.length ?? 0 })">
      <div class="overflow-x-auto">
        <table class="w-full min-w-[640px] text-sm">
          <thead><tr class="text-left text-xs text-muted-foreground"><th class="py-1.5 font-semibold">{{ tx('Page') }}</th><th class="font-semibold">{{ tx('Status') }}</th><th class="font-semibold">H1</th><th class="font-semibold">{{ tx('Words') }}</th><th class="font-semibold">{{ tx('Photos w/o alt') }}</th><th class="font-semibold">{{ tx('Internal links') }}</th></tr></thead>
          <tbody class="divide-y divide-border">
            <tr v-for="(p, i) in scan.pages" :key="`${i}-${p.url}`" :class="lb(i, scan.pages!.length)">
              <td class="max-w-xs py-2 pr-3"><a :href="lb(i, scan.pages!.length) ? undefined : p.url" target="_blank" rel="noopener" class="block truncate font-semibold text-primary hover:underline">{{ p.title || p.url }}</a><span class="block truncate text-[11px] text-muted-foreground">{{ p.url }}</span></td>
              <td :class="(p.status ?? 0) >= 400 ? 'font-bold text-rose-600' : ''">{{ p.status }}</td>
              <td :class="p.h1 === 1 ? '' : 'font-bold text-amber-700'">{{ p.h1 }}</td>
              <td>{{ p.words }}</td>
              <td :class="p.imagesMissingAlt ? 'font-bold text-amber-700' : ''">{{ p.imagesMissingAlt }}</td>
              <td>{{ p.internalLinks }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </DashCard>
  </div>
</template>
