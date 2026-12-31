<script setup lang="ts">
// The module picker: a tick box for each module on sale (SEO & GEO Scan, AI Content, and Social Publish once it is
// sold), a size for SEO & GEO Scan and for AI Content, and the total. One component for every place a customer
// chooses what to pay for: the sign-up box, the price cards of the public pages, and Plan & billing. The prices and
// the rules of a pick are in shared/utils/modules.ts; the server checks the pick again when it is bought.
//
// `held` is what the account already pays for (Plan & billing only): a size smaller than that one cannot be picked
// here, because our team sets it, after the customer has taken websites and people off the module.
//
// `popular` marks one size "Most popular" (POPULAR_SIZE), where a new customer chooses: the price cards and the
// sign-up box. Plan & billing leaves it out: a customer changing what they pay for is not told what others take.
//
// The slot `details` is drawn under a ticked module, for a page that lists what the picked size includes.
const props = defineProps<{ cycle: BillingCycle, held?: ModulePick | null, disabled?: boolean, popular?: PlanId }>()
const pick = defineModel<ModulePick>({ required: true })
defineSlots<{ details?: (props: { module: SizedModule, size: PlanId }) => unknown }>()

/** The two modules that have a size of their own. Social Publish always has AI Content's. */
type SizedModule = 'scan' | 'content'
const SIZES = Object.keys(PLANS) as PlanId[]
const rank = (size: PlanId | null | undefined) => (size ? SIZES.indexOf(size) : -1)

const { localPrice } = useUiLanguage()
// Always "US$24", never a bare $, which a reader takes for their own dollar.
const usd = (amount: number) => formatUsd(amount, uiTag())

/** A module that is not sold yet is still shown to an account that holds it. */
const shown = (module: ModuleId) => moduleOnSale(module) || (module === 'social' ? !!props.held?.social : !!props.held?.[module])
const tooSmall = (module: SizedModule, size: PlanId) => rank(size) < rank(props.held?.[module])

// The size a module had before it was unticked, so ticking it again brings that size back.
const lastSize = reactive<Record<SizedModule, PlanId>>({
  scan: pick.value.scan ?? props.held?.scan ?? 'starter',
  content: pick.value.content ?? props.held?.content ?? 'starter'
})
function toggle(module: SizedModule) {
  const size = pick.value[module]
  if (!size) pick.value = { ...pick.value, [module]: lastSize[module] }
  // Social Publish ends with AI Content.
  else pick.value = { ...pick.value, [module]: null, ...(module === 'content' ? { social: false } : {}) }
}
function setSize(module: SizedModule, size: PlanId) {
  if (tooSmall(module, size)) return
  lastSize[module] = size
  pick.value = { ...pick.value, [module]: size }
}
watch(pick, (now) => {
  if (now.scan) lastSize.scan = now.scan
  if (now.content) lastSize.content = now.content
})

// Each module has a colour of its own, so two ticked boxes are told apart at a glance (asked by the owner, 29 December
// 2026): SEO & GEO Scan the purple of the website, AI Content its yellow and orange. `box` is a ticked box, `on` the
// size picked, `idle` the other sizes, `mark` the "Most popular" mark (dark letters on the yellow: white cannot be read).
const TONES: Record<SizedModule, { box: string, on: string, idle: string, mark: string }> = {
  scan: { box: 'border-primary bg-secondary/60', on: 'border-primary ring-1 ring-primary', idle: 'border-border hover:border-primary/40', mark: 'bg-primary text-white' },
  content: { box: 'border-amber-400 bg-amber-50', on: 'border-amber-500 ring-1 ring-amber-500', idle: 'border-border hover:border-amber-400', mark: 'bg-amber-400 text-amber-950' }
}

const rows = computed(() => (['scan', 'content'] as const).filter(shown).map((id) => {
  const size = pick.value[id]
  return {
    id, name: MODULES[id].name, tagline: MODULES[id].tagline, size, tone: TONES[id],
    price: size ? usd(modulePrice(id, size, props.cycle)) : null,
    sizes: SIZES.map(s => ({ id: s, name: PLANS[s].name, price: usd(modulePrice(id, s, props.cycle)), on: size === s, off: tooSmall(id, s), popular: s === props.popular })),
    // Said under the sizes when one of them cannot be picked here.
    smallerByStaff: SIZES.some(s => tooSmall(id, s))
  }
}))
/** Social Publish: a tick box only, open once AI Content is ticked, priced at AI Content's size. */
const social = computed(() => (shown('social')
  ? { on: !!pick.value.content && pick.value.social, price: pick.value.content ? usd(modulePrice('social', pick.value.content, props.cycle)) : null }
  : null))

const monthly = computed(() => pickMonthlyPrice(pick.value, props.cycle))
const yearTotal = computed(() => usd(pickChargeAmount(pick.value, 'yearly')))
/** The same total in the reader's own money, as an estimate. Null in English. */
const local = computed(() => (monthly.value ? localPrice(monthly.value) : null))
</script>

