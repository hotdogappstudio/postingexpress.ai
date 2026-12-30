<script setup lang="ts">
// `fold` is for the home page, which is long on a phone: under 640px each plan is a short card with its name and
// price, one under the other, so the three prices are read at a glance. "See plan details" opens a card's list of
// what is included and its button. Wider screens, and the Pricing page (which does not switch it on), show every
// plan in full as they always did.
const props = defineProps<{ billing: 'monthly' | 'yearly', fold?: boolean }>()
// The module cards hold the monthly or yearly switch themselves, and hand the choice back to the page (v-model:billing).
const emit = defineEmits<{ 'update:billing': [cycle: 'monthly' | 'yearly'] }>()
// Once the product is sold in modules the cards are ModulePriceCards.vue (the module picker), and everything below
// is the three cards of the plans sold before them.
const modules = useModuleSales()

const { localPrice, localPrices } = useUiLanguage()
const tag = computed(() => uiTag())

// The plans whose details a phone visitor opened. Every card starts closed, and opening one leaves the others as
// they are, so two plans can be open to compare them.
const opened = reactive<Partial<Record<PlanId, boolean>>>({})
/** Classes for the part of a card that is folded away on a phone until the visitor opens it. */
const folded = (id: PlanId) => (props.fold && !opened[id] ? 'max-sm:hidden' : '')

// planFeatures puts each row into words with tx(), so the rows are in the reader's language.
const plans = computed(() => (Object.keys(PLANS) as PlanId[]).map(id => {
  const usd = planMonthlyPrice(id, props.billing)
  const local = localPrices(usd)
  const saveUsd = (PLANS[id].monthly - PLANS[id].yearly) * 12
  // {amount} already includes the currency sign ("US$120", or "HK$900 (NT$3,960)"), so the phrase has no extra $.
  const saveLine = props.billing === 'yearly'
    ? tx('Billed yearly · Save {amount}/year', { amount: localPrice(saveUsd) ?? formatUsd(saveUsd, tag.value) })
    : null
  return {
    id, ...PLANS[id], popular: id === 'growth', features: planFeatures(id, tx),
    // One line for each price, all the same size: HK$ then NT$ in Traditional Chinese, the one local price in the
    // other languages, US$ in English.
    prices: local.length ? local : [formatUsd(usd, tag.value)],
    usdUnder: local.length ? formatUsd(usd, tag.value) : null,
    saveLine
  }
}))
</script>

<template>
  <ModulePriceCards v-if="modules" :billing="billing" :fold="fold" @update:billing="emit('update:billing', $event)" />
  <div v-else class="mx-auto grid max-w-6xl gap-6 lg:grid-cols-3" :class="fold ? 'max-sm:gap-4' : ''">
    <div v-for="p in plans" :key="p.id" class="relative flex flex-col rounded-3xl border bg-white p-7 shadow-soft" :class="[p.popular ? 'border-primary ring-2 ring-primary/20' : 'border-border', fold ? 'max-sm:p-5' : '']">
      <span v-if="p.popular" class="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3.5 py-1 text-xs font-extrabold text-white">{{ tx('Most popular') }}</span>
      <!-- The name, who the plan is for and the price. A folded card on a phone puts the price to the right of the
           name, so a closed card is short; everywhere else they are one under the other. -->
      <div :class="fold ? 'max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-start max-sm:gap-x-3' : ''">
        <h3 class="text-xl font-extrabold" :class="fold ? 'max-sm:leading-9' : ''">{{ p.name }}</h3>
        <p class="mt-1.5 text-sm text-muted-foreground" :class="fold ? 'max-sm:col-span-2 max-sm:row-start-2 max-sm:mt-1' : ''">{{ tx(p.tagline) }}</p>
        <div class="mt-6" :class="fold ? 'max-sm:col-start-2 max-sm:row-start-1 max-sm:mt-0' : ''">
          <div v-for="price in p.prices" :key="price" class="flex items-baseline gap-1" :class="fold ? 'max-sm:justify-end' : ''">
            <span class="text-4xl font-extrabold text-foreground" :class="fold ? 'max-sm:text-3xl' : ''">{{ price }}</span>
            <span class="text-sm font-semibold text-muted-foreground">{{ tx('/ month') }}</span>
          </div>
          <p v-if="p.usdUnder" class="mt-1 text-sm font-normal text-muted-foreground" :class="fold ? 'max-sm:mt-0 max-sm:text-right' : ''">{{ p.usdUnder }}</p>
        </div>
        <p v-if="p.saveLine" class="mt-1 text-xs font-semibold text-emerald-700" :class="fold ? 'max-sm:col-span-2' : ''">{{ p.saveLine }}</p>
      </div>

      <!-- Opens and closes the rest of a folded card. Only on a phone. -->
      <button v-if="fold" type="button" class="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full border border-border bg-cream py-2 text-sm font-bold text-primary transition hover:bg-secondary sm:hidden" :aria-expanded="!!opened[p.id]" :aria-controls="`plan-${p.id}-details`" @click="opened[p.id] = !opened[p.id]">
        {{ opened[p.id] ? tx('Hide plan details') : tx('See plan details') }}
        <AppIcon name="chevron" class="h-4 w-4 transition-transform" :class="opened[p.id] ? 'rotate-180' : ''" />
      </button>

      <ul :id="`plan-${p.id}-details`" class="mt-6 flex-1 space-y-3 text-sm" :class="[folded(p.id), fold ? 'max-sm:mt-4' : '']">
        <!-- Every card has the same rows in the same order. What a plan does not include is grayed and crossed out.
             The words in bold are what differs from one plan to the next (the **marks** in planFeatures). -->
        <li v-for="f in p.features" :key="f.text" class="flex items-start gap-2.5">
          <AppIcon :name="f.included ? 'check' : 'x'" class="mt-0.5 h-4 w-4 shrink-0" :class="f.included ? 'text-primary' : 'text-zinc-300'" />
          <PageText v-if="f.included" tag="span" bold="font-extrabold text-foreground" :text="f.text" />
          <span v-else class="text-zinc-400"><span class="sr-only">{{ tx('Not included:') }} </span><s>{{ plainPageText(f.text) }}</s></span>
        </li>
      </ul>

      <NuxtLinkLocale to="/#start" class="mt-8 flex flex-col items-center justify-center rounded-full px-3 py-2.5 text-center transition" :class="[p.popular ? 'bg-primary text-white shadow-pop hover:-translate-y-0.5' : 'border border-border bg-cream hover:bg-secondary', folded(p.id), fold ? 'max-sm:mt-5' : '']">
        <span class="text-sm font-bold">{{ tx('Start 7-day free trial') }}</span>
        <TrialCancelLine class="mt-0.5" :tone="p.popular ? 'light' : 'dark'" />
      </NuxtLinkLocale>
    </div>
  </div>
</template>
