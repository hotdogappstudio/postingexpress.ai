<script setup lang="ts">
// Where Stripe sends people back to after paying. It confirms the payment with our server (which also applies it if the
// webhook is a moment late), shows the thank-you message, then moves on to the dashboard. No scan is started here.
// Only needs a login. The usual `auth` middleware would send an account that has not been upgraded yet (the webhook can be
// a moment behind) back to the free-check page before this page gets to confirm the payment.
definePageMeta({
  middleware: (to) => {
    if (!useAuth().loggedIn.value) return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
  }
})
const route = useRoute()
const auth = useAuth()
const sessionId = computed(() => String(route.query.session_id ?? ''))

const REDIRECT_SECONDS = 6
const summary = ref<CheckoutSummary | null>(null)
const error = ref('')
const seconds = ref(REDIRECT_SECONDS)
let tick: ReturnType<typeof setInterval> | undefined

// Always "US$": a bare $ is also Hong Kong's and Taiwan's dollar (shared/utils/displayCurrency.ts).
const money = (n: number) => formatUsd(n, uiTag())
const fmtDate = (d: string | null | undefined) => d ? new Date(d).toLocaleDateString(uiTag(), { day: 'numeric', month: 'long', year: 'numeric' }) : ''

// A free trial took no payment, so it gets its own words: nothing here may say "paid", "receipt" or "invoice".
const isTrial = computed(() => summary.value?.kind === 'plan' && !!summary.value.trial)
// A promo code that takes the whole first payment off: the plan is on, and nothing was paid, so no receipt either.
const isFree = computed(() => summary.value?.kind === 'plan' && !summary.value.trial && summary.value.status === 'paid' && summary.value.amount === 0)
useSeoMeta({ title: () => isTrial.value ? tx('Your free trial has started — PostingExpress.ai') : isFree.value ? tx('Your plan is active — PostingExpress.ai') : tx('Payment successful — PostingExpress.ai'), robots: 'noindex' })

const headline = computed(() => summary.value?.status === 'pending' ? tx('Almost there…') : isTrial.value ? tx('Your free trial has started!') : isFree.value ? tx('Your plan is active!') : tx('Thank you for your payment!'))
const what = computed(() => {
  const s = summary.value
  if (!s) return ''
  // Each case is written out as a whole sentence, so every language can put the words in its own order.
  if (s.kind === 'credits') {
    // What was bought ("full scans"), in the reader's language. With the number in front it reads "3 full scans".
    const v = { qty: s.qty!, credits: tx(s.qty === 1 ? CREDITS[s.creditKind!].singular : CREDITS[s.creditKind!].plural), balance: s.balance ?? 0 }
    if (s.qty === 1) return s.balance ? tx('{qty} {credits} was added to your account. You now have {balance}.', v) : tx('{qty} {credits} was added to your account.', v)
    return s.balance ? tx('{qty} {credits} were added to your account. You now have {balance}.', v) : tx('{qty} {credits} were added to your account.', v)
  }
  const yearly = s.cycle === 'yearly'
  // A pick of modules is named in full: "SEO & GEO Scan Growth + AI Content Explore".
  const plan = boughtName(s.plan!, s.pick)
  if (s.trial) {
    const date = fmtDate(s.trialEnd)
    const fullAmount = boughtChargeAmount(s.plan!, s.cycle!, s.pick)
    const full = money(fullAmount)
    // With a promo code, the first payment is the reduced one. The full price is named too, so nothing later surprises.
    if (s.discount) {
      const v = { plan, date, amount: money(chargeCentsWith(fullAmount * 100, s.cycle!, s.discount, s.trialEnd) / 100), code: s.discount.code, discount: discountLabel(s.discount, tx), full }
      return yearly
        ? tx('Your {plan} plan is ready, free for 7 days. When your trial ends on {date}, your card is charged {amount} automatically, with your promo code {code} ({discount}). The plan renews every year until you cancel, at {full} without the code. Cancel before your trial ends and you will not be charged.', v)
        : tx('Your {plan} plan is ready, free for 7 days. When your trial ends on {date}, your card is charged {amount} automatically, with your promo code {code} ({discount}). The plan renews every month until you cancel, at {full} without the code. Cancel before your trial ends and you will not be charged.', v)
    }
    return yearly
      ? tx('Your {plan} plan is ready, free for 7 days. When your trial ends on {date}, your card is charged {amount} automatically, and then every year until you cancel. Cancel before then and you will not be charged.', { plan, date, amount: full })
      : tx('Your {plan} plan is ready, free for 7 days. When your trial ends on {date}, your card is charged {amount} automatically, and then every month until you cancel. Cancel before then and you will not be charged.', { plan, date, amount: full })
  }
  if (s.discount) return tx('Your {plan} plan is now active, and your dashboard is unlocked. Your promo code {code} is applied: {discount}.', { plan, code: s.discount.code, discount: discountLabel(s.discount, tx) })
  if (isFree.value) return tx('Your {plan} plan is now active, and your dashboard is unlocked. Your promo code covered this payment.', { plan })
  return tx('Your {plan} plan is now active, and your dashboard is unlocked.', { plan })
})

