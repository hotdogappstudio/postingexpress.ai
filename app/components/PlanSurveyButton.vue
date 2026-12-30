<script setup lang="ts">
// The button that opens the plan survey (PlanSurvey.vue), for a visitor who is not sure what to take. It stands by
// itself in the middle of the Pricing page, outside the box of the price cards, twice: above the cards and under the
// compare chart (asked by the owner on 29 December 2026). The home page has no such button: its large "Compare the
// sizes in detail" button leads here.
//
// "Use these plans" hands the suggestion to the price cards (usePlanSuggestion), which show it in their picker.
// Shown only where the module plans are sold: the page that uses it checks useModuleSales().
const props = defineProps<{ billing: BillingCycle }>()

const open = ref(false)
const suggestion = usePlanSuggestion()
function useSuggestion(wanted: ModulePick) {
  suggestion.value = { ...wanted }
  open.value = false
}
</script>

<template>
  <div class="flex flex-col items-center text-center">
    <button type="button" class="inline-flex min-h-14 max-w-full items-center justify-center gap-2.5 rounded-full bg-primary px-6 py-3 text-center text-lg font-extrabold text-white shadow-pop transition hover:-translate-y-0.5 sm:px-12 sm:text-xl" @click="open = true">
      {{ tx('Help me choose my plan') }}
    </button>
    <p class="mt-3 text-sm text-muted-foreground">{{ tx('Not sure which to take? Answer a few questions.') }}</p>
    <PlanSurvey :open="open" :cycle="props.billing" place="cards" @close="open = false" @use="useSuggestion" />
  </div>
</template>
