<script setup lang="ts">
// The compare chart of the Pricing page once the product is sold in modules: one group of rows for each module on
// sale, and a column for each size. A module's first row is its price at each size; under SEO & GEO Scan one line
// says why its price grows with its size. What it says comes from moduleComparison (shared/utils/planCompare.ts),
// which reads the same numbers as the lists of the price picker.
//
// Built like PlanCompare.vue, which it replaces: the size names stay at the top of the screen while the chart is
// scrolled, on a phone a row's name sits on its own line above its three answers, and the roles make it a table for
// screen readers. The column of the size most customers take (POPULAR_SIZE) is highlighted, as Growth was there.
const props = defineProps<{ billing: BillingCycle }>()

const groups = computed(() => moduleComparison(props.billing, tx, usd => formatUsd(usd, uiTag()), n => n.toLocaleString(uiTag())))
const columns = (Object.keys(PLANS) as PlanId[]).map(id => ({ id, name: PLANS[id].name, popular: id === POPULAR_SIZE }))
// A light band down the whole column. On a phone too: there the three answers of a row sit side by side.
const band = (popular: boolean) => (popular ? 'bg-secondary/60' : '')

const grid = 'grid grid-cols-3 sm:grid-cols-[minmax(0,1.7fr)_repeat(3,minmax(0,1fr))]'
</script>

<template>
  <div role="table" :aria-label="tx('Compare the sizes')" class="rounded-3xl border border-border bg-white shadow-soft">
    <!-- Stays right under the website's header (65px high, app/components/AppHeader.vue) while the rows scroll. -->
    <div role="rowgroup" class="sticky top-[65px] z-10 rounded-t-3xl border-b border-border bg-white/95 backdrop-blur">
      <div role="row" :class="grid">
        <div role="columnheader" class="items-end px-6 py-4 text-xs font-bold uppercase tracking-wide text-muted-foreground max-sm:sr-only sm:flex">{{ tx('What you get') }}</div>
        <div v-for="c in columns" :key="c.id" role="columnheader" class="px-1 py-3 text-center sm:py-4" :class="band(c.popular)">
          <p class="text-sm font-extrabold sm:text-lg" :class="c.popular ? 'text-primary' : ''">{{ c.name }}</p>
          <p v-if="c.popular" class="mx-auto mt-1 w-fit rounded-full bg-primary px-2 text-[10px] font-extrabold leading-[18px] text-white sm:text-[11px]">{{ tx('Most popular') }}</p>
        </div>
      </div>
    </div>

    <div v-for="(g, gi) in groups" :key="g.title" role="rowgroup">
      <div role="row" class="bg-muted/50" :class="gi ? 'border-t border-border' : ''">
        <!-- A module's name is not uppercased: it is written the way it is everywhere else. -->
        <div role="columnheader" aria-colspan="4" class="px-4 py-2.5 text-primary sm:px-6" :class="g.module ? 'text-sm font-extrabold' : 'text-xs font-extrabold uppercase tracking-wide'">{{ g.title }}</div>
      </div>
      <div v-for="(row, ri) in g.rows" :key="row.label" role="row" class="border-t border-border/70" :class="grid">
        <div role="rowheader" class="col-span-3 px-4 pt-3 text-center text-sm font-semibold sm:col-span-1 sm:px-6 sm:py-3.5 sm:text-left sm:font-medium">{{ row.label }}</div>
        <div v-for="c in columns" :key="c.id" role="cell" class="flex items-center justify-center px-1 pb-3 pt-1.5 text-center text-sm sm:py-3.5" :class="band(c.popular)">
          <!-- A module's first row is its price: a little bigger, so it is found at a glance. -->
          <span v-if="typeof row.cells[c.id] === 'string'" class="font-bold" :class="g.module && ri === 0 ? 'whitespace-nowrap text-base font-extrabold' : ''">{{ row.cells[c.id] }}</span>
          <template v-else-if="row.cells[c.id]">
            <AppIcon name="check" class="h-5 w-5 text-primary" /><span class="sr-only">{{ tx('Included') }}</span>
          </template>
          <template v-else>
            <AppIcon name="x" class="h-4 w-4 text-zinc-300" /><span class="sr-only">{{ tx('Not included') }}</span>
          </template>
        </div>
      </div>
      <div v-if="g.note" role="row" class="border-t border-border/70">
        <p role="cell" aria-colspan="4" class="px-4 py-3 text-center text-xs leading-relaxed text-muted-foreground sm:px-6 sm:text-left sm:text-[13px]">{{ g.note }}</p>
      </div>
    </div>
  </div>
</template>
