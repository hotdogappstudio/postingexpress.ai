<script setup lang="ts">
// The one place a free trial is turned into a paid plan early. Every "Subscribe" button of the dashboard opens this
// box (see useSubscribeNow); the payment is only taken by the button in here, which names the amount. The trial is
// free until its last day, so the box says that first, and "Keep my free trial" is as easy to press as paying.
const { account } = useAuth()
const sub = useSubscribeNow()

const money = (cents: number) => formatUsd(cents / 100, uiTag())
const fmtDate = (d: Date | string) => new Date(d).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' })

const yearly = computed(() => account.value?.billingCycle === 'yearly')
const today = computed(() => money(sub.amountCents.value))
/** The plan's price without a promo code, shown crossed out when today's payment is lower. */
const fullToday = computed(() => account.value ? chargeAmount(account.value.plan, account.value.billingCycle) * 100 : 0)
const planLine = computed(() => {
  const plan = account.value?.planName ?? ''
  return yearly.value ? tx('{plan} plan (yearly)', { plan }) : tx('{plan} plan (monthly)', { plan })
})
const cardLine = computed(() => {
  const card = account.value?.card
  if (!card) return ''
  return card.last4 ? tx('{brand} ending {last4}', { brand: card.brand, last4: card.last4 }) : card.brand
})
/** The payment after today's: one billing period from now. A code for the first payment only is used up by today's. */
const nextLine = computed(() => {
  const a = account.value
  if (!a) return ''
  const date = new Date()
  if (yearly.value) date.setFullYear(date.getFullYear() + 1)
  else date.setMonth(date.getMonth() + 1)
  const still = a.discount && a.discount.duration !== 'once' && !a.discount.firstMonth ? a.discount : null
  return tx('{amount} on {date}', { amount: money(planChargeCents(a.plan, a.billingCycle, still, date.toISOString())), date: fmtDate(date) })
})
</script>

<template>
  <Transition name="fade">
    <div v-if="sub.open.value && account" class="fixed inset-0 z-[70] overflow-y-auto bg-zinc-900/30 p-4" role="dialog" aria-modal="true" aria-labelledby="subscribe-dialog-title" @click.self="sub.close()">
      <div class="mx-auto my-8 w-full max-w-md rounded-3xl bg-white p-6 shadow-pop sm:p-7">
        <div class="flex items-start justify-between gap-3">
          <h2 id="subscribe-dialog-title" class="text-xl font-extrabold">{{ tx('End your free trial and pay now?') }}</h2>
          <button type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" :disabled="sub.busy.value" @click="sub.close()"><AppIcon name="x" class="h-4 w-4" /></button>
        </div>

        <template v-if="sub.allowed.value">
          <p class="mt-2 text-sm text-muted-foreground">{{ tx('Your free trial costs nothing until {date}. If you pay now, the trial ends today and your paid plan starts at once.', { date: fmtDate(account.trialEnd ?? account.periodEnd) }) }}</p>

          <div class="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-muted/60 px-4 py-3">
            <p class="text-sm font-bold">{{ tx("Today's charge") }}</p>
            <p class="text-right text-2xl font-extrabold"><s v-if="sub.amountCents.value < fullToday" class="mr-2 text-sm font-normal text-muted-foreground">{{ money(fullToday) }}</s>{{ today }}</p>
          </div>
          <dl class="mt-3 space-y-1.5 text-sm">
            <div class="flex justify-between gap-3"><dt class="text-muted-foreground">{{ tx('Plan') }}</dt><dd class="text-right font-semibold">{{ planLine }}</dd></div>
            <div v-if="cardLine" class="flex justify-between gap-3"><dt class="text-muted-foreground">{{ tx('Paid with') }}</dt><dd class="text-right font-semibold">{{ cardLine }}</dd></div>
            <div v-if="!account.cancelAtPeriodEnd" class="flex justify-between gap-3"><dt class="text-muted-foreground">{{ tx('Next charge') }}</dt><dd class="text-right font-semibold">{{ nextLine }}</dd></div>
          </dl>
          <p class="mt-4 text-xs leading-relaxed text-muted-foreground">
            {{ tx('The payment is taken as soon as you press the button below.') }}
            <template v-if="!account.cancelAtPeriodEnd">{{ tx('Your plan then renews automatically until you cancel.') }}</template>
          </p>
          <p v-if="sub.error.value" role="alert" class="mt-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ sub.error.value }}</p>

          <div class="mt-5 grid gap-2 sm:grid-cols-2">
            <button type="button" :disabled="sub.busy.value" class="inline-flex min-h-11 items-center justify-center rounded-full border border-border px-4 py-2 text-center text-sm font-bold hover:bg-muted disabled:opacity-60" @click="sub.close()">{{ tx('Keep my free trial') }}</button>
            <button type="button" :disabled="sub.busy.value" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-center text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="sub.pay()">
              <span v-if="sub.busy.value" class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ sub.busy.value ? tx('Paying…') : tx('Pay {amount} now', { amount: today }) }}
            </button>
          </div>
        </template>

        <template v-else>
          <p class="mt-2 text-sm text-muted-foreground">{{ tx('Ask the account owner to subscribe.') }}</p>
          <button type="button" class="mt-5 inline-flex h-11 w-full items-center justify-center rounded-full border border-border text-sm font-bold hover:bg-muted" @click="sub.close()">{{ tx('Close') }}</button>
        </template>
      </div>
    </div>
  </Transition>
</template>
