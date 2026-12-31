<script setup lang="ts">
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
// Opens on the yearly price, like every plan picker. The sign-up box's "See plan details" link adds ?billing=monthly
// when the visitor has picked monthly there, so this page shows the prices they were just looking at.
const billing = ref<BillingCycle>(useRoute().query.billing === 'monthly' ? 'monthly' : DEFAULT_BILLING_CYCLE)
const { localPrice } = useUiLanguage()

const faqs = [
  { q: phrase('Can I try PostingExpress.ai before paying?'), a: phrase('Yes! Every plan starts with a 7-day free trial. You add a card, Apple Pay or Google Pay to start, but today\'s charge is $0. You are only charged when the 7 days end.') },
  { q: phrase('What do I get during the 7-day trial?'), a: phrase('Your own dashboard, 1 full scan, 1 quick refresh, and 3 AI articles, each with 1 AI picture. About 50% of each report section is readable and the rest is blurred. The full report opens with your first payment: when your free trial ends, or sooner if you pay now.') },
  { q: phrase('Can I cancel before I\'m charged?'), a: phrase('Yes. Cancel with one click in Plan & billing any time before day 7 and you pay nothing.') },
  { q: phrase('What happens when the trial ends?'), a: phrase('On day 7 your plan starts and you are charged its full price. You get the full report, full scans, weekly articles and autopilot.') },
  { q: phrase('Can I cancel anytime?'), a: phrase('Absolutely. There are no lock-in contracts. Cancel in one click from your dashboard whenever you like.') },
  { q: phrase('Do I keep all the articles if I cancel?'), a: phrase('Yes — every article published to your website belongs 100% to you forever.') }
]
// Once the product is sold in modules (SEO & GEO Scan, AI Content), the questions are about them: what the trial of
// each includes (the numbers come from the tables the server counts with), taking one alone, and moving up a size.
const modules = useModuleSales()
const moduleFaqs = computed(() => [
  { q: tx('Can I try PostingExpress.ai before paying?'), a: tx('Yes. You start with a 7-day free trial of the plans you pick. You add a card, Apple Pay or Google Pay to start, but today\'s charge is $0. You are only charged when the 7 days end.') },
  { q: tx('What do I get during the 7-day trial?'), a: tx('Your own dashboard. With SEO & GEO Scan: {full} full scan and {lite} quick refresh. About half of each report section is readable and the rest is blurred; the full report opens once SEO & GEO Scan is paid, when your free trial ends or sooner if you pay now. With AI Content: {articles} AI articles, each with {pictures} AI picture.', MODULE_TRIAL) },
  { q: tx('Can I cancel before I\'m charged?'), a: tx('Yes. Cancel with one click in Plan & billing any time before day 7 and you pay nothing.') },
  { q: tx('What happens when the trial ends?'), a: tx('On day 7 the plans you picked start and you are charged their full price. With SEO & GEO Scan the full report opens and your monthly scans start. With AI Content your monthly articles and Autopilot start.') },
  { q: tx('Can I take only SEO & GEO Scan, or only AI Content?'), a: tx('Yes. Each one is sold by itself and has its own size: {sizes}. You can add the other one later in Plan & billing.', { sizes: listInWords(Object.values(PLANS).map(p => p.name), tx) }) },
  { q: tx('What if I need more scans or articles?'), a: tx('Move that plan up a size in Plan & billing. The bigger size starts right away, and you pay only the difference for the days left until your renewal.') },
  { q: tx('Can I cancel anytime?'), a: tx('Absolutely. There are no lock-in contracts. Cancel in one click from your dashboard whenever you like.') },
  { q: tx('Do I keep all the articles if I cancel?'), a: tx('Yes — every article published to your website belongs 100% to you forever.') }
])
// "$39" in the page's description (shared/utils/sitePages.ts): the lowest price per month when billed yearly, of
// what is on sale.
const fromPrice = modules.value ? lowestModulePrice() : Math.min(...Object.values(PLANS).map(p => p.yearly))
useSeoPage({
  path: '/pricing',
  values: { fromPrice: `$${fromPrice}` },
  jsonLd: () => [faqLd(modules.value ? moduleFaqs.value : faqs.map(f => ({ q: tx(f.q), a: tx(f.a) })))]
})
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-4xl text-center">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3.5 py-1 text-xs font-bold text-primary">
          <AppIcon name="wallet" class="h-3.5 w-3.5" /> {{ tx('Simple pricing') }}
        </span>
        <h1 class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('PostingExpress.ai plans and pricing for small businesses') }}</h1>
        <p class="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
          {{ tx('No {amount}/month retainers. Start free, cancel anytime, and keep every article we write for you.', { amount: localPrice(2000) ?? formatUsd(2000, uiTag()) }) }}
        </p>

        <!-- Sold in modules, the switch is inside the "Pick your plans" box, in its top right corner (ModulePriceCards.vue). -->
        <div v-if="!modules" class="mt-8 inline-flex items-center rounded-full border border-border bg-white p-1 shadow-soft">
          <button type="button" class="rounded-full px-5 py-2 text-sm font-bold transition" :class="billing === 'monthly' ? 'bg-primary text-white' : 'text-muted-foreground'" @click="billing = 'monthly'">
            {{ tx('Monthly') }}
          </button>
          <button type="button" class="rounded-full px-5 py-2 text-sm font-bold transition" :class="billing === 'yearly' ? 'bg-primary text-white' : 'text-muted-foreground'" @click="billing = 'yearly'">
            {{ tx('Yearly') }} <span class="ml-1 rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">{{ tx('Save 20%') }}</span>
          </button>
        </div>
      </div>
    </section>

    <section class="px-4 py-16">
      <!-- The plan survey, for a visitor who is not sure what to take: once here, above the price cards, and once
           under the compare chart. Its suggestion lands in the picker of the cards. -->
      <PlanSurveyButton v-if="modules" :billing="billing" class="mb-8 sm:mb-10" />
      <PricingCards v-model:billing="billing" />
    </section>

    <!-- Every function, plan by plan. It follows the Monthly / Yearly switch at the top, like the cards. -->
    <section id="compare" class="scroll-mt-20 px-4 pb-16">
      <div class="mx-auto max-w-5xl">
        <template v-if="modules">
          <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('Compare the sizes') }}</h2>
          <p class="mx-auto mt-2 max-w-2xl text-center text-sm text-muted-foreground sm:text-base">{{ tx('What each size of each plan includes, side by side. A tick means it is included.') }}</p>
        </template>
        <template v-else>
        <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('Compare the plans') }}</h2>
        <p class="mx-auto mt-2 max-w-2xl text-center text-sm text-muted-foreground sm:text-base">{{ tx('Everything each plan includes, side by side. A tick means it is part of the plan.') }}</p>
        </template>
        <PlanCompare :billing="billing" class="mt-8" />
        <!-- The plan survey, for a visitor who read the chart and is still not sure: its suggestion lands in the
             price cards at the top, which come back into view. -->
        <PlanSurveyButton v-if="modules" :billing="billing" class="mt-10 sm:mt-12" />
      </div>
    </section>

    <section class="border-t border-border/70 bg-white px-4 py-16">
      <div class="mx-auto max-w-3xl">
        <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('Pricing questions') }}</h2>
        <div v-if="modules" class="mt-8 space-y-4">
          <div v-for="f in moduleFaqs" :key="f.q" class="rounded-2xl border border-border bg-cream/60 p-5">
            <h3 class="font-bold">{{ f.q }}</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ f.a }}</p>
          </div>
        </div>
        <div v-else class="mt-8 space-y-4">
          <div v-for="f in faqs" :key="f.q" class="rounded-2xl border border-border bg-cream/60 p-5">
            <h3 class="font-bold">{{ tx(f.q) }}</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(f.a) }}</p>
          </div>
        </div>
        <PageText tag="p" class="mt-6 text-center text-sm" link="font-bold text-primary underline underline-offset-2" :text="tx('[How to cancel your free trial](/cancellation-policy)')" />
        <PageText tag="p" class="mt-3 text-center text-sm" link="font-bold text-primary underline underline-offset-2" :text="tx('[Read customer reviews and case studies](/customer-stories)')" />
      </div>
    </section>

    <PageCta />
  </main>
</template>
