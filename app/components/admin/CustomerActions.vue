<script setup lang="ts">
/**
 * The pop-ups for everything staff can change on one customer's account: plan, trial, cancel, credits, suspension and
 * refunds. The customer page and the subscription list both use it. Every action asks first, says plainly what will
 * happen (including when a card will be charged or money sent back), and is recorded on the server with who did it.
 */
const props = defineProps<{
  customer: AdminCustomerRow
  action: AdminAction | null
  /** For `credits`: what the account holds now, when known. */
  credits?: CreditBalances | null
  /** For `refund`: the payment to give back. */
  payment?: AdminPayment | null
  /** For `module_down`: what an account sold in modules holds, with the websites and people on each module. */
  modules?: AdminCustomerModules | null
}>()
const emit = defineEmits<{ 'update:action': [action: AdminAction | null]; done: [message: string] }>()
const { can } = useStaff()

const busy = ref(false)
const error = ref('')
const note = ref('')

const planIds = Object.keys(PLANS) as PlanId[]
const plan = ref<PlanId>('starter')
const cycle = ref<BillingCycle>('monthly')
const days = ref(7)
const cancelMode = ref<'period_end' | 'now' | 'resume'>('period_end')
const creditKind = ref<CreditKind>('article')
const creditDirection = ref<'add' | 'remove'>('add')
const creditQty = ref(1)
const refundAmount = ref('')
const alsoCancel = ref(false)
const downModule = ref<MoveDownModule>('scan')
const downSize = ref<PlanId>('starter')
/**
 * Set when a refund went through but the plan could not be canceled with it: the Cancel plan pop-up then opens in
 * its place, on "Cancel immediately", and says what happened, so the plan is not left running by mistake.
 */
let cancelAfterRefund = ''

/**
 * The modules that can go a size smaller: the ones with a size of their own that are not on the smallest size yet.
 * (Social Publish always has the size of AI Content and moves with it.)
 */
const movable = computed(() => (props.modules?.parts ?? [])
  .filter(p => (MOVE_DOWN_MODULES as readonly string[]).includes(p.module) && sizesBelow(p.size).length > 0 && p.coming !== 'removed'))

// Each time a pop-up opens it starts from the account's current state, never from what was typed last time.
watch(() => props.action, (a) => {
  if (!a) return
  error.value = cancelAfterRefund
  note.value = ''
  const c = props.customer
  const first = movable.value[0]
  if (first) {
    downModule.value = first.module as MoveDownModule
    downSize.value = sizesBelow(first.size)[0]!
  }
  plan.value = isPlanId(c.plan) ? c.plan : 'starter'
  cycle.value = c.cycle === 'yearly' ? 'yearly' : 'monthly'
  days.value = 7
  cancelMode.value = cancelAfterRefund ? 'now' : c.cancelAtPeriodEnd ? 'resume' : 'period_end'
  creditKind.value = 'article'
  creditDirection.value = 'add'
  creditQty.value = 1
  refundAmount.value = props.payment ? (props.payment.amountCents / 100).toFixed(2) : ''
  alsoCancel.value = false
  cancelAfterRefund = ''
}, { immediate: true })

const onStripe = computed(() => props.customer.provider === 'stripe')
const who = computed(() => props.customer.name || props.customer.email)
/** A plan that is in use and will charge the card again. */
const planRunning = computed(() => ['active', 'trialing', 'past_due'].includes(props.customer.status))

// ---------- Plan ----------
const samePlan = computed(() => plan.value === props.customer.plan && cycle.value === props.customer.cycle)
const cycleChanges = computed(() => cycle.value !== props.customer.cycle)
const planPrice = computed(() => adminUsdShort(chargeAmount(plan.value, cycle.value) * 100))
// A smaller plan on the same cycle waits for the renewal: the customer keeps what they paid for until then (planChangeWaits).
const waitingPlan = computed(() => (isPlanId(props.customer.pendingPlan) ? props.customer.pendingPlan : null))
const planWaits = computed(() => planChangeWaits(props.customer.status, props.customer.plan, props.customer.cycle, plan.value, cycle.value))
/** The plan picked is the one that is already waiting for the renewal: there is nothing to change. */
const alreadyWaiting = computed(() => waitingPlan.value === plan.value && !cycleChanges.value)
/** What the account is on, in words: its modules when it is sold in modules, otherwise its plan. */
const planLabel = computed(() => props.customer.modules ?? planName(props.customer.plan))