<template>
  <div class="space-y-2.5 text-left">
    <div v-for="m in rows" :key="m.id" class="rounded-2xl border-2 p-3 transition" :class="m.size ? m.tone.box : 'border-border bg-white'">
      <label class="flex cursor-pointer items-start gap-2 sm:gap-2.5">
        <!-- The title of a box is the largest text in it, much larger than the names of the sizes under it (asked by the
             owner, 29 December 2026). On a phone it is a little smaller, so the name and the price fit on one line; where
             they still do not (a very narrow phone, a long word for "a month"), the price moves under the name. -->
        <input type="checkbox" class="mt-[3px] h-[18px] w-[18px] shrink-0 rounded accent-emerald-600 sm:mt-1.5 sm:h-5 sm:w-5" :checked="!!m.size" :disabled="disabled" @change="toggle(m.id)">
        <span class="min-w-0 flex-1">
          <span class="flex flex-wrap items-baseline justify-between gap-x-1 sm:gap-x-2">
            <span class="text-[17px] font-extrabold leading-6 sm:text-2xl sm:leading-8">{{ m.name }}</span>
            <span v-if="m.price" class="ml-auto shrink-0 whitespace-nowrap text-[17px] font-extrabold leading-6 sm:text-2xl sm:leading-8">{{ m.price }}<span class="text-[11px] font-semibold text-muted-foreground sm:text-base">{{ tx('/mo') }}</span></span>
          </span>
          <span class="mt-0.5 block text-xs font-normal text-muted-foreground">{{ tx(m.tagline) }}</span>
        </span>
      </label>
      <template v-if="m.size">
        <!-- One size on each row (asked by the owner, 29 December 2026: three side by side were too small to read and
             to press): its name on the left with the "Most popular" mark beside it, its price on the right. -->
        <div class="mt-2.5 grid gap-1.5" role="radiogroup" :aria-label="tx('{module} size', { module: m.name })">
          <button v-for="s in m.sizes" :key="s.id" type="button" role="radio" :aria-checked="s.on" :disabled="disabled || s.off" class="flex min-h-11 items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-50" :class="s.on ? m.tone.on : m.tone.idle" @click="setSize(m.id, s.id)">
            <span class="flex min-w-0 items-center gap-2">
              <span class="shrink-0 text-[15px] font-extrabold">{{ s.name }}</span>
              <span v-if="s.popular" class="min-w-0 truncate whitespace-nowrap rounded-full px-2 text-[10px] font-extrabold leading-5" :class="m.tone.mark">{{ tx('Most popular') }}</span>
            </span>
            <span class="shrink-0 whitespace-nowrap text-sm font-bold text-muted-foreground">{{ s.price }}{{ tx('/mo') }}</span>
          </button>
        </div>
        <p v-if="m.smallerByStaff" class="mt-2 text-[11px] leading-snug text-muted-foreground">{{ tx('To move to a smaller size, please write to support@postingexpress.ai. We will set it to start at your next renewal.') }}</p>
        <slot name="details" :module="m.id" :size="m.size" />
      </template>
    </div>

    <div v-if="social" class="rounded-2xl border-2 p-3 transition" :class="social.on ? 'border-primary bg-secondary/60' : 'border-border bg-white'">
      <label class="flex items-start gap-2 sm:gap-2.5" :class="pick.content ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'">
        <input type="checkbox" class="mt-[3px] h-[18px] w-[18px] shrink-0 rounded accent-emerald-600 sm:mt-1.5 sm:h-5 sm:w-5" :checked="social.on" :disabled="disabled || !pick.content" @change="pick = { ...pick, social: !social.on }">
        <span class="min-w-0 flex-1">
          <span class="flex flex-wrap items-baseline justify-between gap-x-1 sm:gap-x-2">
            <span class="text-[17px] font-extrabold leading-6 sm:text-2xl sm:leading-8">{{ MODULES.social.name }}</span>
            <span v-if="social.on && social.price" class="ml-auto shrink-0 whitespace-nowrap text-[17px] font-extrabold leading-6 sm:text-2xl sm:leading-8">{{ social.price }}<span class="text-[11px] font-semibold text-muted-foreground sm:text-base">{{ tx('/mo') }}</span></span>
          </span>
          <span class="mt-0.5 block text-xs font-normal text-muted-foreground">{{ tx(MODULES.social.tagline) }}</span>
          <span class="mt-0.5 block text-[11px] font-normal text-muted-foreground">{{ tx('Needs AI Content, and always has the same size as AI Content.') }}</span>
        </span>
      </label>
    </div>

    <div class="flex items-baseline justify-between gap-3 px-1 pt-1">
      <span class="text-sm font-bold">{{ tx('Total') }}</span>
      <span v-if="monthly" class="text-right">
        <span class="whitespace-nowrap text-2xl font-extrabold">{{ usd(monthly) }}<span class="text-sm font-semibold text-muted-foreground sm:text-base">{{ tx('/mo') }}</span></span>
        <span v-if="cycle === 'yearly'" class="block text-[11px] font-semibold text-muted-foreground">{{ tx('billed yearly ({total} a year)', { total: yearTotal }) }}</span>
        <span v-if="local" class="block text-[11px] text-muted-foreground">{{ tx('about {price} a month', { price: local }) }}</span>
      </span>
      <span v-else class="text-right text-xs font-semibold text-muted-foreground">{{ tx('Please pick SEO & GEO Scan, AI Content, or both.') }}</span>
    </div>
  </div>
</template>
