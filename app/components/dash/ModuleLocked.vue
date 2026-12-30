<script setup lang="ts">
/**
 * Shown in place of something that needs a module the account does not hold (see shared/utils/moduleTabs.ts): what
 * it does, the price and an "Add" button that opens Plan & billing with the module picked (`?add=`).
 *
 * - `hub`: the tab this card stands in for (the whole page of a locked tab). Its name and what it does are shown
 *   above the module's own line.
 * - `text`: a line of the page's own, shown in place of what the tab does (the "start a scan" controls of a report).
 * - `small`: one slim card among others (Home's offer of the module the account does not hold).
 * - `reason`: why it is locked: 'module' (the account does not hold the module), 'site' (the account holds it, and
 *   it does not work on this website: `domain`) or 'seat' (this person has no seat in it). Websites and people are
 *   counted per plan on an account sold in separate plans (see usePlanCover). A page does not have to say which:
 *   left out, the card works it out for the website being looked at, so the page of a locked tab shows the right
 *   card with the same line as before.
 *
 * Only a person who may change the plan sees the buttons; everyone else is told to ask the account owner.
 */
const props = defineProps<{
  module: ModuleId
  hub?: string
  text?: string
  small?: boolean
  reason?: 'module' | 'site' | 'seat'
  domain?: string
}>()

const { can } = useCan()
const { account } = useAuth()
const planCover = usePlanCover()
/** Why the card is shown: what the page said, else what is so for this person on the website being looked at. */
const why = computed(() => props.reason ?? planCover.whyNot(props.module) ?? 'module')
const website = computed(() => props.domain ?? planCover.site.value?.domain ?? '')
/** How many websites the plan works on at the size the account holds: said on the 'site' card. */
const siteLimit = computed(() => {
  const size = account.value?.modules[props.module]
  return size ? PLANS[size].siteLimit : 0
})
const name = computed(() => MODULES[props.module].name)
const tab = computed(() => (props.hub ? findHub(props.hub) : null))
const onSale = computed(() => moduleOnSale(props.module))
const mayBuy = computed(() => can('billing.plan'))
// The lowest price of the module (its smallest size, per month when the year is paid at once), from MODULES.
const price = computed(() => formatUsd(moduleFromPrice(props.module), uiTag()))
const to = computed(() => `/app/billing?add=${props.module}`)

const title = computed(() => why.value === 'site' ? tx('{module} does not work on {domain} in your plan', { module: name.value, domain: website.value })
  : why.value === 'seat' ? tx('You do not have a seat for {module}', { module: name.value })
    : tab.value ? tx('{tab} is part of {module}', { tab: tx(tab.value.label), module: name.value })
      : name.value)
/** The line under the title: what the tab does, or the page's own words. */
const lead = computed(() => why.value !== 'module' ? '' : props.text || (tab.value ? tx(tab.value.blurb) : ''))
/** What the 'site' card says it means: how many websites the plan works on, and that this one is not among them. */
const siteLead = computed(() => siteLimit.value === 1
  ? tx('{module} works on {limit} website in your plan, and another website is chosen for it. Nothing new is scanned, written or posted for {domain} until it is chosen. What you already have is kept.', { module: name.value, limit: siteLimit.value, domain: website.value })
  : tx('{module} works on {limit} websites in your plan, and other websites are chosen for it. Nothing new is scanned, written or posted for {domain} until it is chosen. What you already have is kept.', { module: name.value, limit: siteLimit.value, domain: website.value }))
const quietButtonClass = 'inline-flex h-10 items-center rounded-full border border-border bg-white px-5 text-sm font-bold hover:bg-muted'
// The card that stands in for a whole page carries the page's heading.
const heading = computed(() => props.small ? 'p' : tab.value ? 'h1' : 'h2')
const buttonClass = 'inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110'
</script>

<template>
  <section class="flex items-start gap-3.5 border border-violet-200 bg-secondary/60" :class="small ? 'rounded-2xl p-4' : 'rounded-3xl p-6 sm:p-8'" :data-module-locked="module" :data-lock-reason="why">
    <span v-if="tab && !small" class="hidden h-12 w-12 shrink-0 place-items-center rounded-2xl sm:grid" :class="tab.tone"><AppIcon :name="tab.icon" class="h-6 w-6" /></span>
    <div class="min-w-0 flex-1">
      <component :is="heading" class="flex items-start gap-2 font-extrabold" :class="small ? 'text-sm' : 'text-xl tracking-tight'">
        <AppIcon name="lock" class="shrink-0 text-primary" :class="small ? 'mt-0.5 h-4 w-4' : 'mt-1 h-5 w-5'" /><span class="min-w-0 [overflow-wrap:anywhere]">{{ title }}</span>
      </component>

      <template v-if="why === 'module'">
        <p v-if="lead" class="mt-2 text-sm" :class="small ? 'text-muted-foreground' : 'font-semibold'">{{ lead }}</p>
        <p class="mt-1 text-sm text-muted-foreground">{{ tx(MODULES[module].tagline) }}</p>
        <p v-if="!onSale" class="mt-4 text-sm font-semibold">{{ tx('{module} is not on sale yet.', { module: name }) }}</p>
        <div v-else class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <NuxtLink v-if="mayBuy" :to="to" :class="buttonClass">{{ tx('Add {module}', { module: name }) }}</NuxtLink>
          <p class="text-sm font-bold">{{ tx('From {price} a month, billed yearly', { price }) }}</p>
          <p v-if="!mayBuy" class="basis-full text-sm text-muted-foreground">{{ tx('Ask the account owner to add {module}.', { module: name }) }}</p>
        </div>
      </template>

      <!-- The account holds the plan, and it does not work on this website: choose the websites, or move up a size. -->
      <template v-else-if="why === 'site'">
        <p class="mt-2 text-sm text-muted-foreground">{{ siteLimit ? siteLead : tx('Move up a size to cover this website too.') }}</p>
        <div v-if="mayBuy" class="mt-4 flex flex-wrap items-center gap-2">
          <NuxtLink :to="PLAN_WEBSITES_LINK" :class="buttonClass">{{ tx('Choose websites') }}</NuxtLink>
          <NuxtLink :to="to" :class="quietButtonClass">{{ tx('Move up a size') }}</NuxtLink>
        </div>
        <p v-else class="mt-2 text-sm font-semibold">{{ tx('Ask the account owner to choose this website for {module}, or to move up a size.', { module: name }) }}</p>
      </template>

      <!-- The account holds the plan, and this person has no seat in it. The owner gives seats on the team page; a
           person who may change the plan can also make room by moving up a size. -->
      <template v-else>
        <p class="mt-2 text-sm text-muted-foreground">{{ tx('Your account has {module}, and you are not one of the people who use it.', { module: name }) }}</p>
        <p class="mt-2 text-sm font-semibold">{{ tx('Ask the account owner to give you a seat.') }}</p>
        <NuxtLink v-if="mayBuy" :to="to" class="mt-4" :class="quietButtonClass">{{ tx('Move up a size') }}</NuxtLink>
      </template>
    </div>
  </section>
</template>
