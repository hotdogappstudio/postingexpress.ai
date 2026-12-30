<script setup lang="ts">
// Buy a one-off pack of extra full scans or AI articles. Different from changing the monthly plan: these sit in a
// separate wallet, carry over until spent, and are only used after the plan's own allowance for the period runs out.
const props = defineProps<{ open: boolean; kind: CreditKind }>()
const emit = defineEmits<{ close: []; bought: [credits: CreditBalances] }>()

const { account } = useAuth()
const { can } = useCan()
const { data: usage, refresh: refreshUsage } = useFetch<ScanUsage>('/api/scans/usage')

const stripeOn = computed(() => account.value?.billingProvider === 'stripe')
const info = computed(() => CREDITS[props.kind])
const held = computed(() => usage.value?.credits[props.kind] ?? 0)
const room = computed(() => info.value.max - held.value)
// An extra full scan is the size of the plan's own full scans, so its price follows the plan (see creditPacks).
const plan = computed<PlanId>(() => account.value?.plan ?? 'starter')
const packs = computed(() => creditPacks(props.kind, plan.value).map(p => ({ ...p, each: creditUnitPrice(p), fits: p.qty <= room.value })))
const scanSize = computed(() => aiCheckText(AI_SCAN_LIMITS[plan.value], tx))

const qty = ref(1)
const busy = ref(false)
const error = ref('')
const done = ref('')

// Start on the biggest pack that fits, so the likeliest purchase is one tap away.
// (Only when it opens or switches kind: buying changes the balance, and that must not wipe the "Added" message.)
watch(() => [props.open, props.kind] as const, ([open]) => {
  if (!open) return
  error.value = ''
  done.value = ''
  const fitting = packs.value.filter(p => p.fits)
  qty.value = fitting.at(-1)?.qty ?? packs.value[0]!.qty
}, { immediate: true })

const chosen = computed(() => packs.value.find(p => p.qty === qty.value))
const isAgency = computed(() => account.value?.plan === 'agency')
const eligible = computed(() => !!usage.value?.canBuyCredits)
// Kept in English here, because the page looks for "Plan & billing" in it. It is shown with tx(why).
const why = computed(() => {
  if (!account.value) return ''
  if (!can('billing.credits')) return phrase('Ask the account owner to buy extra credits, or to let you do it.')
  if (account.value.status === 'trialing') return phrase('Extra credits are for paid plans. Subscribe first, then you can buy more.')
  if (account.value.access === 'grace') return phrase('Your last payment failed. Update your card in Plan & billing first.')
  if (!eligible.value) return phrase('Extra credits need an active plan.')
  if (!account.value.card) return phrase('Add a card in Plan & billing first.')
  return ''
})
const about = computed(() => props.kind === 'scan_full'
  ? tx('A one-off purchase. It does not change your monthly plan. Extra full scans are used only when the full scans in your plan for the month are used up, and the ones you don\'t use carry over to next month.')
  : tx('A one-off purchase. It does not change your monthly plan. Extra AI articles are used only when the articles in your plan for the month are used up, and the ones you don\'t use carry over to next month.'))

async function buy() {
  const pack = chosen.value
  if (!pack || !pack.fits || busy.value || why.value) return
  busy.value = true
  error.value = ''
  let redirecting = false
  try {
    const res = await $fetch<{ credits: CreditBalances } | { url: string }>('/api/billing/credits', { method: 'POST', body: { kind: props.kind, qty: pack.qty } })
    // With Stripe on, the card is entered on Stripe's secure page. The credits are added when the payment succeeds,
    // and the thank-you page then sends the customer on to the dashboard. The button keeps spinning until the browser leaves.
    if ('url' in res) {
      redirecting = true
      await navigateTo(res.url, { external: true })
      return
    }
    await refreshUsage()
    done.value = tx('Added {credits}. You now have {count}.', { credits: creditName(props.kind, pack.qty, tx), count: res.credits[props.kind] })
    emit('bought', res.credits)
  } catch (err) {
    redirecting = false
    error.value = apiErrorMessage(err)
    await refreshUsage()
  } finally {
    if (!redirecting) busy.value = false
  }
}
</script>

