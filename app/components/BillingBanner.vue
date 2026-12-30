<script setup lang="ts">
const auth = useAuth()
const { account } = auth

const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { now.value = Date.now() }, 1000) })
onBeforeUnmount(() => clearInterval(timer))

const msLeft = computed(() => account.value?.graceEndsAt ? new Date(account.value.graceEndsAt).getTime() - now.value : 0)
const show = computed(() => account.value?.access === 'grace')
const countdown = computed(() => {
  const s = Math.max(0, Math.floor(msLeft.value / 1000))
  const d = Math.floor(s / 86400)
  const h = Math.floor(s % 86400 / 3600)
  const m = Math.floor(s % 3600 / 60)
  return tx('{d}d {h}h {m}m {s}s', { d, h, m: String(m).padStart(2, '0'), s: String(s % 60).padStart(2, '0') })
})

// When the countdown runs out the server has locked the account; reload so the page reflects it.
watch(msLeft, (ms, prev) => {
  if (show.value && ms <= 0 && prev > 0) auth.refresh().then(() => { navigateTo('/free-check?expired=1') })
})

const open = ref(false)
const busy = ref(false)
const error = ref('')
const card = ref({ number: '', expiry: '', cvc: '', zip: '' })

// Only people who may change the payment method get the button (the server refuses the others anyway).
const { can } = useCan()
const canPay = computed(() => can('billing.payment'))
// With Stripe on, a card is typed on Stripe's own secure page, never on ours: our card route refuses it.
// Worked out the same way as on the Plan & billing page.
const stripeOn = computed(() => account.value?.billingProvider === 'stripe')

/**
 * "Update card". With Stripe: asks the server for Stripe's page and goes there, like "Update card" on the
 * Plan & billing page (the button keeps spinning until the browser leaves). In test mode: opens our own card form.
 */
async function updateCard() {
  error.value = ''
  if (!stripeOn.value) {
    open.value = true
    return
  }
  busy.value = true
  try {
    const res = await $fetch<{ url: string }>('/api/billing/portal', { method: 'POST' })
    await navigateTo(res.url, { external: true })
  } catch (err) {
    error.value = apiErrorMessage(err)
    busy.value = false
  }
}

// Test mode only: the card form below.
async function save() {
  error.value = ''
  // Load Zod only when someone submits: keeps the homepage free of the schemas chunk.
  const { cardSchema } = await import('~~/shared/utils/schemas')
  const parsed = cardSchema.safeParse(card.value)
  if (!parsed.success) {
    error.value = tx(parsed.error.issues[0]!.message)
    return
  }
  busy.value = true
  try {
    auth.me.value = await $fetch<Me>('/api/billing/card', { method: 'POST', body: card.value })
    open.value = false
    card.value = { number: '', expiry: '', cvc: '', zip: '' }
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div v-if="show" class="relative z-[45] bg-rose-600 text-white" role="alert">
    <div class="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:gap-4 sm:px-6">
      <AppIcon name="bell" class="hidden h-5 w-5 shrink-0 sm:block" />
      <p class="flex-1 leading-snug">
        <b>{{ tx('Your subscription payment failed.') }}</b> <TextParts :text="tx('Please check your credit card or update your card details. You will not be able to access your account in {time}.')"><template #time><b class="whitespace-nowrap tabular-nums">{{ countdown }}</b></template></TextParts>
      </p>
      <button v-if="canPay" type="button" :disabled="busy" class="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-70" @click="updateCard">
        <span v-if="stripeOn && busy" class="h-4 w-4 animate-spin rounded-full border-2 border-rose-700/30 border-t-rose-700" />{{ tx('Update card') }}
      </button>
    </div>
    <!-- With Stripe there is no card form to show a problem in, so it is said here. -->
    <p v-if="stripeOn && error" class="mx-auto max-w-7xl px-4 pb-2.5 text-sm font-bold sm:px-6">{{ error }}</p>

    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-[80] grid place-items-center bg-zinc-900/40 p-4 text-foreground" role="dialog" aria-modal="true" aria-labelledby="card-title" @click.self="open = false">
        <form class="w-full max-w-md rounded-3xl bg-white p-6 shadow-pop" novalidate @submit.prevent="save">
          <div class="flex items-start justify-between">
            <span class="grid h-11 w-11 place-items-center rounded-2xl bg-rose-50 text-rose-600"><AppIcon name="card" class="h-5 w-5" /></span>
            <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" @click="open = false"><AppIcon name="x" class="h-4 w-4" /></button>
          </div>
          <h2 id="card-title" class="mt-4 text-xl font-extrabold">{{ tx('Update your card') }}</h2>
          <p class="mt-1 text-sm text-muted-foreground">
            {{ tx('We\'ll retry your {plan} payment right away.', { plan: account?.planName ?? '' }) }}
            <template v-if="account?.card">{{ account.card.last4 ? tx('Current card: {brand} ending {last4}.', { brand: account.card.brand, last4: account.card.last4 }) : tx('Current card: {brand}.', { brand: account.card.brand }) }}</template>
          </p>
          <CardFields v-model="card" class="mt-5" />
          <p v-if="error" class="mt-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ error }}</p>
          <button type="submit" :disabled="busy" class="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-zinc-900 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-70">
            <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            {{ tx('Save card and pay now') }}
          </button>
        </form>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
