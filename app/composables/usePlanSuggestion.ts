/**
 * The plans the plan survey led to, once the visitor pressed "Use these plans" (app/components/PlanSurveyButton.vue).
 * The button sits outside the price cards (under the compare chart on the Pricing page), so it hands the plans over
 * here, and the price cards (ModulePriceCards.vue) put them in their picker and come back into view.
 *
 * Every press writes a new value, so the cards hear it even when the same plans are suggested twice.
 */
export const usePlanSuggestion = () => useState<ModulePick | null>('plan-suggestion', () => null)
