<script setup lang="ts">
// The price cards once the product is sold in modules (PricingCards.vue shows this instead of the three plan cards):
// the module picker with the page's monthly or yearly choice, under each ticked module the list of what its size
// includes (moduleFeatures), and beside it what the 7-day free trial of the pick includes, with the button that
// starts it.
//
// The pick is kept in the browser ('postingexpress-module-pick'), so the sign-up box (app/pages/scan.vue) opens with
// what was chosen here, and the cards of the home page and of /pricing show the same pick.
//
// `fold` is for the home page, which is long on a phone: under 640px a module's list is closed until the visitor
// opens it with "See plan details". Wider screens, and the Pricing page, show every list in full.
const props = defineProps<{ billing: BillingCycle, fold?: boolean }>()
// Monthly or yearly is chosen in the top right corner of the box (asked by the owner on 29 December 2026). The choice
// is the page's own (v-model:billing), so the compare chart under the cards follows it.
const emit = defineEmits<{ 'update:billing': [cycle: BillingCycle] }>()

const PICK_KEY = 'postingexpress-module-pick'
// They open with the size most customers take, for both (POPULAR_SIZE).
const pick = ref<ModulePick>({ scan: POPULAR_SIZE, content: POPULAR_SIZE, social: false })

function keep() {
  try {
    localStorage.setItem(PICK_KEY, JSON.stringify({ scan: pick.value.scan, content: pick.value.content, social: pick.value.social, cycle: props.billing }))
  } catch { /* a browser that keeps nothing: the sign-up box opens with its own pick */ }
}
onMounted(() => {
  // A pick made before (here, or on the cards of another page) is shown again. Its monthly or yearly choice is the
  // page's own, so it is left as it was kept until the visitor changes something here.
  let found = false
  try {
    const saved = JSON.parse(localStorage.getItem(PICK_KEY) ?? 'null')
    const wanted = saved ? cleanPick(saved) : null
    if (wanted && pickProblem(wanted) === null) {
      pick.value = wanted
      found = true
    }
  } catch { /* nothing kept, or it cannot be read: the cards keep their own pick */ }
  // Nothing kept yet: what these cards show is what the sign-up box opens with.
  if (!found) keep()
  watch([pick, () => props.billing], keep, { deep: true, flush: 'post' })
})

// "Help me choose my plan" (PlanSurveyButton.vue, which stands outside these cards): the plans the visitor's answers lead to
// are put in the picker, which keeps them like any other pick, so the sign-up box opens with them, and the cards
// come back into view, because the button is further down the page. The green line stays until the visitor changes
// the pick by hand.
const cards = ref<HTMLElement | null>(null)
const suggestion = usePlanSuggestion()
const suggested = ref<ModulePick | null>(null)
watch(suggestion, (wanted) => {
  if (!wanted || pickProblem(wanted) !== null) return
  pick.value = { ...wanted }
  suggested.value = { ...wanted }
  cards.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
})
watch(pick, (now) => {
  if (suggested.value && !samePick(now, suggested.value)) suggested.value = null
}, { deep: true })

// The lists a phone visitor opened (home page only). Each starts closed.
const opened = reactive<Partial<Record<ModuleId, boolean>>>({})
const folded = (module: ModuleId) => (props.fold && !opened[module] ? 'max-sm:hidden' : '')

// The perks of the Accelerate size come with the account: any module at Accelerate gives them, so they are ticked
// on every list of the pick.
const accountTop = computed(() => largestSize([pick.value.scan, pick.value.content]) === 'agency')
const features = (module: ModuleId, size: PlanId) =>
  moduleFeatures(module, size, tx).map(f => (f.account && accountTop.value ? { ...f, included: true } : f))
// The ticks and the "See plan details" button take the colour of the box they sit in (ModulePicker.vue): purple in
// SEO & GEO Scan, yellow and orange in AI Content (whose box also holds the list of Social Publish).
const inScan = (module: ModuleId) => module === 'scan'
const tickTone = (module: ModuleId) => (inScan(module) ? 'text-primary' : 'text-amber-500')
const foldTone = (module: ModuleId) => (inScan(module) ? 'text-primary hover:bg-secondary' : 'text-amber-700 hover:bg-amber-100')
/** The lists under a ticked module: its own, and under AI Content the one of Social Publish when that is ticked too. */
const lists = (module: 'scan' | 'content', size: PlanId) => [
  { module: module as ModuleId, name: modulePartName(module, size), rows: features(module, size) },
  ...(module === 'content' && pick.value.social && moduleOnSale('social')
    ? [{ module: 'social' as ModuleId, name: modulePartName('social', size), rows: features('social', size) }]
    : [])
]

const trial = computed(() => pickTrialLines(pick.value, tx))
const usd = (amount: number) => formatUsd(amount, uiTag())
const afterTrial = computed(() => {
  const monthly = pickMonthlyPrice(pick.value, props.billing)
  if (!monthly) return null
  return props.billing === 'yearly'
    ? tx('7 days free, then {price}/mo, billed yearly ({total} a year)', { price: usd(monthly), total: usd(pickChargeAmount(pick.value, 'yearly')) })
    : tx('7 days free, then {price}/mo', { price: usd(monthly) })
})
</script>