// ---------- Move a module down ----------
const downPart = computed(() => movable.value.find(p => p.module === downModule.value) ?? null)
const downSizes = computed(() => (downPart.value ? sizesBelow(downPart.value.size) : []))
// Picking another module starts again from the size just below the one it is on.
watch(downModule, () => {
  if (downPart.value && !downSizes.value.includes(downSize.value)) downSize.value = downSizes.value[0]!
})
/** Social Publish, when the account holds it and AI Content is the module being moved: it moves along. */
const downSocial = computed(() => (downModule.value === 'content' ? props.modules?.parts.find(p => p.module === 'social') ?? null : null))
const downCycle = computed<BillingCycle>(() => (props.customer.cycle === 'yearly' ? 'yearly' : 'monthly'))
/** The list price per month of the modules that move, before and after. */
const downPrices = computed(() => {
  const ids: ModuleId[] = downSocial.value ? [downModule.value, 'social'] : [downModule.value]
  const at = (size: PlanId) => ids.reduce((n, id) => n + modulePrice(id, size, downCycle.value), 0) * 100
  return downPart.value ? { now: at(downPart.value.size), then: at(downSize.value) } : null
})
/**
 * What does not fit the smaller size yet, by name. The server checks again (and also the account as a whole when its
 * largest size gets smaller) and refuses with the same kind of sentence.
 */
const downBlockers = computed(() => {
  const out: string[] = []
  const limit = PLANS[downSize.value]
  for (const part of [downPart.value, downSocial.value]) {
    if (!part) continue
    const isSocial = part.module === 'social'
    // Social Publish works on the websites of AI Content, so only its people are counted a second time.
    if (!isSocial && part.sites.length > limit.siteLimit) {
      out.push(`${MODULES[part.module].name} works on ${part.sites.length} websites now (${part.sites.join(', ')}) and ${limit.name} allows ${limit.siteLimit}.`)
    }
    if (part.people.length > limit.seatLimit) {
      out.push(`${part.people.length} people use ${MODULES[part.module].name} now (${part.people.join(', ')}) and ${limit.name} has ${limit.seatLimit === 1 ? '1 seat' : `${limit.seatLimit} seats`}.`)
    }
  }
  return out
})
/** The size picked is the one this module is already set to move down to. */
const downAlreadySet = computed(() => downPart.value?.coming === downSize.value)

// ---------- Trial ----------
const trialEnd = computed(() => props.customer.trialEnd ?? props.customer.periodEnd)
const newTrialEnd = computed(() => {
  const from = Math.max(trialEnd.value ? new Date(trialEnd.value).getTime() : 0, Date.now())
  return new Date(from + (Number(days.value) || 0) * 86400_000).toISOString()
})

// ---------- Credits ----------
const held = computed(() => props.credits?.[creditKind.value] ?? null)
const creditDelta = computed(() => (creditDirection.value === 'add' ? 1 : -1) * Math.floor(Number(creditQty.value) || 0))

// ---------- Refund ----------
const refundCents = computed(() => Math.round(Number(refundAmount.value) * 100))
const refundValid = computed(() => !!props.payment && Number.isFinite(refundCents.value) && refundCents.value > 0 && refundCents.value <= props.payment.amountCents)
const fullRefund = computed(() => refundCents.value === props.payment?.amountCents)
// "Also cancel the plan now": only for a plan payment on a running plan, and only for staff who may cancel plans as
// well as refund (the server checks both again).
const canAlsoCancel = computed(() => !!props.payment && props.payment.type !== 'credit_purchased' && planRunning.value && can('subscriptions.manage'))

const close = () => emit('update:action', null)

