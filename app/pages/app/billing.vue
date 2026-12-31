<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Plan & billing — PostingExpress.ai'), robots: 'noindex' })

const auth = useAuth()
const { can } = useCan()
const { account } = auth
// The page's three requests start at the same time and are waited for once, further down (see `await Promise.all`).
const eventsLoad = useFetch<BillingEvent[]>('/api/billing/events', { default: () => [] })
const { data: events, refresh: refreshEvents } = eventsLoad

const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' }) : '–'
// Always "US$": a bare $ is also Hong Kong's and Taiwan's dollar (shared/utils/displayCurrency.ts).
const money = (n: number) => formatUsd(n, uiTag())

const hasPlan = computed(() => account.value?.access === 'full' || account.value?.access === 'grace')
// The status in English: statusTone below compares it, and the page shows it through tx().
const statusLabel = computed(() => {
  const a = account.value
  if (!a) return ''
  if (a.access === 'grace') return phrase('Payment failed')
  if (a.access === 'expired') return phrase('Expired')
  if (a.access === 'free') return phrase('Free')
  if (a.cancelAtPeriodEnd) return phrase('Canceling')
  return a.status === 'trialing' ? phrase('Free trial') : phrase('Active')
})
const statusTone = computed(() => {
  const s = statusLabel.value
  return s === 'Active' || s === 'Free trial' ? 'bg-emerald-100 text-emerald-700' : s === 'Free' ? 'bg-zinc-100 text-zinc-600' : 'bg-rose-100 text-rose-700'
})
const nextLine = computed(() => {
  const a = account.value
  if (!a) return ''
  if (a.access === 'grace') return tx('Your last payment failed. Update your card before {date} to keep your account.', { date: fmtDate(a.graceEndsAt) })
  if (!SEO_FEATURES_LIVE && a.access === 'expired') return tx('Your plan has ended.')
  if (!SEO_FEATURES_LIVE && a.access === 'free') return tx('You do not have a plan yet.')
  if (a.access === 'expired') return tx('Your plan has ended. Choose a plan below to unlock your dashboard and full scans again.')
  if (a.access === 'free') return tx('You do not have a plan yet. Start your 7-day free trial to run your analysis and unlock your dashboard.')
  // With a promo code on the plan, the next payment is the reduced one (the server only sends the code while it still counts).
  // When a smaller plan waits for the renewal, the next payment is that plan's price. The same for an account sold
  // in modules: what it holds from the renewal on is what the next payment is for.
  const comingFull = a.billingModel === 'modules'
    ? pickChargeAmount(a.pendingModules ?? pickOf(a.modules), a.billingCycle)
    : chargeAmount(a.pendingPlan ?? a.plan, a.billingCycle)
  const amount = money(chargeCentsWith(comingFull * 100, a.billingCycle, a.discount, null) / 100)
  if (a.cancelAtPeriodEnd) return tx('Your plan ends on {date}. You won\'t be charged again.', { date: fmtDate(a.periodEnd) })
  if (a.status === 'trialing') return tx('Your free trial ends on {date}. Then we charge {amount} to your card automatically.', { date: fmtDate(a.trialEnd ?? a.periodEnd), amount })
  return tx('Next charge: {amount} on {date}. Renews automatically.', { amount, date: fmtDate(a.periodEnd) })
})

const eventLabel: Record<BillingEvent['type'], string> = {
  trial_started: phrase('Free trial started'),
  subscribed: phrase('Plan started'),
  renewed: phrase('Payment'),
  payment_failed: phrase('Payment failed'),
  card_updated: phrase('Card updated'),
  canceled: phrase('Plan canceled'),
  expired: phrase('Plan expired'),
  plan_changed: phrase('Plan changed'),
  credit_purchased: phrase('Extra credits'),
  refunded: phrase('Refund')
}

const busy = ref('')
const error = ref('')
const notice = ref('')
const emptyCard = () => ({ number: '', expiry: '', cvc: '', zip: '' })
const card = ref(emptyCard())
const cardOpen = ref(false)

async function run(key: string, fn: () => Promise<Me>, done: string) {
  busy.value = key
  error.value = ''
  notice.value = ''
  try {
    auth.me.value = await fn()
    notice.value = done
    card.value = emptyCard()
    cardOpen.value = false
    await refreshEvents()
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = ''
  }
}

// With Stripe on, card details are typed on Stripe's own secure page, never on ours.
const stripeOn = computed(() => account.value?.billingProvider === 'stripe')
const route = useRoute()
// Coming back from Stripe without paying. An account with no plan gets this said in the locked notice instead.
const checkoutCanceled = route.query.checkout === 'canceled'
if (checkoutCanceled && hasPlan.value) notice.value = tx('Payment canceled. You were not charged.')
// One free trial per account: the server gives none to an account that has started one before (see createPlanCheckout).
const trialAvailable = computed(() => !events.value.some(e => e.type === 'trial_started'))
/** Why the rest of the dashboard is locked, for an account without a trial or paid plan. */
const lockedLine = computed(() => {
  if (!account.value || hasPlan.value) return ''
  if (!SEO_FEATURES_LIVE) return tx('**Your dashboard is locked.** It opens when your plan starts.')
  if (!can('billing.plan')) return tx('**Your dashboard is locked.** Ask the account owner to start a plan to open it.')
  if (account.value.access === 'expired' || !trialAvailable.value) return tx('**Your dashboard is locked.** Choose a plan below to open it again.')
  return tx('**Your dashboard opens once your 7-day free trial has started.** Choose a plan below and enter your card. Nothing is charged until the trial ends, and you can cancel before then.')
})
/** Asks the server for one of Stripe's pages and goes there. The button keeps spinning until the browser leaves. */
async function goToStripe(key: string, url: string, body?: object) {
  busy.value = key
  error.value = ''
  notice.value = ''
  try {
    const res = await $fetch<{ url: string }>(url, { method: 'POST', body })
    await navigateTo(res.url, { external: true })
  } catch (err) {
    error.value = apiErrorMessage(err)
    busy.value = ''
  }
}
const openCardPage = () => goToStripe('card', '/api/billing/portal')
const invoiceHref = (e: BillingEvent) => `/api/billing/invoices/${e.id}`

function checkCard() {
  const parsed = cardSchema.safeParse(card.value)
  if (!parsed.success) error.value = tx(parsed.error.issues[0]!.message)
  return parsed.success
}

const updateCard = () => checkCard() && run('card', () => $fetch<Me>('/api/billing/card', { method: 'POST', body: card.value }), tx('Card saved.'))
// "Cancel plan" first opens a dialog that confirms and asks why (optional). "Keep my plan" needs no questions.
const cancelOpen = ref(false)
const setCancel = async (cancel: boolean, answer: { reason?: CancelReasonId; comment?: string } = {}) => {
  await run('cancel', () => $fetch<Me>('/api/billing/cancel', { method: 'POST', body: { cancel, ...answer } }),
    cancel ? tx('Your plan will end at the end of this period.') : tx('Your plan will keep renewing.'))
  cancelOpen.value = false
}

