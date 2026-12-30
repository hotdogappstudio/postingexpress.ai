<script setup lang="ts">
// The compare chart of the Pricing page: every function is one row and every plan one column, with a tick, a cross
// or the plan's own number. What it says comes from planComparison (shared/utils/planCompare.ts), which reads the
// same numbers as the pricing cards.
//
// The plan names and prices stay at the top of the screen while the chart is scrolled, so a column can always be
// told from the others. On a phone there is no room for a fourth column: a function's name sits on its own line,
// above its three answers.
//
// It is a table for screen readers too (the roles), built from boxes because a real table cannot put a row's name
// above its cells on a phone.
const props = defineProps<{ billing: BillingCycle }>()
// Once the product is sold in modules the chart is ModuleCompare.vue, and everything below is the chart of the
// plans sold before them.
const modules = useModuleSales()

const { localPrices } = useUiLanguage()

const groups = computed(() => planComparison(tx))
// The same prices as the cards: the visitor's own currency where there is one (HK$ then NT$ in Traditional Chinese),
// US$ in English.
const columns = computed(() => (Object.keys(PLANS) as PlanId[]).map((id) => {
  const usd = planMonthlyPrice(id, props.billing)
  const local = localPrices(usd)
  return { id, name: PLANS[id].name, popular: id === 'growth', prices: local.length ? local : [formatUsd(usd, uiTag())] }
}))

const grid = 'grid grid-cols-3 sm:grid-cols-[minmax(0,1.7fr)_repeat(3,minmax(0,1fr))]'
</script>

<template>
  <ModuleCompare v-if="modules" :billing="billing" />
  <div v-else role="table" :aria-label="tx('Compare the plans')" class="rounded-3xl border border-border bg-white shadow-soft">
    <!-- Stays right under the website's header (65px high, app/components/AppHeader.vue) while the rows scroll. -->
    <div role="rowgroup" class="sticky top-[65px] z-10 rounded-t-3xl border-b border-border bg-white/95 backdrop-blur">
      <div role="row" :class="grid">
        <div role="columnheader" class="items-end px-6 py-4 text-xs font-bold uppercase tracking-wide text-muted-foreground max-sm:sr-only sm:flex">{{ tx('What you get') }}</div>
        <div v-for="c in columns" :key="c.id" role="columnheader" class="px-1 py-3 text-center sm:py-4" :class="c.popular ? 'sm:bg-secondary/50' : ''">
          <p class="text-sm font-extrabold sm:text-lg" :class="c.popular ? 'text-primary' : ''">{{ c.name }}</p>
          <p v-for="price in c.prices" :key="price" class="text-[11px] font-semibold leading-4 text-muted-foreground sm:text-sm sm:leading-5">{{ price }} {{ tx('/ month') }}</p>
        </div>
      </div>
    </div>

    <div v-for="(g, gi) in groups" :key="g.title" role="rowgroup">
      <div role="row" class="bg-muted/50" :class="gi ? 'border-t border-border' : ''">
        <div role="columnheader" aria-colspan="4" class="px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide text-primary sm:px-6">{{ g.title }}</div>
      </div>
      <div v-for="row in g.rows" :key="row.label" role="row" class="border-t border-border/70" :class="grid">
        <div role="rowheader" class="col-span-3 px-4 pt-3 text-center text-sm font-semibold sm:col-span-1 sm:px-6 sm:py-3.5 sm:text-left sm:font-medium">{{ row.label }}</div>
        <div v-for="c in columns" :key="c.id" role="cell" class="flex items-center justify-center px-1 pb-3 pt-1.5 text-center text-sm sm:py-3.5" :class="c.popular ? 'sm:bg-secondary/50' : ''">
          <span v-if="typeof row.cells[c.id] === 'string'" class="font-bold">{{ row.cells[c.id] }}</span>
          <template v-else-if="row.cells[c.id]">
            <AppIcon name="check" class="h-5 w-5 text-primary" /><span class="sr-only">{{ tx('Included') }}</span>
          </template>
          <template v-else>
            <AppIcon name="x" class="h-4 w-4 text-zinc-300" /><span class="sr-only">{{ tx('Not included') }}</span>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