// Tells Google Tag Manager, Google Ads and Meta Pixel what happened, once per payment: a reload of this page
// sends nothing new, and the Stripe session id is the transaction id, so ads can drop a repeat too.
// GTM's triggers listen for these two dataLayer events (do not also add the Ads Purchase conversion inside
// GTM — that fires in code below): `start_trial` for a new 7-day free trial (nothing charged yet, so its
// value is 0) and GA4's own `purchase` for a plan or credit pack that was paid for (a promo code that took
// the whole payment off is a purchase of $0).
// Google Ads: Purchase conversion only for non-trial checkouts (plans, credits, $0 promo). Trials stay on
// dataLayer `start_trial` + Meta StartTrial so Ads bidding is not skewed by free trials.
// Meta: `StartTrial` for a free trial, `Subscribe` for a paid plan, `Purchase` for a credit pack.
// The conversion's own code ("AW-…/…") is a setting. Empty: Google Ads is told nothing.
const adsPurchase = useRuntimeConfig().public.tracking.googleAdsPurchase

function reportConversion(s: CheckoutSummary) {
  // A payment made with Stripe's test key (a rehearsal) is not a sale: Google and Meta are told nothing.
  if (sessionId.value.startsWith('cs_test_')) return
  const key = `postingexpress:conversion:${sessionId.value}`
  try {
    if (localStorage.getItem(key)) return
    localStorage.setItem(key, '1')
  } catch { /* the browser keeps nothing (private mode): report it anyway */ }
  const value = isTrial.value ? 0 : s.amount
  const item = s.kind === 'credits'
    ? { item_id: `credits_${s.creditKind}`, item_name: `${s.qty} ${CREDITS[s.creditKind!].plural}`, item_category: 'credits', quantity: 1, price: s.amount }
    : { item_id: boughtId(s.plan!, s.cycle!, s.pick), item_name: `${boughtName(s.plan!, s.pick)} (${s.cycle})`, item_category: isTrial.value ? 'trial' : 'plan', quantity: 1, price: value }
  const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void; fbq?: (...args: unknown[]) => void }
  w.dataLayer = w.dataLayer || []
  w.dataLayer.push({ ecommerce: null })
  w.dataLayer.push({
    event: isTrial.value ? 'start_trial' : 'purchase',
    ecommerce: { transaction_id: sessionId.value, value, currency: 'USD', items: [item] }
  })
  if (!isTrial.value && adsPurchase) {
    w.gtag?.('event', 'conversion', {
      send_to: adsPurchase,
      transaction_id: sessionId.value,
      value,
      currency: 'USD'
    })
  }
  // eventID = Stripe session id; the server sends the same id via Conversions API (/api/billing/report-meta).
  const eventID = sessionId.value
  if (isTrial.value) {
    // Meta's StartTrial event: $0 today; predicted_ltv is what the card is charged when the trial ends.
    const ltv = s.kind === 'plan' && s.plan && s.cycle
      ? chargeCentsWith(boughtChargeAmount(s.plan, s.cycle, s.pick) * 100, s.cycle, s.discount, s.trialEnd) / 100
      : 0
    w.fbq?.('track', 'StartTrial', {
      value: 0,
      currency: 'USD',
      predicted_ltv: ltv,
      content_name: item.item_name,
      content_ids: [item.item_id],
      content_type: 'product'
    }, { eventID })
  } else if (s.kind === 'plan') {
    // Paid plan (including a $0 first payment from a promo code). subscription_id is the plan+cycle, e.g. growth_monthly
    // (for modules, each one with its size: scan_growth_monthly+content_starter_monthly).
    w.fbq?.('track', 'Subscribe', {
      value,
      currency: 'USD',
      predicted_ltv: value,
      subscription_id: item.item_id,
      content_name: item.item_name,
      content_ids: [item.item_id],
      content_type: 'product'
    }, { eventID })
  } else {
    w.fbq?.('track', 'Purchase', {
      value,
      currency: 'USD',
      content_name: item.item_name,
      content_ids: [item.item_id],
      content_type: 'product',
      contents: [{ id: item.item_id, quantity: 1, item_price: value }],
      num_items: 1
    }, { eventID })
  }
  void $fetch('/api/billing/report-meta', { method: 'POST', body: { session_id: sessionId.value } }).catch(() => {})
}