const usageLoad = useFetch<ScanUsage>('/api/scans/usage')
const { data: usage, refresh: refreshUsage } = usageLoad
const resetText = computed(() => usage.value?.resetsAt ? new Date(usage.value.resetsAt).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short' }) : '')

// AI article balance: plan articles left this calendar month, extra credits, and what is scheduled in the next 30 days.
const articleUsageLoad = useFetch<ArticleUsage>('/api/articles/usage')
const { data: articleUsage, refresh: refreshArticles } = articleUsageLoad
await Promise.all([eventsLoad, usageLoad, articleUsageLoad])
const unlimitedArticles = computed(() => (articleUsage.value?.quota ?? 0) >= 9999)
const articlesLeft = computed(() => articleUsage.value ? Math.max(0, articleUsage.value.quota - articleUsage.value.used) : 0)
const renewsText = computed(() => articleUsage.value ? new Date(`${articleUsage.value.renewsOn}T00:00:00`).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short' }) : '')
/** How many more articles fit before the plan's articles start again: one whole sentence, with the number in bold. */
const moreArticlesLine = computed(() => {
  const credits = articleUsage.value?.creditsLeft ?? 0
  const values = { count: articlesLeft.value + credits, date: renewsText.value, plan: articlesLeft.value, extra: credits }
  if (credits) {
    return values.count === 1
      ? tx('You can add **{count}** more article before {date} ({plan} from your plan, {extra} from extra credits).', values)
      : tx('You can add **{count}** more articles before {date} ({plan} from your plan, {extra} from extra credits).', values)
  }
  return values.count === 1 ? tx('You can add **{count}** more article before {date}.', values) : tx('You can add **{count}** more articles before {date}.', values)
})

// The buttons that ask the AI: what is left of each this month (see ACTION_LIMITS). Articles have their own card above.
const allowances = useAllowances()
const earlyTabs = useEarlyTabs()
const buttonUses = computed(() => {
  const u = allowances.usage.value
  if (!u?.allowed || u.unlimited) return []
  // The Social tab's buttons are listed once the tab is open. "Post to X" waits until X itself can be connected:
  // before that X says "Coming soon" on the Social tab, so its allowance could not be used. An account the owner
  // tries new tabs on has both already (see useEarlyTabs).
  return (Object.keys(ACTION_LIMITS) as ButtonActionId[])
    .filter(id => (socialTabReady() || earlyTabs.value || !SOCIAL_ACTION_IDS.includes(id)) && (id !== 'x_posts' || socialNetworkReady('x') || earlyTabs.value))
    .map(id => u.actions[id]).filter(a => a.limit > 0)
})
const usesResetText = computed(() => allowances.usage.value ? actionResetText(allowances.usage.value.period, uiTag('en-GB')) : '')

// Extra credits: one-off packs bought on top of the plan (see CREDITS in plans.ts).
const creditKind = ref<CreditKind | null>(null)
async function boughtCredits() {
  await Promise.all([refreshUsage(), refreshArticles(), refreshEvents()])
}

// Pay now instead of waiting for the trial to end. The trial report is already fully analysed, so it unlocks
// right away with no new scan. The button only opens the confirmation box, which names the amount and takes the
// payment (see useSubscribeNow); this runs once the payment has gone through.
const sub = useSubscribeNow()
const subscribeNow = () => {
  error.value = ''
  notice.value = ''
  return sub.subscribe(async () => {
    notice.value = tx('You are subscribed. Your full report is unlocked.')
    // Everything on this page that a paid plan changes: the history, and what is left of scans, articles and AI buttons.
    await Promise.all([refreshEvents(), refreshUsage(), refreshArticles(), allowances.refresh()])
  })
}

const plan = ref<PlanId>(account.value?.plan ?? 'growth')
// Starts on the billing cycle the account already pays on, so "Change plan" shows the prices it actually pays.
// An account with no running plan picks a new one under "Choose a plan", which opens on yearly like every plan picker.
const cycle = ref<BillingCycle>(hasPlan.value && account.value ? account.value.billingCycle : DEFAULT_BILLING_CYCLE)
const isCurrent = (id: PlanId) => account.value?.plan === id && account.value.billingCycle === cycle.value
/**
 * A smaller plan the account asked for. It waits for the renewal: until then the account keeps the plan it paid for,
 * and on the renewal day the smaller plan starts and its price is charged (see planChangeWaits in shared/utils/plans.ts).
 */
const pendingPlan = computed(() => account.value?.pendingPlan ?? null)
const isPending = (id: PlanId) => pendingPlan.value === id && account.value?.billingCycle === cycle.value
/** Would moving to this plan, on the cycle picked, wait for the renewal? */
const waitsForRenewal = (id: PlanId) => {
  const a = account.value
  return !!a && planChangeWaits(a.status, a.plan, a.billingCycle, id, cycle.value)
}
/** The billing cycle as a word: "monthly" or "yearly". */
const cycleWord = (c: BillingCycle) => (c === 'yearly' ? tx('yearly') : tx('monthly'))
// During a free trial a plan change costs nothing: the trial goes on and the new plan is charged when it ends.
const onTrial = computed(() => account.value?.status === 'trialing')
/**
 * Said before a move from yearly to monthly, after the sentence about the new billing period: the unused days of a
 * year are worth more than a month, and what is left over goes back to the card (server/services/billing/leftover.ts).
 */
const leftoverLine = () => tx('If the unused days are worth more than the new price, the difference is refunded to your card.')
/**
 * The question asked before a plan is changed. It says when the card is charged, which is what the server then does
 * (see changePlan in server/services/billing): nothing during a free trial; now for a bigger plan, and for a move
 * between monthly and yearly (a new billing period starts); at the renewal for a smaller plan, which only starts then.
 */
function switchQuestion(id: PlanId) {
  const a = account.value
  const yearly = cycle.value === 'yearly'
  const v = { plan: PLANS[id].name, date: fmtDate(a?.trialEnd ?? a?.periodEnd ?? null) }
  if (a && waitsForRenewal(id)) {
    const keeps = { ...v, current: a.planName }
    return yearly
      ? tx('Switch to {plan}, billed yearly? You keep {current} until {date}. The new plan and its price start on that day.', keeps)
      : tx('Switch to {plan}, billed monthly? You keep {current} until {date}. The new plan and its price start on that day.', keeps)
  }
  if (onTrial.value) {
    return yearly
      ? tx('Switch to {plan}, billed yearly? Your free trial goes on and nothing is charged today. When the trial ends on {date}, your card is charged for the new plan.', v)
      : tx('Switch to {plan}, billed monthly? Your free trial goes on and nothing is charged today. When the trial ends on {date}, your card is charged for the new plan.', v)
  }
  if (stripeOn.value && a?.billingCycle !== cycle.value) {
    return yearly
      ? tx('Switch to {plan}, billed yearly? A new billing period starts today: the new price is charged to your card now, minus the unused days of your current period.', v)
      : tx('Switch to {plan}, billed monthly? A new billing period starts today: the new price is charged to your card now, minus the unused days of your current period.', v) + ' ' + leftoverLine()
  }
  if (stripeOn.value && isUpgrade(a?.plan, id, cycle.value)) {
    return yearly
      ? tx('Switch to {plan}, billed yearly? The difference for the rest of your current period is charged to your card now.', v)
      : tx('Switch to {plan}, billed monthly? The difference for the rest of your current period is charged to your card now.', v)
  }
  return yearly
    ? tx('Switch to {plan}, billed yearly? The new price applies from your next renewal.', v)
    : tx('Switch to {plan}, billed monthly? The new price applies from your next renewal.', v)
}
const switchPlan = (id: PlanId) => {
  const name = PLANS[id].name
  const yearly = cycle.value === 'yearly'
  const ask = switchQuestion(id)
  // A smaller plan only starts at the renewal: the line under the plan's name says which plan and when.
  const done = waitsForRenewal(id) ? tx('Saved.')
    : yearly ? tx('Your plan is now {plan}, billed yearly.', { plan: name }) : tx('Your plan is now {plan}, billed monthly.', { plan: name })
  if (!confirm(ask)) return
  return run('plan-' + id, () => $fetch<Me>('/api/billing/plan', { method: 'POST', body: { plan: id, cycle: cycle.value } }), done)
    // The new plan has its own scan and article allowances, so the balances below change at once.
    .then(() => Promise.all([refreshUsage(), refreshArticles()]))
}
/**
 * Drops the smaller plan that was waiting for the renewal: the account stays on the plan it has. Asking the server
 * for the plan the account is on does this. Nothing is charged, so there is nothing to confirm.
 */
const keepPlan = () => {
  const a = account.value
  if (!a) return
  return run('plan-' + a.plan, () => $fetch<Me>('/api/billing/plan', { method: 'POST', body: { plan: a.plan, cycle: a.billingCycle } }),
    tx('You keep {plan}. The planned change is dropped.', { plan: a.planName }))
}
// ---------- Modules ----------
// Two things change on this page with the modules (shared/utils/modules.ts):
// - an account that is sold in modules sees what it holds, and "Change my plans" in place of "Change plan";
// - where the modules are sold (see useModuleSales), an account without a plan picks modules under "Choose a plan".
// An account on one of the plans from before the modules keeps the page as it was.
const sellModules = useModuleSales()
const inModules = computed(() => account.value?.billingModel === 'modules')
/** What the account holds and pays for, when it is sold in modules. */
const heldPick = computed<ModulePick | null>(() => (inModules.value && account.value ? pickOf(account.value.modules) : null))
/** What the account has, by name: "SEO & GEO Scan Growth + AI Content Explore", or the plan's name. */
const heldName = computed(() => (heldPick.value ? pickName(heldPick.value) : account.value?.planName ?? ''))
/** What one payment is, in full, in dollars. */
const fullPrice = computed(() => (account.value ? accountFullCents(account.value) / 100 : 0))
/** A change of modules that waits for the renewal: a module the customer removed, or a size our team set smaller. */
const pendingPick = computed(() => account.value?.pendingModules ?? null)
/**
 * What the picker shows: for an account sold in modules, what it will hold (the waiting change, or what it has);
 * for an account without a plan, what it is about to start.
 */
const wanted = ref<ModulePick>(heldPick.value ? { ...(pendingPick.value ?? heldPick.value) } : { scan: 'growth', content: 'growth', social: false })
watch([heldPick, pendingPick], () => {
  if (heldPick.value) wanted.value = { ...(pendingPick.value ?? heldPick.value) }
})
// From a locked tab ("Add AI Content" leads here with ?add=content): that module is already ticked.
const addModule = (['scan', 'content', 'social'] as const).find(m => m === route.query.add)
if (addModule && (heldPick.value || !hasPlan.value)) {
  if (addModule === 'social') wanted.value = { ...wanted.value, social: !!wanted.value.content }
  else if (!wanted.value[addModule]) wanted.value = { ...wanted.value, [addModule]: 'starter' }
}
onMounted(() => {
  if (addModule) document.getElementById('change-plans')?.scrollIntoView({ block: 'start' })
})

// ---------- The websites of each plan ----------
// On an account sold in separate plans, SEO & GEO Scan and AI Content each work on as many websites as their own
// size (shared/utils/planCover.ts), and the person who may change the plan chooses which ones. Social Publish
// works on the websites of AI Content. Shown once the account has more than one website: with one there is nothing
// to choose. The lock card and the heads-up after adding a website lead here (`#plan-websites`).
const coverPlans = computed(() => COVER_PLANS.filter(p => !!account.value?.modules[p]))
const showCover = computed(() => inModules.value && hasPlan.value && can('billing.plan') && auth.sites.value.length > 1 && coverPlans.value.length > 0)
/** A testing account with no limits: every plan works on every website it is ticked for. */
const coverUnlimited = computed(() => (account.value?.siteLimit ?? 0) >= 9999)
const coverRoom = (p: CoverPlan) => {
  const size = account.value?.modules[p]
  return { used: auth.sites.value.filter(s => s.cover?.[p]).length, limit: size ? PLANS[size].siteLimit : 0 }
}
const coverFull = (p: CoverPlan) => !coverUnlimited.value && coverRoom(p).used >= coverRoom(p).limit
/** The first day of next month, in words: the day a website can be taken off a plan again. */
const coverNextDay = () => actionResetText(coverMonth(), uiTag('en-GB'))
/** A website was already taken off this plan this month (`Account.coverOpensOn`): the rest stay until next month. */
const coverClosed = (p: CoverPlan) => !!account.value?.coverOpensOn?.[p]
/** A box that cannot be changed now: ticking with no room left, or unticking a second time in one month. */
const coverFixed = (s: Site, p: CoverPlan) => (s.cover?.[p] ? coverClosed(p) : coverFull(p))
const coverNote = ref<{ ok: boolean; text: string } | null>(null)
/** Goes up after every try, so a box the server refused is drawn again as it really is. */
const coverDrawn = ref(0)
async function setCover(s: Site, p: CoverPlan, covered: boolean) {
  const names = { plan: MODULES[p].name, domain: s.domain }
  // Once a month for each plan (only said while the server holds to it: `coverOpensOn` is then filled in).
  if (!covered && account.value?.coverOpensOn && !confirm(tx('Take {domain} off {plan}? You can take one website off each plan in a month, so the next one can come off from {date}.', { ...names, date: coverNextDay() }))) {
    coverDrawn.value++
    return
  }
  busy.value = `cover-${p}-${s.id}`
  coverNote.value = null
  try {
    await auth.setSiteCover(s.id, p, covered)
    coverNote.value = { ok: true, text: covered ? tx('{plan} now works on {domain}.', names) : tx('{plan} no longer works on {domain}.', names) }
  } catch (err) {
    coverNote.value = { ok: false, text: apiErrorMessage(err) }
  } finally {
    busy.value = ''
    coverDrawn.value++
  }
}
onMounted(() => {
  if (route.hash === '#plan-websites') nextTick(() => document.getElementById('plan-websites')?.scrollIntoView({ block: 'start' }))
})
const wantedReady = computed(() => pickProblem(wanted.value) === null)
const cycleChanges = computed(() => account.value?.billingCycle !== cycle.value)
/** Nothing to save: the picker shows what the account will hold anyway. */
const wantedSame = computed(() => !!heldPick.value && samePick(wanted.value, pendingPick.value ?? heldPick.value) && !cycleChanges.value)
/**
 * The question asked before the modules are changed. It says when the card is charged, which is what the server then
 * does (see changeModules in server/services/billing): nothing during a free trial; now, for the days left, for a
 * module that is added or moved up a size; a new billing period for a move between monthly and yearly, in which a
 * module that is removed ends that day; and otherwise a module that is removed stays until the renewal, with nothing
 * refunded.
 */
function modulesQuestion() {
  const a = account.value!
  const name = pickName(wanted.value)
  const first = cycle.value === 'yearly' ? tx('Change your plans to {plan}, billed yearly?', { plan: name }) : tx('Change your plans to {plan}, billed monthly?', { plan: name })
  if (onTrial.value) return first + ' ' + tx('Your free trial goes on and nothing is charged today. When the trial ends on {date}, your card is charged for the new plans.', { date: fmtDate(a.trialEnd ?? a.periodEnd) })
  const date = fmtDate(a.periodEnd)
  const { now, later } = pickChange(heldPick.value!, wanted.value)
  if (cycleChanges.value) {
    const starts = tx('A new billing period starts today: the new price is charged to your card now, minus the unused days of your current period.')
    const period = cycle.value === 'monthly' ? starts + ' ' + leftoverLine() : starts
    // The new period starts with exactly what was picked: what is removed does not wait for a renewal that has
    // just moved a whole period away.
    return later ? first + ' ' + period + ' ' + tx('What you remove ends today.') : first + ' ' + period
  }
  const added = tx('What you add starts now. Your card is charged now for the days left until {date}, and the full price from {date} on.', { date })
  if (now && later) return first + ' ' + added + ' ' + tx('What you remove stays until {date} and ends on that day. Nothing is refunded.', { date })
  if (now) return first + ' ' + added
  return first + ' ' + tx('You keep what you have until {date}. The change starts on that day, and nothing is refunded.', { date })
}
const saveModules = () => {
  if (!account.value || !heldPick.value) return
  // Asking for what the account holds drops a change that was waiting: nothing is charged, so nothing is asked.
  const keep = samePick(wanted.value, heldPick.value) && !cycleChanges.value
  if (!keep && !confirm(modulesQuestion())) return
  const startsNow = onTrial.value || cycleChanges.value || pickChange(heldPick.value, wanted.value).now
  const done = keep ? tx('You keep {plan}. The planned change is dropped.', { plan: heldName.value }) : startsNow ? tx('Your plans were changed.') : tx('Saved.')
  return run('modules', () => $fetch<Me>('/api/billing/modules', { method: 'POST', body: { modules: wanted.value, cycle: cycle.value } }), done)
    // Each module has its own scan, article and AI button allowances, so the balances below change at once.
    .then(() => Promise.all([refreshUsage(), refreshArticles(), allowances.refresh()]))
}
/** Drops the change that was waiting for the renewal: the account keeps what it has. */
const keepModules = () => {
  if (!account.value || !heldPick.value) return
  wanted.value = { ...heldPick.value }
  cycle.value = account.value.billingCycle
  return saveModules()
}

// The one promo code applied under "Choose a plan" (see PromoCodeField). The server checks it again when the plan starts.
const promo = ref<AppliedDiscount | null>(null)
/** What an account without a plan is about to start: a pick of modules where they are sold, one of the plans elsewhere. */
const startName = computed(() => (sellModules.value ? pickName(wanted.value) : PLANS[plan.value].name))
const startBody = computed(() => (sellModules.value ? { modules: wanted.value } : { plan: plan.value }))
const startPrice = computed(() => (sellModules.value ? pickChargeAmount(wanted.value, cycle.value) : chargeAmount(plan.value, cycle.value)))
const startPriceWithPromo = computed(() => (promo.value ? discountedCents(startPrice.value * 100, promo.value, cycle.value) / 100 : startPrice.value))
// The plan survey this browser finished last ("Help me choose my plan" on the price cards or in the sign-up box) goes along,
// so the admin area can compare what it suggested with what is started here.
const surveyBody = () => (sellModules.value ? { surveyId: planSurveyId() } : {})
const startPlan = () => stripeOn.value
  ? goToStripe('start', '/api/billing/checkout', { ...startBody.value, ...surveyBody(), cycle: cycle.value, promoCode: promo.value?.code, timeZone: browserTimeZone() })
  : checkCard() && run('start', () => $fetch<Me>('/api/billing/trial', {
    method: 'POST', body: { ...startBody.value, ...surveyBody(), cycle: cycle.value, card: card.value, promoCode: promo.value?.code }
  }), tx('Your plan is active. Welcome back!'))
</script>

<template>
  <div v-if="account && !can('billing.view')" class="mx-auto mt-10 max-w-md rounded-3xl border border-border bg-white p-8 text-center shadow-soft">
    <span class="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="lock" class="h-6 w-6" /></span>
    <h1 class="mt-4 text-xl font-extrabold">{{ tx('Plan & billing is private') }}</h1>
    <p class="mt-2 text-sm text-muted-foreground">{{ tx('Ask the account owner to let you see billing, or to make the change for you.') }}</p>
  </div>
  <div v-else-if="account" class="mx-auto max-w-4xl">
    <DashCancelDialog :open="cancelOpen" :busy="busy === 'cancel'" :ends-on="fmtDate(account.status === 'trialing' ? account.trialEnd ?? account.periodEnd : account.periodEnd)" @close="cancelOpen = false" @confirm="answer => setCancel(true, answer)" />
    <h1 class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ tx('Plan & billing') }}</h1>
    <p v-if="stripeOn" class="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground"><AppIcon name="lock" class="h-3.5 w-3.5" />{{ tx('Payments are processed securely by Stripe. We never see or store your card number.') }}</p>
    <p v-else class="mt-1 text-sm text-muted-foreground">{{ tx('Payments are in test mode for now. No real money is charged.') }}</p>

    <div v-if="lockedLine" role="status" class="mt-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <AppIcon name="lock" class="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p v-if="checkoutCanceled" class="font-bold">{{ tx('The payment was not completed, so nothing has started yet. You were not charged.') }}</p>
        <PageText tag="p" :class="checkoutCanceled ? 'mt-1' : ''" bold="" :text="lockedLine" />
      </div>
    </div>
    <p v-if="notice" class="mt-4 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">{{ notice }}</p>
    <p v-if="error" class="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ error }}</p>

    <!-- The switch offer (shared/utils/planSwitch.ts) has no box here, and no link anywhere in the dashboard: the owner
         decided on 30 December 2026 that the only way to the switch page is the button in the emails (the notice,
         its follow-ups, and the line in the trial emails). -->

    <DashCard class="mt-6">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="flex items-center gap-2">
            <span class="text-xl font-extrabold">{{ hasPlan ? heldName : tx('No plan') }}</span>
            <span class="rounded-full px-2.5 py-0.5 text-xs font-bold" :class="statusTone">{{ tx(statusLabel) }}</span>
          </p>
          <p v-if="hasPlan" class="mt-1 text-sm text-muted-foreground">{{ account.billingCycle === 'yearly' ? tx('{price} every year', { price: money(fullPrice) }) : tx('{price} every month', { price: money(fullPrice) }) }}<template v-if="SEO_FEATURES_LIVE"> · {{ account.siteLimit > 1 ? tx('{count} websites', { count: account.siteLimit }) : tx('{count} website', { count: account.siteLimit }) }}</template> · {{ account.seatLimit > 1 ? tx('{count} seats', { count: account.seatLimit }) : tx('{count} seat', { count: account.seatLimit }) }}</p>
          <p v-if="hasPlan && account.discount" class="mt-1.5 flex items-start gap-1.5 text-sm font-semibold text-emerald-700">
            <AppIcon name="tag" class="mt-0.5 h-4 w-4 shrink-0" />
            <span v-if="account.discount.duration === 'repeating' && account.discount.endsAt">{{ tx('Promo code {code}: {offer} (payments before {date})', { code: account.discount.code, offer: discountLabel(account.discount, tx), date: fmtDate(account.discount.endsAt) }) }}</span>
            <span v-else>{{ tx('Promo code {code}: {offer}', { code: account.discount.code, offer: discountLabel(account.discount, tx) }) }}</span>
          </p>
          <p class="mt-3 text-sm">{{ nextLine }}</p>
          <p v-if="pendingPlan" class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-amber-800">
            <span>{{ tx('Your plan changes to {plan} on {date}. Until then you keep {current}.', { plan: PLANS[pendingPlan].name, date: fmtDate(account.periodEnd), current: account.planName }) }}</span>
            <button v-if="can('billing.plan')" type="button" :disabled="!!busy" class="font-bold text-primary hover:underline disabled:opacity-60" @click="keepPlan">{{ tx('Keep {plan}', { plan: account.planName }) }}</button>
          </p>
          <!-- The same for an account sold in modules: what it holds from the renewal day on. -->
          <p v-if="inModules && pendingPick" class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-amber-800">
            <span>{{ tx('Your plans change to {plan} on {date}. Until then you keep {current}.', { plan: pickName(pendingPick), date: fmtDate(account.periodEnd), current: heldName }) }}</span>
            <button v-if="can('billing.plan')" type="button" :disabled="!!busy" class="font-bold text-primary hover:underline disabled:opacity-60" @click="keepModules">{{ tx('Keep what I have') }}</button>
          </p>
        </div>
        <div v-if="hasPlan" class="flex flex-wrap gap-2">
          <button v-if="can('billing.plan') && account.status === 'trialing' && account.access === 'full' && !account.cancelAtPeriodEnd" type="button" :disabled="!!busy || sub.busy.value" class="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="subscribeNow">
            <span v-if="sub.busy.value" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Subscribe now') }}
          </button>
          <button v-if="can('billing.cancel') && account.access === 'full' && !account.cancelAtPeriodEnd" type="button" :disabled="!!busy" class="inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-bold hover:bg-muted disabled:opacity-60" @click="cancelOpen = true">{{ tx('Cancel plan') }}</button>
          <button v-if="can('billing.cancel') && account.cancelAtPeriodEnd" type="button" :disabled="!!busy" class="inline-flex h-10 items-center rounded-full bg-primary px-4 text-sm font-bold text-white disabled:opacity-60" @click="setCancel(false)">{{ tx('Keep my plan') }}</button>
        </div>
      </div>

      <div v-if="hasPlan" class="mt-5 border-t border-border pt-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="flex items-center gap-2 text-sm">
            <AppIcon name="card" class="h-4 w-4 text-muted-foreground" />
            <template v-if="account.card">{{ account.card.last4 ? tx('{brand} ending {last4}', { brand: account.card.brand, last4: account.card.last4 }) : account.card.brand }}</template>
            <template v-else>{{ tx('No card on file') }}</template>
          </p>
          <button v-if="can('billing.payment') && stripeOn" type="button" :disabled="!!busy" class="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline disabled:opacity-60" @click="openCardPage">
            <span v-if="busy === 'card'" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />{{ tx('Update card') }}
          </button>
          <button v-else-if="can('billing.payment')" type="button" class="text-sm font-bold text-primary hover:underline" @click="cardOpen = !cardOpen">{{ cardOpen ? tx('Close') : tx('Update card') }}</button>
        </div>
        <form v-if="cardOpen && !stripeOn" class="mt-4 max-w-md" novalidate @submit.prevent="updateCard">
          <CardFields v-model="card" />
          <button type="submit" :disabled="!!busy" class="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-zinc-900 text-sm font-bold text-white disabled:opacity-70">
            <span v-if="busy === 'card'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            {{ account.access === 'grace' ? tx('Save card and pay now') : tx('Save card') }}
          </button>
        </form>
      </div>

      <!-- Change plan (a running plan only). A smaller plan waits for the renewal; see switchQuestion for when each change is charged. -->
      <div v-if="SEO_FEATURES_LIVE && account.access === 'full' && can('billing.plan') && !inModules" class="mt-5 border-t border-border pt-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm font-extrabold">{{ tx('Change plan') }}</p>
          <div class="inline-flex rounded-full bg-muted p-1 text-xs font-bold">
            <button v-for="c in (['monthly', 'yearly'] as const)" :key="c" type="button" class="rounded-full px-3.5 py-1.5 capitalize transition" :class="cycle === c ? 'bg-white text-primary shadow-sm' : 'text-muted-foreground'" @click="cycle = c">{{ cycleWord(c) }}</button>
          </div>
        </div>
        <div class="mt-3 grid gap-3 sm:grid-cols-3">
          <div v-for="(p, pid) in PLANS" :key="pid" class="flex flex-col rounded-2xl border-2 p-4" :class="isCurrent(pid) ? 'border-primary bg-secondary/50' : 'border-border'">
            <p class="font-extrabold">{{ p.name }}</p>
            <p class="mt-1 text-2xl font-extrabold">{{ money(cycle === 'yearly' ? p.yearly : p.monthly) }}<span class="text-xs font-semibold text-muted-foreground">{{ tx('/month') }}</span></p>
            <p class="text-xs text-muted-foreground">{{ p.siteLimit > 1 ? tx('{count} websites', { count: p.siteLimit }) : tx('{count} website', { count: p.siteLimit }) }} · {{ p.seatLimit > 1 ? tx('{count} seats', { count: p.seatLimit }) : tx('{count} seat', { count: p.seatLimit }) }}<template v-if="cycle === 'yearly'"> · {{ tx('billed yearly') }}</template></p>
            <ul class="mt-2 flex-1 space-y-0.5 text-xs font-semibold">
              <li>{{ SCAN_QUOTAS[pid].full > 1 ? tx('{count} full scans / 30 days', { count: SCAN_QUOTAS[pid].full }) : tx('{count} full scan / 30 days', { count: SCAN_QUOTAS[pid].full }) }}</li>
              <li>{{ tx('{count} quick refreshes / 30 days', { count: SCAN_QUOTAS[pid].lite }) }}</li>
              <li>{{ tx('{count} AI articles / month', { count: p.articlesPerMonth }) }}</li>
            </ul>
            <!-- The plan the account is on: nothing to press, unless a smaller plan waits for the renewal, which this drops. -->
            <button v-if="isCurrent(pid)" type="button" :disabled="!pendingPlan || !!busy" class="mt-3 inline-flex h-9 items-center justify-center gap-2 rounded-full bg-white text-xs font-bold text-primary disabled:opacity-60" @click="keepPlan">
              <span v-if="busy === 'plan-' + pid" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />{{ pendingPlan ? tx('Keep {plan}', { plan: p.name }) : tx('Current plan') }}
            </button>
            <!-- The smaller plan that is waiting: it says the day it starts. -->
            <button v-else-if="isPending(pid)" type="button" disabled class="mt-3 inline-flex h-9 items-center justify-center rounded-full bg-amber-100 px-3 text-xs font-bold text-amber-900">{{ tx('Starts on {date}', { date: fmtDate(account.periodEnd) }) }}</button>
            <button v-else type="button" :disabled="!!busy" class="mt-3 inline-flex h-9 items-center justify-center gap-2 rounded-full bg-primary text-xs font-bold text-white disabled:opacity-60" @click="switchPlan(pid)">
              <span v-if="busy === 'plan-' + pid" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Switch to {plan}', { plan: p.name }) }}
            </button>
          </div>
        </div>
        <p v-if="onTrial" class="mt-2 text-xs text-muted-foreground">{{ tx('You can only move to a plan that fits your current websites and team. Changing plan during your free trial costs nothing today: the new plan is charged when your trial ends.') }}</p>
        <p v-else class="mt-2 text-xs text-muted-foreground">{{ tx('You can only move to a plan that fits your current websites and team. The new price applies from your next renewal.') }} {{ tx('A smaller plan starts on your renewal day. Until then you keep the plan you paid for.') }}<template v-if="stripeOn">{{ ' ' + tx('Moving to a bigger plan, or between monthly and yearly, is charged now, minus the unused days of your current period.') }}</template></p>
      </div>
      <!-- An account sold in modules: add a module or move one up a size (starts at once), remove one (at the renewal),
           or move between monthly and yearly. A smaller size is set by our team, so the picker does not offer it. -->
      <div v-else-if="SEO_FEATURES_LIVE && inModules && account.access === 'full' && can('billing.plan')" id="change-plans" class="mt-5 scroll-mt-24 border-t border-border pt-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="flex items-center gap-2 text-sm font-extrabold">{{ tx('Change my plans') }}</p>
          <div class="inline-flex rounded-full bg-muted p-1 text-xs font-bold">
            <button v-for="c in (['monthly', 'yearly'] as const)" :key="c" type="button" class="rounded-full px-3.5 py-1.5 capitalize transition" :class="cycle === c ? 'bg-white text-primary shadow-sm' : 'text-muted-foreground'" @click="cycle = c">{{ cycleWord(c) }}</button>
          </div>
        </div>
        <!-- During a free trial nothing was paid yet, so any size can be picked. -->
        <ModulePicker v-model="wanted" :cycle="cycle" :held="onTrial ? null : heldPick" :disabled="!!busy" class="mt-3 max-w-xl" />
        <button type="button" :disabled="!!busy || wantedSame || !wantedReady" class="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="saveModules">
          <span v-if="busy === 'modules'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Save changes') }}
        </button>
        <p v-if="onTrial" class="mt-2 text-xs text-muted-foreground">{{ tx('Changing your plans during your free trial costs nothing today: they are charged when your trial ends.') }}</p>
        <!-- Monthly or yearly picked anew: the line under the button says what that does, as the question will. -->
        <p v-else-if="cycleChanges" class="mt-2 text-xs text-muted-foreground">{{ tx('A new billing period starts today: the new price is charged to your card now, minus the unused days of your current period.') }} {{ tx('What you remove ends today.') }}</p>
        <p v-else class="mt-2 text-xs text-muted-foreground">{{ tx('What you add, or move up a size, starts at once and is charged for the days left in your current period. What you remove stays until your renewal day, and nothing is refunded.') }}</p>
      </div>
      <p v-else-if="SEO_FEATURES_LIVE && hasPlan && account.access === 'full'" class="mt-4 text-xs text-muted-foreground">{{ tx('Ask the account owner if the plan needs to change.') }}</p>
    </DashCard>

    <!-- An account sold in separate plans, with more than one website: the websites each plan works on (see setCover). -->
    <DashCard v-if="SEO_FEATURES_LIVE && showCover" id="plan-websites" class="mt-6" :title="tx('Websites of each plan')" :subtitle="tx('Each plan works on as many websites as its own size. Tick the websites each plan works on.')">
      <p v-if="coverNote" :role="coverNote.ok ? 'status' : 'alert'" class="mb-4 rounded-xl px-3.5 py-2.5 text-sm" :class="coverNote.ok ? 'bg-emerald-50 font-medium text-emerald-800' : 'bg-rose-50 font-semibold text-rose-700'">{{ coverNote.text }}</p>
      <div class="grid gap-4 sm:grid-cols-2">
        <div v-for="p in coverPlans" :key="p" class="rounded-2xl bg-muted/50 p-4" :data-cover-plan="p">
          <p class="font-extrabold">{{ MODULES[p].name }}</p>
          <p class="mt-0.5 text-xs" :class="coverFull(p) ? 'font-semibold text-amber-800' : 'text-muted-foreground'">
            <template v-if="coverUnlimited">{{ tx('{count} websites', { count: coverRoom(p).used }) }}</template>
            <template v-else>{{ coverRoom(p).limit === 1 ? tx('{used} of {limit} website', coverRoom(p)) : tx('{used} of {limit} websites', coverRoom(p)) }}</template>
          </p>
          <ul class="mt-3 space-y-1.5">
            <li v-for="s in auth.sites.value" :key="s.id">
              <label class="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2 text-sm font-semibold" :class="coverFixed(s, p) ? 'text-muted-foreground' : ''">
                <input :key="coverDrawn" type="checkbox" class="h-4 w-4 shrink-0 rounded border-border accent-primary" :checked="!!s.cover?.[p]" :disabled="!!busy || coverFixed(s, p)" @change="setCover(s, p, ($event.target as HTMLInputElement).checked)">
                <span class="min-w-0 flex-1 truncate">{{ s.domain }}</span>
                <span v-if="busy === `cover-${p}-${s.id}`" class="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
              </label>
            </li>
          </ul>
          <!-- Why a box cannot be changed: a heads-up, nothing failed. -->
          <p v-if="coverClosed(p)" class="mt-3 text-xs font-semibold text-amber-800">{{ tx('You already took a website off {plan} this month. You can take another one off from {date}.', { plan: MODULES[p].name, date: coverNextDay() }) }}</p>
          <p v-if="coverFull(p) && auth.sites.value.some(s => !s.cover?.[p])" class="mt-3 text-xs text-muted-foreground">{{ tx('{plan} has no room for another website. To put another one on it, untick a website first or move up a size.', { plan: MODULES[p].name }) }}</p>
          <p v-if="p === 'content' && account.modules.social" class="mt-3 text-xs text-muted-foreground">{{ tx('{social} works on the same websites as {content}.', { social: MODULES.social.name, content: MODULES.content.name }) }}</p>
        </div>
      </div>
      <p class="mt-4 text-xs text-muted-foreground">
        {{ tx('You can put a website on a plan any time the plan has room.') }}
        <template v-if="account.coverOpensOn">{{ tx('You can take a website off each plan once a month.') }}</template>
        {{ tx('A website a plan does not work on keeps everything it already has: nothing new is scanned, written or posted for it.') }}
      </p>
    </DashCard>

    <DashCard v-if="SEO_FEATURES_LIVE && hasPlan && usage?.allowed" class="mt-6" :title="tx('Scans')" :subtitle="usage.prescan ? tx('Your free trial includes 1 full scan and 1 quick refresh.') : tx('How many analyses you can run in a rolling 30 days.')">
      <ul class="grid gap-3 sm:grid-cols-2">
        <!-- How many questions a full scan asks follows the plan (see AI_SCAN_LIMITS), so the number is the plan's own. -->
        <li v-if="usage.main" class="rounded-2xl bg-muted/50 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ usage.prescan ? tx('Full scan (about 50% readable until you subscribe)') : tx('Full scan (complete report with all {count} AI questions)', { count: AI_SCAN_LIMITS[account.modules.scan ?? account.plan].questions }) }}</p>
          <p class="mt-1 text-xl font-extrabold">{{ usage.main.limit - usage.main.used }} <span class="text-sm font-semibold text-muted-foreground">{{ tx('left of {limit}', { limit: usage.main.limit }) }}</span></p>
        </li>
        <li v-if="usage.lite" class="rounded-2xl bg-muted/50 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ usage.prescan ? tx('Quick refresh (about 50% readable until you subscribe)') : tx('Quick refresh (no AI questions)') }}</p>
          <p class="mt-1 text-xl font-extrabold">{{ Math.max(0, usage.lite.limit - usage.lite.used) }} <span class="text-sm font-semibold text-muted-foreground">{{ tx('left of {limit}', { limit: usage.lite.limit }) }}</span></p>
        </li>
      </ul>
      <p v-if="resetText" class="mt-3 text-xs text-muted-foreground">{{ tx('The next slot frees up on {date}.', { date: resetText }) }}</p>
    </DashCard>

    <DashCard v-if="SEO_FEATURES_LIVE && hasPlan && articleUsage?.paid" class="mt-6" :title="tx('AI articles')" :subtitle="tx('Your AI content balance for the coming 30 days.')">
      <ul class="grid gap-3 sm:grid-cols-3">
        <li class="rounded-2xl bg-muted/50 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ tx('Plan articles left this month') }}</p>
          <p v-if="unlimitedArticles" class="mt-1 text-xl font-extrabold">{{ tx('Unlimited') }}</p>
          <p v-else class="mt-1 text-xl font-extrabold">{{ articlesLeft }} <span class="text-sm font-semibold text-muted-foreground">{{ tx('left of {limit}', { limit: articleUsage.quota }) }}</span></p>
        </li>
        <li class="rounded-2xl bg-muted/50 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ tx('Extra article credits') }}</p>
          <p class="mt-1 text-xl font-extrabold">{{ articleUsage.creditsLeft }} <span class="text-sm font-semibold text-muted-foreground">{{ tx('carry over') }}</span></p>
        </li>
        <li class="rounded-2xl bg-muted/50 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ tx('Scheduled in the next 30 days') }}</p>
          <p class="mt-1 text-xl font-extrabold">{{ articleUsage.scheduled }} <span class="text-sm font-semibold text-muted-foreground">{{ tx('on your calendars') }}</span></p>
        </li>
      </ul>
      <p class="mt-3 text-sm">
        <template v-if="unlimitedArticles">{{ tx('No article limit on this account.') }}</template>
        <PageText v-else bold="" :text="moreArticlesLine" />
      </p>
      <p v-if="!unlimitedArticles" class="mt-1 text-xs text-muted-foreground">{{ tx('Your plan\'s {quota} articles start again on {date}. Extra credits are used after them and never expire. An article is written once; after that you change the text yourself in the editor.', { quota: articleUsage.quota, date: renewsText }) }}</p>
    </DashCard>

    <DashCard v-if="SEO_FEATURES_LIVE && hasPlan && buttonUses.length" class="mt-6" :title="tx('AI helpers')" :subtitle="allowances.usage.value?.trial ? tx('How often you can use each AI button during your free trial.') : tx('How often you can use each AI button this month. One count for your whole account: every website, page and team member shares it.')">
      <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="a in buttonUses" :key="a.action" class="rounded-2xl bg-muted/50 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ tx(a.label) }}</p>
          <p class="mt-1 text-xl font-extrabold">{{ a.left }} <span class="text-sm font-semibold text-muted-foreground">{{ tx('left of {limit}', { limit: a.limit }) }}</span></p>
          <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full transition-all" :class="a.left ? 'bg-primary' : 'bg-amber-500'" :style="{ width: `${Math.min(100, a.used / a.limit * 100)}%` }" /></div>
        </li>
      </ul>
      <p class="mt-3 text-xs text-muted-foreground">
        <template v-if="usesResetText">{{ tx('They all start again on {date}.', { date: usesResetText }) }}</template>
        <template v-else>{{ tx('A paid plan gives you more of each, every month.') }}</template>
        {{ tx('A press only counts when the AI gave you an answer. Each article can also have {pictures} pictures, and "Polish my words" works {times} times a day.', { pictures: ARTICLE_IMAGE_LIMIT, times: REVIEW_POLISH.presses }) }}
      </p>
    </DashCard>

    <DashCreditDialog v-if="creditKind" :open="!!creditKind" :kind="creditKind" @close="creditKind = null" @bought="boughtCredits" />
    <!-- Extra credits are not sold with the modules: an account sold in modules only sees this card while it still
         holds credits from before, which stay usable until they are spent. -->
    <DashCard v-if="SEO_FEATURES_LIVE && hasPlan && usage?.allowed && !usage.prescan && (!inModules || CREDIT_KINDS.some(k => usage!.credits[k] > 0))" class="mt-6" :title="tx('Extra credits')" :subtitle="inModules ? tx('The credits you hold stay usable until they are spent. New credits are not sold with your plan: move up a size to get more every month.') : tx('Run out before the month ends? Buy a one-off pack. It does not change your plan, and unused credits carry over.')">
      <ul class="grid gap-3 sm:grid-cols-2">
        <li v-for="k in CREDIT_KINDS" :key="k" class="rounded-2xl bg-muted/50 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ tx('Extra {items}', { items: tx(CREDITS[k].plural) }) }}</p>
          <p class="mt-1 text-xl font-extrabold">{{ usage.credits[k] }} <span class="text-sm font-semibold text-muted-foreground">{{ tx('in your wallet (up to {max})', { max: CREDITS[k].max }) }}</span></p>
          <p v-if="!inModules" class="mt-1 text-xs text-muted-foreground">{{ k === 'scan_full' ? tx('From {price} each. Used only after your plan\'s full scans for the month run out.', { price: usd(creditUnitPrice(creditPacks(k, account.plan).at(-1)!)) }) : tx('From {price} each. Used only after your plan\'s articles for the month run out.', { price: usd(creditUnitPrice(creditPacks(k, account.plan).at(-1)!)) }) }}</p>
          <button v-if="can('billing.credits') && usage.canBuyCredits" type="button" class="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop hover:brightness-110" @click="creditKind = k">
            <AppIcon name="plus" class="h-3.5 w-3.5" />{{ tx('Buy {items}', { items: tx(CREDITS[k].plural) }) }}
          </button>
        </li>
      </ul>
      <p v-if="!can('billing.credits')" class="mt-3 text-xs text-muted-foreground">{{ tx('Ask the account owner to buy extra credits, or to let you do it.') }}</p>
      <p v-if="account.plan === 'agency' && !inModules" class="mt-3 text-sm text-muted-foreground">
        {{ tx('Still not enough credit to use each month?') }}
        <NuxtLinkLocale to="/contact" class="font-bold text-primary hover:underline">{{ tx('Contact us for a higher credit package.') }}</NuxtLinkLocale>
      </p>
    </DashCard>

    <!-- The prices of PostingExpress are not decided yet, so there is no plan to pick (see app/pages/pricing.vue). -->
    <DashCard v-if="!SEO_FEATURES_LIVE && !hasPlan" class="mt-6" :title="tx('Our prices are not set yet')">
      <p class="text-sm text-muted-foreground">{{ tx('You will see the plans here before anyone is asked to pay. Nothing is charged until you choose one.') }}</p>
      <NuxtLinkLocale to="/contact" class="mt-3 inline-flex text-sm font-bold text-primary hover:underline">{{ tx('Contact us') }}</NuxtLinkLocale>
    </DashCard>

    <DashCard v-if="SEO_FEATURES_LIVE && !hasPlan && can('billing.plan') && can('billing.payment')" class="mt-6" :title="tx('Choose a plan')" :subtitle="tx('New here? Your first plan starts with a 7-day free trial.')">
      <div class="inline-flex rounded-full bg-muted p-1 text-xs font-bold">
        <button v-for="c in (['monthly', 'yearly'] as const)" :key="c" type="button" class="rounded-full px-3.5 py-1.5 capitalize transition" :class="cycle === c ? 'bg-white text-primary shadow-sm' : 'text-muted-foreground'" @click="cycle = c">{{ cycleWord(c) }}</button>
      </div>
      <!-- Where the modules are sold: a tick box for each, a size for each, and the total. -->
      <ModulePicker v-if="sellModules" id="change-plans" v-model="wanted" :cycle="cycle" :disabled="!!busy" class="mt-4 max-w-xl scroll-mt-24" />
      <div v-else class="mt-4 grid gap-3 sm:grid-cols-3">
        <button v-for="(p, pid) in PLANS" :key="pid" type="button" class="rounded-2xl border-2 p-4 text-left transition" :class="plan === pid ? 'border-primary bg-secondary/50' : 'border-border hover:border-primary/40'" @click="plan = pid">
          <p class="font-extrabold">{{ p.name }}</p>
          <p class="mt-1 text-2xl font-extrabold">{{ money(cycle === 'yearly' ? p.yearly : p.monthly) }}<span class="text-xs font-semibold text-muted-foreground">{{ tx('/month') }}</span></p>
          <p class="text-xs text-muted-foreground">{{ p.siteLimit > 1 ? tx('{count} websites', { count: p.siteLimit }) : tx('{count} website', { count: p.siteLimit }) }} · {{ tx('{count} articles/month', { count: p.articlesPerMonth }) }}<template v-if="cycle === 'yearly'"> · {{ tx('billed yearly') }}</template></p>
          <ul class="mt-2 space-y-0.5 text-xs font-semibold">
            <li>{{ SCAN_QUOTAS[pid].full > 1 ? tx('{count} full scans / 30 days', { count: SCAN_QUOTAS[pid].full }) : tx('{count} full scan / 30 days', { count: SCAN_QUOTAS[pid].full }) }}</li>
            <li>{{ tx('{count} quick refreshes / 30 days', { count: SCAN_QUOTAS[pid].lite }) }}</li>
          </ul>
        </button>
      </div>
      <div class="mt-5 max-w-md">
        <PromoCodeField v-model="promo" :disabled="!!busy" />
        <PageText v-if="promo" tag="p" class="mt-2 text-sm" bold="" :text="tx('Your first payment for {plan} ({cycle}) is **{price}** instead of {full}.', { plan: startName, cycle: cycleWord(cycle), price: money(startPriceWithPromo), full: money(startPrice) })" />
      </div>
      <form class="mt-4 max-w-md" novalidate @submit.prevent="startPlan">
        <CardFields v-if="!stripeOn" v-model="card" />
        <button type="submit" :disabled="!!busy || (sellModules && !wantedReady)" class="mt-4 flex min-h-11 w-full flex-col items-center justify-center rounded-full bg-primary px-4 py-2 text-center text-white shadow-pop disabled:opacity-70">
          <span class="inline-flex items-center gap-2 text-sm font-bold">
            <span v-if="busy === 'start'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            <AppIcon v-else-if="stripeOn" name="lock" class="h-4 w-4" />
            {{ trialAvailable ? tx('Start 7-day free trial') : stripeOn ? tx('Continue to secure checkout') : tx('Start {plan}', { plan: startName }) }}
          </span>
          <TrialCancelLine v-if="trialAvailable" class="mt-0.5" />
        </button>
        <p v-if="stripeOn" class="mt-2 text-center text-xs text-muted-foreground">{{ tx('You enter your card on Stripe\'s secure page. Renews automatically. Cancel anytime from this page.') }}</p>
        <p v-else class="mt-2 text-center text-xs text-muted-foreground">{{ tx('Renews automatically. Cancel anytime from this page.') }}</p>
      </form>
    </DashCard>

    <DashCard class="mt-6" :title="tx('Billing history')">
      <table v-if="events.length" class="w-full text-sm">
        <thead><tr class="text-left text-xs text-muted-foreground"><th class="py-1.5 font-semibold">{{ tx('Date') }}</th><th class="font-semibold">{{ tx('Event') }}</th><th class="font-semibold">{{ tx('Plan') }}</th><th class="font-semibold">{{ tx('Card') }}</th><th class="text-right font-semibold">{{ tx('Amount') }}</th><th class="text-right font-semibold">{{ tx('Invoice') }}</th></tr></thead>
        <tbody class="divide-y divide-border">
          <tr v-for="e in events" :key="e.id">
            <td class="py-2">{{ fmtDate(e.createdAt) }}</td>
            <td :class="e.type === 'payment_failed' || e.type === 'expired' ? 'font-bold text-rose-600' : ''">{{ tx(eventLabel[e.type]) }}<span v-if="e.detail" class="text-muted-foreground"> · {{ e.detail }}</span></td>
            <td>{{ e.plan ? PLANS[e.plan].name : '–' }}</td>
            <td>{{ e.cardLast4 ? `•••• ${e.cardLast4}` : '–' }}</td>
            <td class="text-right font-semibold">{{ e.amount ? money(e.amount) : '–' }}</td>
            <td class="text-right">
              <!-- A plain link: the server answers with the PDF as a download, using the logged-in session. -->
              <a v-if="e.hasInvoice" :href="invoiceHref(e)" download :aria-label="tx('Download invoice {number}', { number: e.invoiceNumber ?? '' })" class="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-bold text-primary hover:bg-secondary">
                <AppIcon name="download" class="h-3.5 w-3.5" />{{ tx('Download') }}
              </a>
              <span v-else class="text-muted-foreground">–</span>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-else class="text-sm text-muted-foreground">{{ tx('No billing activity yet.') }}</p>
    </DashCard>
  </div>
</template>