<template>
  <Transition name="fade">
    <div v-if="open" class="fixed inset-0 z-[60] overflow-y-auto bg-zinc-900/30 p-4" role="dialog" aria-modal="true" aria-labelledby="credit-dialog-title" @click.self="!busy && emit('close')">
      <div class="mx-auto my-6 w-full max-w-md rounded-3xl bg-white p-6 shadow-pop sm:p-7">
        <div class="flex items-start justify-between">
          <span class="grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon :name="kind === 'scan_full' ? 'refresh' : 'sparkle'" class="h-5 w-5" /></span>
          <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" :disabled="busy" @click="emit('close')"><AppIcon name="x" class="h-4 w-4" /></button>
        </div>
        <h2 id="credit-dialog-title" class="mt-4 text-xl font-extrabold">{{ tx('Buy extra {things}', { things: tx(info.plural) }) }}</h2>
        <p class="mt-1 text-sm text-muted-foreground">
          {{ about }}
          <template v-if="kind === 'scan_full' && account">{{ tx('An extra full scan is the same size as the full scans in your {plan} plan: {size}.', { plan: PLANS[plan].name, size: tx(scanSize) }) }}</template>
        </p>
        <p class="mt-3 rounded-xl bg-muted/60 px-3.5 py-2.5 text-sm">
          <TextParts :text="tx('You have {count} extra {things}', { things: held === 1 ? tx(info.singular) : tx(info.plural) })"><template #count><b>{{ held }}</b></template></TextParts> <span class="text-muted-foreground">{{ tx('(you can hold up to {max})', { max: info.max }) }}</span>
        </p>

        <ul class="mt-4 space-y-2" role="radiogroup" :aria-label="tx('{things} packs', { things: tx(info.plural) })">
          <li v-for="p in packs" :key="p.qty">
            <button
              type="button" role="radio" :aria-checked="qty === p.qty" :disabled="!p.fits || busy"
              class="flex w-full items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50"
              :class="qty === p.qty && p.fits ? 'border-primary bg-secondary/50' : 'border-border hover:border-primary/40'" @click="qty = p.qty"
            >
              <span>
                <b class="block text-sm">{{ creditName(kind, p.qty, tx) }}</b>
                <span class="text-xs text-muted-foreground">{{ p.fits ? (p.qty > 1 ? tx('{price} each', { price: usd(p.each) }) : tx('One at a time')) : tx('Over the limit of {max}', { max: info.max }) }}</span>
              </span>
              <b class="text-lg">{{ usd(p.price) }}</b>
            </button>
          </li>
        </ul>

        <p v-if="room <= 0" class="mt-3 text-sm text-muted-foreground">{{ tx('You are holding the most you can. Use some, then buy more.') }}</p>
        <p v-if="why" role="status" class="mt-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
          {{ tx(why) }} <NuxtLink v-if="why.includes('Plan & billing')" to="/app/billing" class="font-bold underline" @click="emit('close')">{{ tx('Open Plan & billing') }}</NuxtLink>
        </p>
        <p v-if="error" role="alert" class="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-600">{{ error }}</p>
        <p v-if="done" role="status" class="mt-4 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">{{ done }}</p>

        <button v-if="!done" type="button" :disabled="busy || !!why || !chosen?.fits" class="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="buy">
          <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          {{ busy ? (stripeOn ? tx('Opening secure checkout…') : tx('Paying…')) : chosen ? tx('Pay {price} for {credits}', { price: usd(chosen.price), credits: creditName(kind, chosen.qty, tx) }) : tx('Choose a pack') }}
        </button>
        <button v-else type="button" class="mt-5 inline-flex h-11 w-full items-center justify-center rounded-full bg-primary text-sm font-bold text-white shadow-pop hover:brightness-110" @click="emit('close')">{{ tx('Done') }}</button>
        <p v-if="stripeOn && !done" class="mt-2 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground"><AppIcon name="lock" class="h-3 w-3" />{{ tx('You pay once on Stripe\'s secure page. Your credits are added right after, and your receipt is emailed.') }}</p>
        <p v-else-if="account?.card && !done" class="mt-2 text-center text-xs text-muted-foreground">{{ account.card.last4 ? tx('Charged once to {brand} ending {last4}. Payments are in test mode for now.', { brand: account.card.brand, last4: account.card.last4 }) : tx('Charged once to {brand}. Payments are in test mode for now.', { brand: account.card.brand }) }}</p>

        <p v-if="isAgency" class="mt-4 border-t border-border pt-4 text-sm text-muted-foreground">
          {{ tx('Still not enough credit to use each month?') }}
          <NuxtLinkLocale to="/contact" class="font-bold text-primary hover:underline" @click="emit('close')">{{ tx('Contact us for a higher credit package.') }}</NuxtLinkLocale>
        </p>
      </div>
    </div>
  </Transition>
</template>