function goToDashboard() {
  clearInterval(tick)
  return navigateTo('/app')
}

async function load() {
  // A card payment is confirmed at once. Some slower methods need a few seconds, so ask again for a little while.
  for (let attempt = 0; attempt < 15; attempt++) {
    try {
      summary.value = await $fetch<CheckoutSummary>('/api/billing/checkout-status', { query: { session_id: sessionId.value } })
    } catch (err) {
      error.value = apiErrorMessage(err)
      return
    }
    if (summary.value.status === 'paid') return
    await new Promise(r => setTimeout(r, 2000))
  }
}

onMounted(async () => {
  if (!sessionId.value) { error.value = tx('This payment link is not valid.'); return }
  await load()
  if (summary.value?.status !== 'paid') {
    if (!error.value) error.value = tx('Your payment is still being confirmed. You will get an email as soon as it is done.')
    return
  }
  reportConversion(summary.value!)
  // The last step of the free check's sign-up box, for the admin's count of where people stop.
  if (summary.value!.kind === 'plan') signupCheckoutFinished()
  // The new plan or credits must show everywhere in the dashboard, so reload the account first.
  // A new free trial opens the dashboard setup, then the customer can run the full scan.
  await auth.refresh()

  tick = setInterval(() => {
    seconds.value--
    if (seconds.value <= 0) goToDashboard()
  }, 1000)
})
onBeforeUnmount(() => clearInterval(tick))
</script>

<template>
  <main class="px-4 py-16 sm:py-24">
    <div class="mx-auto max-w-lg rounded-3xl border border-border bg-white p-8 text-center shadow-soft sm:p-10">
      <template v-if="error">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-amber-100 text-amber-700"><AppIcon name="card" class="h-7 w-7" /></span>
        <h1 class="mt-5 text-2xl font-extrabold">{{ tx('We could not confirm your payment yet') }}</h1>
        <p role="alert" class="mt-2 text-sm text-muted-foreground">{{ error }}</p>
        <NuxtLink to="/app/billing" class="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ tx('Go to Plan & billing') }}</NuxtLink>
      </template>

      <template v-else-if="!summary || summary.status === 'pending'">
        <span class="mx-auto block h-12 w-12 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
        <h1 class="mt-5 text-2xl font-extrabold">{{ tx('Confirming your payment…') }}</h1>
        <p class="mt-2 text-sm text-muted-foreground">{{ tx('This only takes a moment. Please do not close this page.') }}</p>
      </template>

      <template v-else>
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-600"><AppIcon name="check" class="h-7 w-7" /></span>
        <h1 class="mt-5 text-3xl font-extrabold tracking-tight">{{ headline }}</h1>
        <p class="mt-1 text-base font-bold text-emerald-700">{{ isTrial || isFree ? tx('Nothing was charged today') : tx('Payment successful') }}</p>
        <p class="mt-4 text-sm text-muted-foreground">{{ what }}</p>
        <p v-if="summary.amount > 0" class="mt-4 rounded-2xl bg-muted/60 px-4 py-3 text-sm"><TextParts :text="tx('Amount paid: {amount}')"><template #amount><b>{{ money(summary.amount) }}</b></template></TextParts></p>
        <p v-if="isTrial" class="mt-4 flex items-center justify-center gap-1.5 text-sm text-muted-foreground"><AppIcon name="mail" class="h-4 w-4" />{{ tx('A confirmation email with these details is on its way to your inbox.') }}</p>
        <p v-else-if="!isFree" class="mt-4 flex items-center justify-center gap-1.5 text-sm text-muted-foreground"><AppIcon name="mail" class="h-4 w-4" />{{ tx('Your receipt and invoice are on their way to your inbox. You can also download them any time from Plan & billing.') }}</p>
        <button type="button" class="mt-7 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop hover:brightness-110" @click="goToDashboard">{{ tx('Go to my dashboard') }}<AppIcon name="arrow" class="h-4 w-4" /></button>
        <p class="mt-3 text-xs text-muted-foreground" aria-live="polite">{{ seconds === 1 ? tx('Taking you to your dashboard in {seconds} second…', { seconds }) : tx('Taking you to your dashboard in {seconds} seconds…', { seconds }) }}</p>
      </template>
    </div>
  </main>
</template>