/** Sends one change to the server. `done` is what the page then says: fixed words, or worked out from the answer. */
async function send<T = unknown>(path: string, body: Record<string, unknown>, done: string | ((answer: T) => string)) {
  busy.value = true
  error.value = ''
  try {
    const answer = await $fetch<T>(`/api/admin/customers/${props.customer.id}/${path}`, { method: 'POST', body })
    emit('done', typeof done === 'string' ? done : done(answer))
    if (cancelAfterRefund) emit('update:action', 'cancel')
    else close()
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

const savePlan = () => {
  const name = PLANS[plan.value].name
  const renewal = fmtDate(props.customer.periodEnd)
  return send<{ change: PlanChange }>('plan', { plan: plan.value, cycle: cycle.value, note: note.value }, ({ change }) =>
    change === 'renewal' ? `The plan changes to ${name} on ${renewal}. Until then they keep ${planName(props.customer.plan)}.`
      : change === 'kept' ? `They keep ${name}. The change that was waiting is dropped.`
        : `Plan changed to ${name} (${cycle.value}).`)
}
const saveModuleDown = () => {
  const part = downPart.value!
  const to = modulePartName(part.module, downSize.value)
  return send<{ modules: string; from: string | null }>('module-down', { module: downModule.value, size: downSize.value, note: note.value }, ({ modules, from }) =>
    `${part.name} moves down to ${to} on ${fmtDate(from)}. Until then they keep ${part.name}. From that day the account holds ${modules}.`)
}
const saveTrial = () => send('trial', { days: Math.floor(Number(days.value)), note: note.value }, `Trial extended to ${fmtDate(newTrialEnd.value)}.`)
const saveCancel = () => send('cancel', { mode: cancelMode.value, note: note.value },
  cancelMode.value === 'now' ? 'Plan canceled.' : cancelMode.value === 'resume' ? 'The plan will keep renewing.' : 'The plan will end at the period end.')
const saveCredits = () => send('credits', { kind: creditKind.value, delta: creditDelta.value, note: note.value },
  `${creditDelta.value > 0 ? 'Added' : 'Took back'} ${creditName(creditKind.value, Math.abs(creditDelta.value))} in extra credits.`)
const saveSuspend = () => send('suspend', { suspended: !props.customer.suspended, reason: note.value },
  props.customer.suspended ? 'Suspension lifted.' : 'Account suspended.')
const saveRefund = () => {
  const refunded = `${adminUsd(refundCents.value)} refunded.`
  const cancelPlan = canAlsoCancel.value && alsoCancel.value
  return send<{ planCanceled: boolean; cancelError: string | null }>('refund', {
    paymentId: props.payment!.id, ...(fullRefund.value ? {} : { amountCents: refundCents.value }), ...(cancelPlan ? { cancelPlan: true } : {}), note: note.value
  }, (answer) => {
    // The money is back but the plan is still running: carry on in the Cancel plan pop-up instead of closing.
    if (answer.cancelError) cancelAfterRefund = `${refunded} But the plan could not be canceled and is still running (${answer.cancelError}). Cancel it here.`
    return answer.planCanceled ? `${refunded} Plan canceled.` : refunded
  })
}

const field = 'mt-1 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-primary'
const labelClass = 'block text-xs font-bold text-muted-foreground'
</script>

<template>
  <!-- Change plan -->
  <AdminDialog
    v-if="action === 'plan'"
    title="Change plan"
    :confirm-label="samePlan && waitingPlan ? `Keep ${planName(customer.plan)}` : 'Change plan'"
    :busy="busy"
    :error="error"
    :disabled="(samePlan && !waitingPlan) || alreadyWaiting"
    @close="close"
    @confirm="savePlan"
  >
    <p class="text-muted-foreground">
      {{ who }} is on <b class="text-foreground">{{ planName(customer.plan) }} ({{ customer.cycle }})</b>.
      <template v-if="waitingPlan">It is set to change to <b class="text-foreground">{{ planName(waitingPlan) }}</b> on {{ fmtDate(customer.periodEnd) }}.</template>
    </p>
    <div class="grid grid-cols-2 gap-3">
      <label :class="labelClass">Plan
        <select v-model="plan" :class="field"><option v-for="id in planIds" :key="id" :value="id">{{ PLANS[id].name }}</option></select>
      </label>
      <label :class="labelClass">Billing
        <select v-model="cycle" :class="field"><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select>
      </label>
    </div>
    <p v-if="alreadyWaiting" class="text-xs text-muted-foreground">This plan is already set to start on {{ fmtDate(customer.periodEnd) }}.</p>
    <p v-else-if="samePlan && waitingPlan" class="rounded-xl bg-secondary px-3.5 py-2.5 text-xs font-semibold text-secondary-foreground">
      They keep {{ planName(customer.plan) }} and the change to {{ planName(waitingPlan) }} is dropped. Nothing is charged today.
    </p>
    <p v-else-if="samePlan" class="text-xs text-muted-foreground">This is the plan they already have.</p>
    <p v-else-if="planWaits" class="rounded-xl bg-secondary px-3.5 py-2.5 text-xs font-semibold text-secondary-foreground">
      This is a smaller plan, so it waits for the renewal. The customer keeps {{ planName(customer.plan) }} until {{ fmtDate(customer.periodEnd) }}. On that day {{ PLANS[plan].name }} starts and {{ planPrice }} is charged. Nothing is refunded.
    </p>
    <p v-else-if="customer.status === 'trialing'" class="rounded-xl bg-secondary px-3.5 py-2.5 text-xs font-semibold text-secondary-foreground">
      The new plan starts now and nothing is charged today. The free trial goes on, and {{ planPrice }} is charged when it ends.
    </p>
    <p v-else-if="cycleChanges && onStripe" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
      Switching between monthly and yearly starts a new billing period. The customer's card is charged {{ planPrice }} now, minus the unused days of the current period.
    </p>
    <p v-else-if="onStripe" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
      This is a bigger plan, so it starts now. The difference for the rest of the current period is charged to the customer's card now.
    </p>
    <p v-else class="rounded-xl bg-secondary px-3.5 py-2.5 text-xs font-semibold text-secondary-foreground">
      The new plan starts now. The new price ({{ planPrice }} per {{ cycle === 'yearly' ? 'year' : 'month' }}) is charged from the next renewal.
    </p>
    <label :class="labelClass">Note for the team (optional)
      <input v-model="note" type="text" maxlength="500" :class="field" placeholder="Why is this changing?" />
    </label>
  </AdminDialog>

  <!-- Move a module down -->
  <AdminDialog
    v-else-if="action === 'module_down'"
    title="Move a module down"
    confirm-label="Move down at the renewal"
    :busy="busy"
    :error="error"
    :disabled="!downPart || downAlreadySet || downBlockers.length > 0"
    @close="close"
    @confirm="saveModuleDown"
  >
    <p class="text-muted-foreground">
      {{ who }} holds <b class="text-foreground">{{ modules?.name ?? planLabel }} ({{ customer.cycle }})</b>.
      <template v-if="modules?.waiting">From {{ fmtDate(modules.waiting.from) }} it is set to hold <b class="text-foreground">{{ modules.waiting.name }}</b>.</template>
    </p>
    <p v-if="!downPart" class="rounded-xl bg-muted/60 px-3.5 py-2.5 text-xs font-semibold text-muted-foreground">
      No module of this account can go a size smaller: each one is on the smallest size already, or is set to be removed at the renewal.
    </p>
    <template v-else>
      <div class="grid grid-cols-2 gap-3">
        <label :class="labelClass">Module
          <select v-model="downModule" :class="field"><option v-for="p in movable" :key="p.module" :value="p.module">{{ p.name }}</option></select>
        </label>
        <label :class="labelClass">Smaller size
          <select v-model="downSize" :class="field"><option v-for="id in downSizes" :key="id" :value="id">{{ PLANS[id].name }}</option></select>
        </label>
      </div>
      <p v-if="downAlreadySet" class="text-xs text-muted-foreground">{{ MODULES[downPart.module].name }} is already set to move down to {{ PLANS[downSize].name }} on {{ fmtDate(customer.periodEnd) }}.</p>
      <div v-else-if="downBlockers.length" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
        <p>This does not fit {{ PLANS[downSize].name }} yet. The customer has to take the extra ones off the module first (on their Websites and Team pages):</p>
        <ul class="mt-1 list-disc space-y-0.5 pl-4"><li v-for="b in downBlockers" :key="b">{{ b }}</li></ul>
      </div>
      <p v-else class="rounded-xl bg-secondary px-3.5 py-2.5 text-xs font-semibold text-secondary-foreground">
        Nothing changes today, nothing is charged and nothing is refunded. The customer keeps {{ downPart.name }} until {{ fmtDate(customer.periodEnd) }}.
        On that day {{ modulePartName(downPart.module, downSize) }} starts<template v-if="downSocial"> (Social Publish always has the size of AI Content, so it moves with it)</template><template v-if="downPrices">,
        at a list price of {{ adminUsdShort(downPrices.then) }} a month instead of {{ adminUsdShort(downPrices.now) }}{{ downCycle === 'yearly' ? ', charged for 12 months at once' : '' }}</template>.
        Anything else that already waits for the renewal stays as it is.
      </p>
    </template>
    <label :class="labelClass">Note for the team (optional)
      <input v-model="note" type="text" maxlength="500" :class="field" placeholder="Why is this module moving down?" />
    </label>
  </AdminDialog>

  <!-- Extend trial -->
  <AdminDialog v-else-if="action === 'trial'" title="Extend free trial" confirm-label="Extend trial" :busy="busy" :error="error" :disabled="!(days >= 1 && days <= 30)" @close="close" @confirm="saveTrial">
    <p class="text-muted-foreground">The trial of {{ who }} ends on <b class="text-foreground">{{ fmtDate(trialEnd) }}</b>. Their card is not charged until the new end date.</p>
    <label :class="labelClass">Days to add (1 to 30)
      <input v-model.number="days" type="number" min="1" max="30" step="1" :class="field" />
    </label>
    <p class="text-xs font-semibold text-muted-foreground">New end date: <span class="text-foreground">{{ fmtDate(newTrialEnd) }}</span></p>
    <label :class="labelClass">Note for the team (optional)
      <input v-model="note" type="text" maxlength="500" :class="field" />
    </label>
  </AdminDialog>

  <!-- Cancel / resume -->
  <AdminDialog
    v-else-if="action === 'cancel'"
    :title="customer.cancelAtPeriodEnd ? 'Plan is set to cancel' : 'Cancel plan'"
    :confirm-label="cancelMode === 'now' ? 'Cancel plan now' : cancelMode === 'resume' ? 'Keep the plan' : 'Cancel at period end'"
    :danger="cancelMode !== 'resume'"
    :busy="busy"
    :error="error"
    @close="close"
    @confirm="saveCancel"
  >
    <p class="text-muted-foreground">{{ who }}, {{ planLabel }} plan. Current period ends {{ fmtDate(customer.periodEnd) }}.</p>
    <fieldset class="space-y-2">
      <legend class="sr-only">What should happen</legend>
      <label v-if="customer.cancelAtPeriodEnd" class="flex cursor-pointer gap-3 rounded-xl border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-secondary">
        <input v-model="cancelMode" type="radio" value="resume" class="mt-0.5 accent-[hsl(var(--primary))]" />
        <span><b>Keep the plan</b><span class="block text-xs text-muted-foreground">Undo the cancellation. It renews as usual.</span></span>
      </label>
      <label v-else class="flex cursor-pointer gap-3 rounded-xl border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-secondary">
        <input v-model="cancelMode" type="radio" value="period_end" class="mt-0.5 accent-[hsl(var(--primary))]" />
        <span><b>Cancel at period end</b><span class="block text-xs text-muted-foreground">They keep access until {{ fmtDate(customer.periodEnd) }} and are not charged again.</span></span>
      </label>
      <label class="flex cursor-pointer gap-3 rounded-xl border border-border p-3 has-[:checked]:border-rose-400 has-[:checked]:bg-rose-50">
        <input v-model="cancelMode" type="radio" value="now" class="mt-0.5 accent-rose-600" />
        <span><b>Cancel immediately</b><span class="block text-xs text-muted-foreground">Access ends right now. Nothing is refunded by this: refund a payment separately if needed.</span></span>
      </label>
    </fieldset>
    <label :class="labelClass">Note for the team (optional)
      <input v-model="note" type="text" maxlength="500" :class="field" placeholder="Why?" />
    </label>
  </AdminDialog>

  <!-- Credits -->
  <AdminDialog
    v-else-if="action === 'credits'"
    title="Add or take back credits"
    :confirm-label="creditDirection === 'add' ? 'Add credits' : 'Take credits back'"
    :busy="busy"
    :error="error"
    :disabled="!creditDelta || note.trim().length < 3"
    @close="close"
    @confirm="saveCredits"
  >
    <p class="text-muted-foreground">Free credits for {{ who }}. No payment is taken and nothing is added to revenue.</p>
    <div class="grid grid-cols-3 gap-3">
      <label :class="labelClass">Type
        <select v-model="creditKind" :class="field"><option value="article">AI articles</option><option value="scan_full">Full scans</option></select>
      </label>
      <label :class="labelClass">Action
        <select v-model="creditDirection" :class="field"><option value="add">Add</option><option value="remove">Take back</option></select>
      </label>
      <label :class="labelClass">How many
        <input v-model.number="creditQty" type="number" min="1" :max="STAFF_CREDIT_CAP" step="1" :class="field" />
      </label>
    </div>
    <p v-if="held !== null" class="text-xs font-semibold text-muted-foreground">
      They hold {{ held }} now. After this: <span class="text-foreground">{{ Math.max(0, held + creditDelta) }}</span> (the most an account can hold is {{ STAFF_CREDIT_CAP }}).
    </p>
    <p v-if="customer.status !== 'active'" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">Credits can only be used while a paid plan is active. This account is not on an active paid plan right now.</p>
    <label :class="labelClass">Reason (required)
      <input v-model="note" type="text" maxlength="500" :class="field" placeholder="For example: goodwill after a failed scan" />
    </label>
  </AdminDialog>

  <!-- Suspend -->
  <AdminDialog
    v-else-if="action === 'suspend'"
    :title="customer.suspended ? 'Lift suspension' : 'Suspend account'"
    :confirm-label="customer.suspended ? 'Lift suspension' : 'Suspend account'"
    :danger="!customer.suspended"
    :busy="busy"
    :error="error"
    :disabled="!customer.suspended && note.trim().length < 3"
    @close="close"
    @confirm="saveSuspend"
  >
    <p v-if="customer.suspended" class="text-muted-foreground">{{ who }} and their team will be able to use the app again.</p>
    <template v-else>
      <p class="text-muted-foreground">{{ who }} and everyone on their team are locked out of the app (sites, scans, articles, billing) until the suspension is lifted. They see a message asking them to contact support.</p>
      <p class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">This does not cancel their plan: they keep being charged. Cancel the plan as well if they should not pay.</p>
    </template>
    <label :class="labelClass">{{ customer.suspended ? 'Note for the team (optional)' : 'Reason (required)' }}
      <input v-model="note" type="text" maxlength="500" :class="field" />
    </label>
  </AdminDialog>

  <!-- Refund -->
  <AdminDialog
    v-else-if="action === 'refund' && payment"
    title="Refund a payment"
    :confirm-label="!refundValid ? 'Refund' : canAlsoCancel && alsoCancel ? `Refund ${adminUsd(refundCents)} and cancel the plan` : `Refund ${adminUsd(refundCents)}`"
    danger
    :busy="busy"
    :error="error"
    :disabled="!refundValid || note.trim().length < 3"
    @close="close"
    @confirm="saveRefund"
  >
    <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl bg-muted/50 px-3.5 py-3 text-xs">
      <dt class="font-bold text-muted-foreground">Customer</dt><dd class="truncate">{{ who }}</dd>
      <dt class="font-bold text-muted-foreground">Payment</dt><dd>{{ paymentLabels[payment.type].label }}{{ payment.detail ? `: ${payment.detail}` : payment.plan ? `: ${planName(payment.plan)}` : '' }}, {{ fmtDate(payment.createdAt) }}</dd>
      <dt class="font-bold text-muted-foreground">Paid</dt><dd class="font-bold tabular-nums">{{ adminUsd(payment.amountCents) }}{{ payment.invoiceNumber ? ` (invoice ${payment.invoiceNumber})` : '' }}</dd>
    </dl>
    <label :class="labelClass">Amount to refund (USD)
      <input v-model="refundAmount" type="number" min="0.01" :max="payment.amountCents / 100" step="0.01" inputmode="decimal" :class="field" />
    </label>
    <p v-if="refundAmount && !refundValid" class="text-xs font-semibold text-rose-600">Enter an amount between $0.01 and {{ adminUsd(payment.amountCents) }}.</p>
    <p v-if="payment.viaStripe" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
      The money goes back to the customer's card through Stripe. This cannot be undone. If part of this payment was refunded before, Stripe only allows what is left.
    </p>
    <p v-else class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">This is a simulated (test) payment: no real money moves, only the records change.</p>
    <p v-if="payment.type === 'credit_purchased'" class="text-xs text-muted-foreground">A full refund of a credit pack takes the unused credits back.</p>
    <label v-else-if="canAlsoCancel" class="flex cursor-pointer gap-3 rounded-xl border border-border p-3 has-[:checked]:border-rose-400 has-[:checked]:bg-rose-50">
      <input v-model="alsoCancel" type="checkbox" class="mt-0.5 accent-rose-600" />
      <span><b>Also cancel the plan now</b><span class="block text-xs text-muted-foreground">Access ends right away and the card is not charged again. Left unticked, the {{ planLabel }} plan keeps running and renews as usual.</span></span>
    </label>
    <p v-else-if="planRunning" class="text-xs text-muted-foreground">The plan keeps running after a refund. Cancel it separately if the customer is leaving.</p>
    <label :class="labelClass">Reason (required)
      <input v-model="note" type="text" maxlength="500" :class="field" placeholder="For example: charged twice, asked within 14 days" />
    </label>
  </AdminDialog>
</template>
