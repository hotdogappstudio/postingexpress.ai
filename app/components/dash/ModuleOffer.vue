<script setup lang="ts">
/**
 * In place of a button that leads to the tab of a plan the account does not hold ("Write an article" for an account
 * without AI Content): the offer of that tab's lock card (ModuleLocked.vue) as one button, in the same words. It
 * opens Plan & billing with the plan picked (`?add=`). A person who may not change the plan is told to ask the
 * account owner, and a plan that is not sold yet is not offered.
 *
 * The look of the button is the caller's: `class` lands on the link. Ask `useTabLock(<tab>)` which plan to offer;
 * it answers null for an account that can open the tab (every account on a plan sold before the separate plans).
 *
 * `useTabLock` also names a plan the account holds when that plan does not work on the website being looked at, or
 * when this person has no seat in it (see usePlanCover). Nothing is to be added then: like the lock card, this
 * says which of the three it is, in the lock card's own words.
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ module: ModuleId }>()
const { can } = useCan()
const planCover = usePlanCover()
const name = computed(() => MODULES[props.module].name)
/** Why the tab is shut: the account does not hold the plan ('module'), or it holds it and not here ('site', 'seat'). */
const why = computed(() => planCover.whyNot(props.module) ?? 'module')
</script>

<template>
  <template v-if="why === 'site'">
    <NuxtLink v-if="can('billing.plan')" :to="PLAN_WEBSITES_LINK" v-bind="$attrs" :data-module-offer="module" data-lock-reason="site">{{ tx('Choose websites') }}</NuxtLink>
    <span v-else class="text-sm text-muted-foreground">{{ tx('Ask the account owner to choose this website for {module}, or to move up a size.', { module: name }) }}</span>
  </template>
  <span v-else-if="why === 'seat'" class="text-sm text-muted-foreground">{{ tx('Ask the account owner to give you a seat.') }}</span>
  <span v-else-if="!moduleOnSale(module)" class="text-sm font-semibold text-muted-foreground">{{ tx('{module} is not on sale yet.', { module: name }) }}</span>
  <NuxtLink v-else-if="can('billing.plan')" :to="`/app/billing?add=${module}`" v-bind="$attrs" :data-module-offer="module">{{ tx('Add {module}', { module: name }) }}</NuxtLink>
  <span v-else class="text-sm text-muted-foreground">{{ tx('Ask the account owner to add {module}.', { module: name }) }}</span>
</template>