<template>
  <div ref="cards" class="mx-auto grid max-w-5xl scroll-mt-24 items-start gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
    <section class="rounded-3xl border border-border bg-white p-4 shadow-soft sm:p-7" aria-labelledby="module-pick-title">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-2.5">
        <h3 id="module-pick-title" class="text-xl font-extrabold">{{ tx('Pick your plans') }}</h3>
        <!-- Monthly or yearly, in the top right corner of the box. On a narrow phone it takes a row of its own, still on the right. -->
        <div class="ml-auto inline-flex shrink-0 items-center rounded-full border border-border bg-white p-0.5 text-xs font-bold shadow-soft">
          <button type="button" class="min-h-9 rounded-full px-3.5 py-1.5 transition" :class="billing === 'monthly' ? 'bg-primary text-white' : 'text-muted-foreground'" :aria-pressed="billing === 'monthly'" @click="emit('update:billing', 'monthly')">{{ tx('Monthly') }}</button>
          <button type="button" class="min-h-9 rounded-full px-3.5 py-1.5 transition" :class="billing === 'yearly' ? 'bg-primary text-white' : 'text-muted-foreground'" :aria-pressed="billing === 'yearly'" @click="emit('update:billing', 'yearly')">{{ tx('Yearly') }} <span class="ml-1 rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900">{{ tx('Save 20%') }}</span></button>
        </div>
      </div>
      <p class="mt-1.5 text-sm text-muted-foreground">{{ tx('Take SEO & GEO Scan, AI Content, or both, each in the size that fits your business. You pay only for what you pick.') }}</p>
      <!-- After the plan survey ("Help me choose my plan", further down the page): the picker below shows what it led to. -->
      <p v-if="suggested" class="mt-3 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">{{ tx('These are the plans your answers lead to. You can still change them.') }}</p>

      <ModulePicker v-model="pick" :cycle="billing" :popular="POPULAR_SIZE" class="mt-5">
        <template #details="{ module, size }">
          <div v-for="l in lists(module, size)" :key="l.module" class="mt-3 border-t border-border/70 pt-3">
            <!-- Opens and closes the list of a folded card. Only on a phone. -->
            <button v-if="fold" type="button" class="flex w-full items-center justify-center gap-1.5 rounded-full border border-border bg-white py-2 text-sm font-bold transition sm:hidden" :class="foldTone(l.module)" :aria-expanded="!!opened[l.module]" :aria-controls="`module-${l.module}-details`" @click="opened[l.module] = !opened[l.module]">
              {{ opened[l.module] ? tx('Hide plan details') : tx('See plan details') }}
              <AppIcon name="chevron" class="h-4 w-4 transition-transform" :class="opened[l.module] ? 'rotate-180' : ''" />
            </button>
            <div :id="`module-${l.module}-details`" :class="[folded(l.module), fold ? 'max-sm:mt-3' : '']">
              <p class="text-xs font-bold text-muted-foreground">{{ tx('{plan} includes:', { plan: l.name }) }}</p>
              <ul class="mt-2 space-y-2 text-[13px] leading-snug sm:text-sm">
                <!-- Every size has the same rows in the same order. What a size does not include is grayed and crossed out.
                     The words in bold are what differs from one size to the next (the **marks** in moduleFeatures). -->
                <li v-for="f in l.rows" :key="f.text" class="flex items-start gap-2">
                  <AppIcon :name="f.included ? 'check' : 'x'" class="mt-0.5 h-4 w-4 shrink-0" :class="f.included ? tickTone(l.module) : 'text-zinc-300'" />
                  <PageText v-if="f.included" tag="span" class="min-w-0" bold="font-extrabold text-foreground" :text="f.text" />
                  <span v-else class="min-w-0 text-zinc-400"><span class="sr-only">{{ tx('Not included:') }} </span><s>{{ plainPageText(f.text) }}</s></span>
                </li>
              </ul>
            </div>
          </div>
        </template>
      </ModulePicker>
    </section>

    <section class="rounded-3xl border border-primary bg-white p-4 shadow-soft ring-2 ring-primary/20 sm:p-7 lg:sticky lg:top-24" aria-labelledby="module-trial-title">
      <h3 id="module-trial-title" class="text-xl font-extrabold">{{ tx('What your 7-day free trial includes') }}</h3>
      <ul v-if="trial.length" class="mt-4 space-y-3 text-sm">
        <li v-for="line in trial" :key="line.module" class="flex items-start gap-2.5">
          <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span class="min-w-0"><b class="block font-extrabold">{{ line.name }}</b>{{ line.text }}</span>
        </li>
      </ul>
      <p v-else class="mt-4 text-sm text-muted-foreground">{{ tx('Please pick SEO & GEO Scan, AI Content, or both.') }}</p>
      <p v-if="afterTrial" class="mt-5 text-sm font-bold">{{ afterTrial }}</p>
      <p v-if="afterTrial" class="mt-1.5 text-xs leading-relaxed text-muted-foreground">{{ tx('On day 7 the plans you picked start at this price. Cancel before then and you pay nothing.') }}</p>

      <NuxtLinkLocale to="/#start" class="mt-6 flex flex-col items-center justify-center rounded-full bg-primary px-3 py-2.5 text-center text-white shadow-pop transition hover:-translate-y-0.5">
        <span class="text-sm font-bold">{{ tx('Start 7-day free trial') }}</span>
        <TrialCancelLine class="mt-0.5" tone="light" />
      </NuxtLinkLocale>
    </section>
  </div>
</template>
