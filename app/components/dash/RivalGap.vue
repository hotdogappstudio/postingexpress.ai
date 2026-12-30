<script setup lang="ts">
/**
 * "Competitor gap", on the Google Search tab: the keywords the owner's competitors are found for on Google's first
 * two pages and the website is not found for at all (see shared/utils/rivalGap.ts).
 *
 * The competitors are the ones named as a website address in the survey before a full scan. The list is measured in
 * that scan and kept with its report, so opening this page costs nothing. It is part of the plans that include
 * `rivals` (see PLAN_EXTRAS): on the others the server sends the report without it.
 *
 * Released on 28 December 2026, so it carries the "Beta" label (see .cursor/rules/beta-before-new.mdc).
 */
const props = defineProps<{
  /** The list of the latest scan's report. Missing when that scan has none. */
  gap?: RivalGapData
  /** The account's plan does not include it. */
  needsPlan: boolean
  /** The class that blurs a row of a free-trial report (see useSiteScan). */
  blur: (index: number, total: number) => string
}>()

const ROWS = 8
const all = ref(false)
watch(() => props.gap, () => { all.value = false })
const rows = computed(() => props.gap?.rows ?? [])
const shown = computed(() => all.value ? rows.value : rows.value.slice(0, ROWS))

/** Why there is no list, or 'rows' when there is one. */
const state = computed(() => {
  const g = props.gap
  if (props.needsPlan) return 'plan'
  if (!g) return 'unmeasured'
  if (!g.available) return 'failed'
  if (!g.rivals.length) return g.skipped.length ? 'names' : 'nobody'
  return g.rows.length ? 'rows' : 'empty'
})

const rivals = computed(() => listInWords(props.gap?.rivals ?? [], tx))
const skipped = computed(() => listInWords(props.gap?.skipped ?? [], tx))
const measured = computed(() => {
  const at = props.gap?.measuredAt ? new Date(props.gap.measuredAt) : null
  return at && !Number.isNaN(at.getTime()) ? at.toLocaleDateString(uiTag('en-GB'), { day: 'numeric', month: 'short', year: 'numeric' }) : ''
})

const message = computed(() => {
  switch (state.value) {
    case 'plan': return tx('Competitor gap is part of the {plans} plans.', { plans: plansWith('rivals', tx) })
    case 'unmeasured': return tx('Not measured yet. Run a new full scan and give the website addresses of your competitors. This list then shows the keywords they are found for on Google and you are not.')
    case 'failed': return tx('Your competitors could not be compared this time. Run a new full scan to try again.')
    case 'nobody': return tx('You named no competitors before your last full scan. Run a new full scan and give their website addresses, like shop.com.')
    case 'names': return tx('The competitors you named ({names}) have no website address we could look up, so they cannot be compared on Google. Run a new full scan and give their website addresses, like shop.com.', { names: skipped.value })
    case 'empty': return tx('Our keyword database knows no keyword in your market where one of these websites is in Google\'s top 20 and yours is not found: {rivals}. That is common when websites are new or small.', { rivals: rivals.value })
    default: return ''
  }
})
/** Under the list: who was compared, when, and what the list holds. */
const source = computed(() => measured.value
  ? tx('Compared with {rivals} on {date}. Only keywords where they are in Google\'s top 20 and your website is not found in the first 100 results.', { rivals: rivals.value, date: measured.value })
  : tx('Compared with {rivals}. Only keywords where they are in Google\'s top 20 and your website is not found in the first 100 results.', { rivals: rivals.value }))
const notCompared = computed(() => props.gap?.skipped.length && state.value !== 'names'
  ? tx('Not compared: {names}. Only a competitor given as a website address, like shop.com, can be compared on Google.', { names: skipped.value })
  : '')

const note = (r: RivalGapRow) => [
  r.volume != null ? tx('{count} searches a month', { count: r.volume.toLocaleString(uiTag()) }) : '',
  r.intent ? tx(KEYWORD_INTENT_LABEL[r.intent] ?? r.intent) : '',
  r.rival
].filter(Boolean).join(' · ')
const isWebAddress = (address: string | null) => !!address && /^https?:\/\//i.test(address)
</script>

<template>
  <DashCard id="gap" :title="tx('Competitor gap')" :subtitle="tx('Keywords your rivals rank for, but you don\'t yet.')">
    <template #badge><span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span></template>

    <template v-if="state === 'rows'">
      <ul class="divide-y divide-border">
        <li v-for="(r, i) in shown" :key="`${i}-${r.keyword}`" class="flex items-center gap-3 py-2.5" :class="blur(i, rows.length)">
          <div class="min-w-0 flex-1">
            <p class="text-sm font-semibold [overflow-wrap:anywhere]">{{ r.keyword }}</p>
            <p class="text-xs text-muted-foreground [overflow-wrap:anywhere]">
              {{ note(r) }}
              <template v-if="isWebAddress(r.url) && !blur(i, rows.length)"> · <a :href="r.url!" target="_blank" rel="noopener noreferrer" class="whitespace-nowrap font-bold text-primary hover:underline">{{ tx('See their page') }}</a></template>
            </p>
          </div>
          <span class="inline-grid h-7 min-w-7 shrink-0 place-items-center rounded-lg px-1.5 text-xs font-extrabold" :class="r.rank <= 3 ? 'bg-sky-500 text-white' : r.rank <= 10 ? 'bg-sky-100 text-sky-700' : 'bg-muted'" :title="tx('Their position on Google')">{{ r.rank.toLocaleString(uiTag()) }}<span class="sr-only"> {{ tx('Their position on Google') }}</span></span>
        </li>
      </ul>
      <button v-if="rows.length > ROWS" type="button" :aria-expanded="all" class="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-bold text-primary hover:bg-secondary" @click="all = !all">
        <AppIcon name="chevron" class="h-3.5 w-3.5 transition" :class="all && 'rotate-180'" />{{ all ? tx('Show fewer') : tx('Show all {count}', { count: rows.length }) }}
      </button>
      <p class="mt-3 text-xs text-muted-foreground [overflow-wrap:anywhere]">{{ tx('The number on the right is their position on Google.') }} {{ source }}</p>
    </template>

    <p v-else class="text-sm [overflow-wrap:anywhere]" :class="state === 'failed' ? 'font-semibold text-rose-600' : 'text-muted-foreground'">
      {{ message }}
      <NuxtLink v-if="state === 'plan'" to="/app/billing" class="font-bold text-primary hover:underline">{{ tx('See plans') }}</NuxtLink>
    </p>
    <p v-if="notCompared" class="mt-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">{{ notCompared }}</p>
  </DashCard>
</template>
