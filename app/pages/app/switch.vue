<script setup lang="ts">
// The switch offer: a customer on one of the plans sold before the modules (Explore, Growth, Accelerate as one plan)
// moves to the modules here. From top to bottom: the plan today, the picker, the exact amounts, the terms with
// their tick box, and the two buttons. The rules and the amounts are in shared/utils/planSwitch.ts; the server works
// the amounts out again before it charges anything (server/services/billing/switch.ts) and refuses when they are no
// longer what this page showed.
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Switch to the new plans — PostingExpress.ai'), robots: 'noindex' })

const auth = useAuth()
const { can } = useCan()
const { account } = auth

const { data: offer, error: loadError, refresh } = await useFetch<SwitchOffer>('/api/billing/switch')

const money = (cents: number) => formatUsd(cents / 100, uiTag(), { cents: true })
const fmtDate = (d: string | null | undefined, timeZone?: string) => (d ? new Date(d).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric', timeZone }) : '–')
const cycleWord = (c: BillingCycle) => (c === 'yearly' ? tx('yearly') : tx('monthly'))

const facts = computed(() => offer.value?.facts ?? null)
const planName = computed(() => (facts.value ? PLANS[facts.value.plan].name : account.value?.planName ?? ''))
// The last day of the offer is a date, the same one everywhere (see switchDeadline).
const deadline = computed(() => (offer.value?.deadline ? fmtDate(offer.value.deadline, 'UTC') : ''))

// The picker opens on what the customer has today: both plans, at the size of their plan, on their billing cycle.
const pick = ref<ModulePick>({ scan: facts.value?.plan ?? POPULAR_SIZE, content: facts.value?.plan ?? POPULAR_SIZE, social: false })
const cycle = ref<BillingCycle>(facts.value?.cycle ?? DEFAULT_BILLING_CYCLE)
const ready = computed(() => pickProblem(pick.value) === null)
const quote = computed(() => (facts.value && ready.value ? switchQuote(facts.value, pick.value, cycle.value) : null))

// Under each ticked plan: what the size picked includes, the same list as on the price cards (ModulePriceCards.vue),
// so the customer reads what they get before agreeing (asked by the owner, 30 December 2026). The list follows the
// size: pressing another one shows what that one includes. The perks of the Accelerate size come with the account:
// any plan at Accelerate gives them, so they are ticked on both lists.
const accountTop = computed(() => largestSize([pick.value.scan, pick.value.content]) === 'agency')
const included = (module: 'scan' | 'content', size: PlanId) => ({
  name: modulePartName(module, size),
  rows: moduleFeatures(module, size, tx).map(f => (f.account && accountTop.value ? { ...f, included: true } : f))
})

/** What the old plan's payments of the running period came to, and when the last one was made. */
const lastPayment = computed(() => {
  const payments = facts.value?.payments ?? []
  const last = payments.at(-1)
  return last ? { amount: money(payments.reduce((sum, p) => sum + p.amountCents, 0)), date: fmtDate(last.paidAt) } : null
})
const cardName = computed(() => {
  const card = account.value?.card
  return card ? (card.last4 ? tx('{brand} ending {last4}', { brand: card.brand, last4: card.last4 }) : card.brand) : ''
})

/** The exact amounts, as sentences: what is paid today, what comes back, and the next payment. */
const amounts = computed(() => {
  const q = quote.value
  const f = facts.value
  if (!q || !f) return []
  const next = { amount: money(q.nextPaymentCents), date: fmtDate(q.nextPaymentAt) }
  if (q.trial) {
    return [
      tx('**Today you pay {amount}.** Your free trial runs on until {date}.', { amount: money(0), date: next.date }),
      tx('**Your first payment is {amount} on {date}**, for your new plans. Your {plan} plan is never charged.', { ...next, plan: planName.value })
    ]
  }
  const back = { amount: money(q.refundCents), card: cardName.value, unused: q.unusedDays, total: q.totalDays }
  return [
    tx('**Today you pay {amount}.**', { amount: money(q.chargeCents) }),
    !q.refundCents ? tx('**Nothing is refunded**, because no payment for your current period is left to give back.')
      : cardName.value ? tx('**We refund {amount} to your card** ({card}): the unused part of your last payment, {unused} of {total} days.', back)
        : tx('**We refund {amount} to the card you paid with**: the unused part of your last payment, {unused} of {total} days.', back),
    tx('**Your next payment is {amount} on {date}.**', next)
  ]
})

/**
 * The terms of the switch, which the customer ticks. They are filled with this switch's own amounts and dates.
 * When a sentence here changes its meaning, SWITCH_TERMS_VERSION (shared/utils/planSwitch.ts) changes with it:
 * that version is stored with every agreement.
 */
const terms = computed(() => {
  const q = quote.value
  if (!q) return []
  const v = { plan: planName.value, charge: money(q.chargeCents), amount: money(q.nextPaymentCents), date: fmtDate(q.nextPaymentAt), refund: money(q.refundCents) }
  const yearly = cycle.value === 'yearly'
  const undo = tx('A switch cannot be undone: you cannot go back to the {plan} plan.', v)
  const keeps = tx('You keep only what your new plans include. A plan you do not pick is locked from today. Your reports and your articles stay.')
  if (q.trial) {
    return [
      tx('Your free trial of the {plan} plan becomes a free trial of your new plans. It ends on the same day, {date}.', v),
      yearly
        ? tx('Nothing is charged today. On {date} your card is charged {amount} for your new plans, and then every year until you cancel.', v)
        : tx('Nothing is charged today. On {date} your card is charged {amount} for your new plans, and then every month until you cancel.', v),
      tx('Your {plan} plan is never charged, so there is nothing to refund.', v),
      undo, keeps
    ]
  }
  return [
    tx('Your {plan} plan ends today, and your new plans start today.', v),
    yearly
      ? tx('Your card is charged {charge} today. After that it is charged {amount} every year, the next time on {date}, until you cancel.', v)
      : tx('Your card is charged {charge} today. After that it is charged {amount} every month, the next time on {date}, until you cancel.', v),
    q.refundCents
      ? tx('We refund {refund}, the unused part of your last payment, to the card you paid with. It usually arrives within 5 to 10 business days.', v)
      : tx('Nothing is refunded, because no payment for your current period is left to give back.'),
    undo, keeps,
    tx('Extra credits you already bought stay usable until they are spent. New extra credits are not sold with the new plans.')
  ]
})

const agreed = ref(false)
// A new pick is a new agreement: the box is ticked again for the amounts that are now on the page.
watch([pick, cycle], () => { agreed.value = false }, { deep: true })

const busy = ref(false)
const error = ref('')
const done = ref<{ modules: string, trial: boolean, paid: string, refund: string | null, nextAmount: string, nextDate: string } | null>(null)

async function confirmSwitch() {
  const q = quote.value
  if (!q || !agreed.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const res = await $fetch<{ result: SwitchResult, me: Me }>('/api/billing/switch', {
      method: 'POST',
      body: { modules: pick.value, cycle: cycle.value, agreed: true, termsVersion: SWITCH_TERMS_VERSION, chargeCents: q.chargeCents, refundCents: q.refundCents }
    })
    done.value = {
      modules: pickName(pick.value), trial: res.result.trial, paid: money(res.result.chargedCents),
      refund: res.result.refundCents ? money(res.result.refundCents) : null,
      nextAmount: money(res.result.nextPaymentCents), nextDate: fmtDate(res.result.nextPaymentAt)
    }
    auth.me.value = res.me
  } catch (err) {
    error.value = apiErrorMessage(err)
    // The amounts on the page may be the reason (a day has passed): they are read again, and agreed to again.
    agreed.value = false
    await refresh()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div v-if="account" class="mx-auto max-w-3xl">
    <h1 class="flex flex-wrap items-center gap-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
      {{ tx('Switch to the new plans') }}
    </h1>
    <p class="mt-1 text-sm text-muted-foreground">{{ tx('SEO & GEO Scan and AI Content are now two separate plans, each with its own size. Take one, or both.') }}</p>

    <!-- Switched: what was charged, what comes back, and the next payment. -->
    <div v-if="done" role="status" class="mt-6 rounded-3xl border border-emerald-200 bg-emerald-50 p-6">
      <p class="text-lg font-extrabold text-emerald-900">{{ tx('You have switched. Your new plans: {modules}.', { modules: done.modules }) }}</p>
      <ul class="mt-3 space-y-1.5 text-sm text-emerald-900">
        <li v-if="done.trial">{{ tx('Nothing was charged today. Your first payment is {amount} on {date}.', { amount: done.nextAmount, date: done.nextDate }) }}</li>
        <li v-else>{{ tx('We charged {amount} to your card today. Your next payment is {next} on {date}.', { amount: done.paid, next: done.nextAmount, date: done.nextDate }) }}</li>
        <li v-if="done.refund">{{ tx('We are refunding {amount}, the unused part of your last payment, to the card you paid with. It usually arrives within 5 to 10 business days.', { amount: done.refund }) }}</li>
        <li>{{ tx('We have emailed you a confirmation.') }}</li>
      </ul>
      <NuxtLink to="/app/billing" class="mt-5 inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ tx('Open Plan & billing') }}</NuxtLink>
    </div>

    <!-- Not set up for this person, with the way to get it done: not a failure, so not red. -->
    <DashCard v-else-if="!can('billing.plan')" class="mt-6">
      <p class="text-sm">{{ tx('Only the account owner, or a person who may change the plan, can switch. Ask the account owner to switch, or to let you do it.') }}</p>
    </DashCard>

    <p v-else-if="loadError || !offer" role="alert" class="mt-6 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{{ tx('We could not load this page. Please refresh it.') }}</p>

    <!-- Nothing to switch: the account is on the new plans already, or has no running plan. -->
    <DashCard v-else-if="offer.state === 'none'" class="mt-6">
      <p class="text-sm">{{ account.billingModel === 'modules' ? tx('You are on the new plans already. You can change them on Plan & billing.') : tx('There is no plan to switch on this account. You can start one on Plan & billing.') }}</p>
      <NuxtLink to="/app/billing" class="mt-4 inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white">{{ tx('Open Plan & billing') }}</NuxtLink>
    </DashCard>

    <DashCard v-else-if="offer.state === 'ended'" class="mt-6">
      <p class="text-sm font-semibold">{{ deadline ? tx('This offer ended on {date}.', { date: deadline }) : tx('This offer has ended.') }}</p>
      <p class="mt-1 text-sm text-muted-foreground">{{ tx('You stay on your {plan} plan, and nothing changes. If you would still like to move to the new plans, please write to support@postingexpress.ai and we will help you.', { plan: planName }) }}</p>
    </DashCard>

    <DashCard v-else-if="!facts" class="mt-6">
      <p class="text-sm text-muted-foreground">{{ tx('Switching to the new plans opens soon. Until then you stay on your plan, and nothing changes.') }}</p>
    </DashCard>

    <template v-else>
      <p v-if="deadline" class="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">{{ tx('You can switch until {date}. After that day you stay on your {plan} plan.', { date: deadline, plan: planName }) }}</p>

      <DashCard class="mt-6" :title="tx('Your plan today')">
        <p class="text-xl font-extrabold">{{ planName }} <span class="text-sm font-semibold text-muted-foreground">· {{ cycleWord(facts.cycle) }}</span></p>
        <p v-if="facts.trial" class="mt-1 text-sm text-muted-foreground">{{ tx('You are in your free trial. It ends on {date}. Nothing was charged yet.', { date: fmtDate(facts.periodEnd) }) }}</p>
        <template v-else>
          <p v-if="lastPayment" class="mt-1 text-sm text-muted-foreground">{{ tx('Last payment: {amount} on {date}', { amount: lastPayment.amount, date: lastPayment.date }) }}</p>
          <p class="mt-0.5 text-sm text-muted-foreground">{{ offer.setToEnd ? tx('Set to end on {date}', { date: fmtDate(facts.periodEnd) }) : tx('Renews on {date}', { date: fmtDate(facts.periodEnd) }) }}</p>
        </template>
      </DashCard>

      <DashCard class="mt-6" :title="tx('Pick your new plans')" :subtitle="tx('Tick what you want and pick a size for each.')">
        <div class="inline-flex rounded-full bg-muted p-1 text-xs font-bold">
          <button v-for="c in (['monthly', 'yearly'] as const)" :key="c" type="button" :disabled="busy" class="rounded-full px-3.5 py-1.5 capitalize transition" :class="cycle === c ? 'bg-white text-primary shadow-sm' : 'text-muted-foreground'" @click="cycle = c">{{ cycleWord(c) }}</button>
        </div>
        <ModulePicker v-model="pick" :cycle="cycle" :disabled="busy" class="mt-4 max-w-xl">
          <template #details="{ module, size }">
            <div class="mt-3 border-t border-border/70 pt-3">
              <p class="text-xs font-bold text-muted-foreground">{{ tx('{plan} includes:', { plan: included(module, size).name }) }}</p>
              <ul class="mt-2 space-y-2 text-[13px] leading-snug sm:text-sm">
                <!-- Every size has the same rows in the same order. What a size does not include is grayed and crossed
                     out. The words in bold are what differs from one size to the next. -->
                <li v-for="f in included(module, size).rows" :key="f.text" class="flex items-start gap-2">
                  <AppIcon :name="f.included ? 'check' : 'x'" class="mt-0.5 h-4 w-4 shrink-0" :class="f.included ? (module === 'scan' ? 'text-primary' : 'text-amber-500') : 'text-zinc-300'" />
                  <PageText v-if="f.included" tag="span" class="min-w-0" bold="font-extrabold text-foreground" :text="f.text" />
                  <span v-else class="min-w-0 text-zinc-400"><span class="sr-only">{{ tx('Not included:') }} </span><s>{{ plainPageText(f.text) }}</s></span>
                </li>
              </ul>
            </div>
          </template>
        </ModulePicker>
        <!-- The three sizes side by side are on the Pricing page. -->
        <NuxtLinkLocale to="/pricing#compare" target="_blank" class="mt-3 inline-block text-sm font-bold text-primary hover:underline">{{ tx('Compare the sizes') }}</NuxtLinkLocale>
      </DashCard>

      <DashCard v-if="quote" class="mt-6" :title="tx('What happens when you switch')">
        <ul class="space-y-2 text-sm">
          <li v-for="line in amounts" :key="line" class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" :text="line" /></li>
        </ul>
        <!-- Heads-up, not a failure: amber. -->
        <p v-if="offer.setToEnd" class="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{{ tx('Your plan is set to end on {date}. If you switch, your new plans keep running and renew until you cancel them.', { date: fmtDate(facts.periodEnd) }) }}</p>
        <p v-if="offer.endingCode" class="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{{ tx('Your promo code {code} was for your current plan and ends with it.', { code: offer.endingCode }) }}</p>

        <h2 class="mt-6 text-sm font-extrabold">{{ tx('The terms of the switch') }}</h2>
        <ol class="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li v-for="term in terms" :key="term">{{ term }}</li>
        </ol>

        <!-- The server cannot store a switch yet: the page can be read, the buttons are not there. Waiting, so grey. -->
        <p v-if="!offer.ready" class="mt-5 rounded-xl bg-muted px-4 py-3 text-sm font-semibold text-muted-foreground">{{ tx('Switching to the new plans opens soon. Until then you stay on your plan, and nothing changes.') }}</p>
        <p v-else-if="offer.paymentFailed" role="alert" class="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {{ tx('Your last payment failed. Update your card first, then you can switch.') }}
          <NuxtLink to="/app/billing" class="underline">{{ tx('Open Plan & billing') }}</NuxtLink>
        </p>
        <template v-else>
          <label class="mt-5 flex cursor-pointer items-start gap-2.5 rounded-2xl border-2 p-3.5 text-sm font-bold transition" :class="agreed ? 'border-primary bg-secondary/60' : 'border-border'">
            <input v-model="agreed" type="checkbox" :disabled="busy" class="mt-0.5 h-4 w-4 shrink-0 rounded accent-emerald-600">
            <span>{{ tx('I have read and agree to the terms of the switch.') }}</span>
          </label>
          <p v-if="error" role="alert" class="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{{ error }}</p>
          <div class="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" :disabled="!agreed || busy" class="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-50" @click="confirmSwitch">
              <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              {{ quote.trial ? tx('Switch to my new plans') : tx('Switch and pay {amount}', { amount: money(quote.chargeCents) }) }}
            </button>
            <NuxtLink to="/app/billing" class="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm font-bold hover:bg-muted">{{ tx('Stay on my current plan') }}</NuxtLink>
          </div>
          <p class="mt-2 text-xs text-muted-foreground">{{ tx('Staying needs no action: your {plan} plan goes on as it is.', { plan: planName }) }}</p>
        </template>
      </DashCard>
      <p v-else class="mt-6 text-sm font-semibold text-muted-foreground">{{ tx('Please pick SEO & GEO Scan, AI Content, or both.') }}</p>
    </template>
  </div>
</template>
