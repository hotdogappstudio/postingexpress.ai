import type Stripe from 'stripe'
import { chargeCentsWith } from '../../../shared/utils/discounts'
import { formatUsd } from '../../../shared/utils/displayCurrency'
import { entitlementsOf, isModuleAccount, largestSize } from '../../../shared/utils/entitlements'
import { billedLine, billedOf, pickChargeAmount, pickColumns, pickMonthlyPrice, pickName, pickOf, pickOfMetadata, samePick, waitingPick, waitingPickHolds, type Billed, type ModulePick } from '../../../shared/utils/modules'
import { chargeAmount, planMonthlyPrice } from '../../../shared/utils/plans'
import { MODULES_IN_DATABASE, MODULE_BILLING_COLUMNS, MODULE_COLUMNS, moduleValues } from '../../utils/standing'
import { getUiLanguage } from '../account.service'
import { grantPaidCredits, reverseCredits } from '../credits.service'
import { appliedDiscount, discountEndsAt, loadDiscountCode, recordRedemption } from '../discounts.service'
import { escapeHtml, jobSiteUrl, sendEmail, sendOnboardingSpecialistEmail, sendPaymentReceiptEmail, sendTrialStartedEmail, type TrialStartedMail } from '../email.service'
import { recordSurveyPick } from '../planSurvey.service'

/**
 * Turns what Stripe tells us into our own tables (`subscriptions`, `billing_events`, the credit wallet) and sends the
 * receipt. Everything here is safe to run twice: the webhook and the thank-you page both call it, and Stripe retries.
 */

const DAY = 86400_000
const GRACE_DAYS = 3

// Money and dates in an email are written the way the reader's language writes them. With no language, as English does.
// US dollars, which is what we charge in, are always "US$39.00": English, Japanese and Filipino write them "$39.00",
// and a bare $ is also Hong Kong's and Taiwan's dollar (shared/utils/displayCurrency.ts).
type MailLanguage = UiLanguageCode | null | undefined
const money = (cents: number, currency = 'usd', language?: MailLanguage) =>
  currency.toLowerCase() === 'usd'
    ? formatUsd(cents / 100, uiLanguageTag(language), { cents: true })
    : new Intl.NumberFormat(uiLanguageTag(language), { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100)
const fmtDay = (d: Date, language?: MailLanguage) => d.toLocaleDateString(uiLanguageTag(language), { day: 'numeric', month: 'short', year: 'numeric' })
const fmtDate = (unix: number, language?: MailLanguage) => fmtDay(new Date(unix * 1000), language)
/**
 * The language the emails about an account's payments are written in: the one saved on its owner's login. These emails
 * are sent when Stripe tells us about a payment, not while the customer is asking for something, so there is no
 * browser to follow. English when the owner has not picked a language (or it cannot be read: the email still goes out).
 */
const ownerLanguage = (accountId: string): Promise<UiLanguageCode | null> => getUiLanguage(undefined, accountId).catch(() => null)
const id = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : v?.id ?? null)

// ---------- Who is this ----------

/** The account a subscription or customer belongs to. Our own id is stored in Stripe's metadata when Checkout starts. */
async function accountForCustomer(customerId: string | null): Promise<string | null> {
  if (!customerId) return null
  const { data } = await useAdminSupabase().from('subscriptions').select('user_id').eq('provider_customer_id', customerId).maybeSingle()
  return data?.user_id ?? null
}

async function accountForSubscription(sub: Stripe.Subscription): Promise<string | null> {
  if (sub.metadata?.user_id) return sub.metadata.user_id
  const { data } = await useAdminSupabase().from('subscriptions').select('user_id').eq('provider_subscription_id', sub.id).maybeSingle()
  return data?.user_id ?? accountForCustomer(id(sub.customer))
}

// ---------- Subscription state ----------

const cardBrandName = (brand: string) => ({
  visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express', unionpay: 'UnionPay', jcb: 'JCB', discover: 'Discover', diners: 'Diners Club'
} as Record<string, string>)[brand] ?? 'Card'

/** A payment method that is not a card, by Stripe's own word for it: "link" is "Link", "kakao_pay" is "Kakao pay". */
const methodName = (type: string) => { const words = type.replace(/_/g, ' '); return words.charAt(0).toUpperCase() + words.slice(1) }

/**
 * What a Stripe subscription bills: one of the plans sold before the modules, or a pick of modules, each with its
 * size (shared/utils/modules.ts). Every line of the subscription is read, and every one must be a price this website
 * sells. Null when they are not, or do not fit together: nothing is guessed, because a guess here once meant that a
 * price nobody knew was written down as the smallest plan.
 */
export function billedBy(sub: Pick<Stripe.Subscription, 'metadata'> & { items: { data: { price?: { lookup_key?: string | null; metadata?: Record<string, string> | null; recurring?: { interval?: string } | null } | null }[] } }): Billed | null {
  const billed = billedOf(sub.items.data.map(item => billedLine(item.price)))
  if (billed) return billed
  // One line whose price says nothing about itself: a plan price from before prices carried their own plan. The plan
  // was written on the subscription when its checkout started, and changePlan has kept it right since.
  const only = sub.items.data.length === 1 ? sub.items.data[0] : null
  if (only && !billedLine(only.price) && isPlanId(sub.metadata?.plan)) {
    return { kind: 'plan', plan: sub.metadata.plan, cycle: only.price?.recurring?.interval === 'year' ? 'yearly' : 'monthly' }
  }
  return null
}

/**
 * A subscription whose prices this website does not sell. The plan and the modules on the account are left exactly as
 * they were. Only whether the subscription is still running is copied, and only for the subscription the account
 * already had, so an ended or unpaid one still loses its access. The site owner is told, because somebody has to
 * look at it in Stripe.
 */
async function refuseUnknownPrices(sub: Stripe.Subscription, accountId: string, known: boolean): Promise<void> {
  const prices = sub.items.data.map(i => i.price?.lookup_key || i.price?.id || '?').join(', ')
  console.error(`[stripe] subscription ${sub.id} of account ${accountId} bills prices this website does not sell (${prices}). The plan on the account was not changed.`)
  if (known) {
    const status: PlanStatus = sub.status === 'trialing' ? 'trialing' : sub.status === 'active' ? 'active' : sub.status === 'past_due' ? 'past_due' : 'canceled'
    const periodEnd = sub.items.data[0]?.current_period_end
    const { error } = await useAdminSupabase().from('subscriptions').update({
      status, ...(periodEnd ? { current_period_end: new Date(periodEnd * 1000).toISOString() } : {}),
      cancel_at_period_end: sub.cancel_at_period_end || (!!sub.cancel_at && status !== 'canceled'), updated_at: new Date().toISOString()
    }).eq('user_id', accountId).eq('provider_subscription_id', sub.id)
    if (error) dbError(error, 'sync subscription')
  }
  const { billingNotifyEmail } = useRuntimeConfig()
  if (!billingNotifyEmail) return
  const text = `Stripe subscription ${sub.id} (account ${accountId}) bills prices this website does not sell: ${prices}. The plan on the account was left as it was. Please look at it: https://dashboard.stripe.com/subscriptions/${sub.id}`
  await sendEmail(undefined, { to: billingNotifyEmail, subject: 'A subscription with prices the website does not know', text, html: `<p>${escapeHtml(text)}</p>` })
    .catch(err => console.error('[stripe] unknown price email', (err as Error).message))
}

/**
 * The card the customer pays with. Stripe Checkout saves it on the customer, not always on the subscription, so look at the
 * subscription first, then the customer's default payment method, then the customer's newest card.
 */
async function cardOf(sub: Stripe.Subscription): Promise<{ card_brand: string; card_last4: string | null } | null> {
  const stripe = useStripe()
  try {
    const load = async (ref: string | Stripe.PaymentMethod | null | undefined) =>
      !ref ? null : typeof ref === 'string' ? await stripe.paymentMethods.retrieve(ref) : ref
    let pm = await load(sub.default_payment_method)
    const customerId = id(sub.customer)
    if (!pm && customerId) {
      const customer = await stripe.customers.retrieve(customerId)
      if (!customer.deleted) pm = await load(customer.invoice_settings?.default_payment_method)
      if (!pm) pm = (await stripe.paymentMethods.list({ customer: customerId, type: 'card', limit: 1 })).data[0] ?? null
    }
    if (!pm) return null
    // Not every customer pays by card: Stripe's page also offers Link (Stripe's saved-payment wallet). Without a
    // name for it the dashboard said "No card on file" to someone who is paying, and would not sell them credits.
    if (!pm.card) return { card_brand: methodName(pm.type), card_last4: null }
    const wallet = pm.card.wallet?.type
    if (wallet === 'apple_pay' || wallet === 'google_pay') return { card_brand: wallet === 'apple_pay' ? 'Apple Pay' : 'Google Pay', card_last4: pm.card.last4 }
    return { card_brand: cardBrandName(pm.card.brand), card_last4: pm.card.last4 }
  } catch (err) {
    console.error('[stripe] card lookup', (err as Error).message)
    return null
  }
}

/**
 * `billing_cycle` is the cycle the plan was on. `from_plan` and `from_cycle` say what a changed plan was before, and
 * `credit_kind` and `credit_qty` what a pack was. The admin's subscription analysis is counted from these.
 */
async function logEvent(row: {
  user_id: string; type: BillingEvent['type']; plan: PlanId | null; amount_cents?: number; card_last4?: string | null
  detail?: string | null; stripe_invoice_id?: string | null; invoice_number?: string | null
  billing_cycle?: BillingCycle | null; from_plan?: PlanId | null; from_cycle?: BillingCycle | null
  credit_kind?: CreditKind | null; credit_qty?: number | null
}): Promise<{ id: number; receipt_sent_at: string | null } | null> {
  const db = useAdminSupabase()
  const { data, error } = await db.from('billing_events').insert({ amount_cents: 0, ...row }).select('id, receipt_sent_at').single()
  if (!error) return data
  if (error.code !== '23505') dbError(error, 'log billing event')
  // Already logged by an earlier attempt (the webhook and the thank-you page can both get here).
  if (!row.stripe_invoice_id) return null
  const { data: existing } = await db.from('billing_events').select('id, receipt_sent_at').eq('stripe_invoice_id', row.stripe_invoice_id).single()
  return existing
}

export interface SyncedSubscription {
  accountId: string; subscriptionId: string; status: PlanStatus; plan: PlanId; cycle: BillingCycle; trialEnd: string | null; periodEnd: string
  /** The modules the account holds, for an account that is sold in modules. Null on one of the old plans (`plan` says it all). */
  pick: ModulePick | null
  /** The card on file, when Stripe could tell us. */
  cardBrand: string | null; cardLast4: string | null
  /** The discount code the plan still has on it in Stripe. */
  discount: AccountDiscount | null
}

/**
 * The discount code a Stripe subscription still has. Stripe says whether a discount is on it (it takes it off itself
 * when the coupon has run out); which code that is travels in the subscription's metadata since Checkout, and what
 * the code gives is in our own table. The discount started with the subscription, so its end is counted from there.
 */
async function discountOf(sub: Stripe.Subscription): Promise<AccountDiscount | null> {
  if (!sub.discounts?.length || sub.status === 'canceled' || sub.status === 'incomplete_expired') return null
  const code = await loadDiscountCode(sub.metadata?.discount_code_id)
  return code ? { ...appliedDiscount(code), endsAt: discountEndsAt(code, sub.start_date * 1000) } : null
}

/**
 * Copies a Stripe subscription onto our `subscriptions` row. It always re-reads the subscription from Stripe instead of
 * trusting the event, so events that arrive late or out of order cannot put old state back.
 */
export async function syncSubscription(subscriptionId: string): Promise<SyncedSubscription | null> {
  const stripe = useStripe()
  const sub = await stripe.subscriptions.retrieve(subscriptionId, { expand: ['default_payment_method'] })
  if (sub.status === 'incomplete') return null // The first payment has not gone through. Nothing is active yet.
  const accountId = await accountForSubscription(sub)
  if (!accountId) { console.error('[stripe] subscription without an account', sub.id); return null }

  const db = useAdminSupabase()
  const { data: prev } = await db.from('subscriptions')
    .select(`plan, status, billing_cycle, provider_subscription_id, grace_until, pending_plan, pending_from${MODULE_BILLING_COLUMNS}`).eq('user_id', accountId).single()
  const billed = billedBy(sub)
  // Module prices while the database has no place for modules yet are refused like prices nobody knows: written
  // down as a plan, each module would open everything at its size.
  if (!billed || (billed.kind === 'modules' && !MODULES_IN_DATABASE)) {
    await refuseUnknownPrices(sub, accountId, prev?.provider_subscription_id === sub.id)
    return null
  }
  const cycle = billed.cycle
  const status: PlanStatus = sub.status === 'trialing' ? 'trialing' : sub.status === 'active' ? 'active' : sub.status === 'past_due' ? 'past_due' : 'canceled'
  const periodEnd = new Date((sub.items.data[0]?.current_period_end ?? Math.floor(Date.now() / 1000)) * 1000).toISOString()
  // What the account held until now, when it is sold in modules.
  const prevPick = isModuleAccount(prev) ? pickOf(entitlementsOf(prev)) : null
  let plan: PlanId
  let pick: ModulePick | null = null
  let waits: boolean
  if (billed.kind === 'plan') {
    // A smaller plan that waits for the renewal: Stripe bills it already, the account keeps the plan it paid for until
    // the period ends (see changePlan in ./stripe.ts). From the renewal on, what Stripe bills is the account's plan.
    waits = waitingPlanHolds(prev, { ...billed, status, periodEnd })
    // A plan that ends while the smaller one was still waiting never had it: it ends as the plan that was paid for.
    const endedWaiting = status === 'canceled' && waitingPlan(prev) === billed.plan && prev?.billing_cycle === cycle
    plan = (waits || endedWaiting) && isPlanId(prev?.plan) ? prev.plan : billed.plan
  } else {
    // The same for modules: a module that was removed, or set a size smaller by staff, is billed by Stripe already and
    // starts on the account at the renewal (see changeModules in ./stripe.ts).
    waits = !!prevPick && waitingPickHolds(prev, { ...billed, status, periodEnd })
    const waiting = waitingPick(prev)
    const endedWaiting = status === 'canceled' && !!waiting && samePick(waiting, billed.pick) && prev?.billing_cycle === cycle
    pick = (waits || endedWaiting) && prevPick ? prevPick : billed.pick
    plan = largestSize([pick.scan, pick.content])
  }
  const trialEnd = sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null
  const card = await cardOf(sub)
  const discount = await discountOf(sub)
  const graceUntil = status !== 'past_due' ? null
    : prev?.status === 'past_due' && prev.grace_until ? prev.grace_until : new Date(Date.now() + GRACE_DAYS * DAY).toISOString()

  const { error } = await db.from('subscriptions').update({
    plan, status, billing_cycle: cycle, current_period_end: periodEnd, trial_end: status === 'trialing' ? trialEnd : null,
    pending_plan: waits && !pick ? prev?.pending_plan : null, pending_from: waits ? prev?.pending_from : null,
    // What the account holds, module by module, and what all of it costs per month. One of the old plans holds every
    // module at its own size, which is what an account without these columns means already (entitlements.ts).
    ...moduleValues(pick
      ? { ...pickColumns(pick), pending_modules: waits ? prev?.pending_modules ?? null : null, monthly_price_cents: pickMonthlyPrice(pick, cycle) * 100 }
      : { billing_model: 'plan', scan_size: null, content_size: null, social_held: false, pending_modules: null, monthly_price_cents: planMonthlyPrice(plan, cycle) * 100 }),
    cancel_at_period_end: sub.cancel_at_period_end || (!!sub.cancel_at && status !== 'canceled'),
    grace_until: graceUntil, provider: 'stripe', provider_customer_id: id(sub.customer), provider_subscription_id: sub.id,
    discount_code_id: discount ? sub.metadata.discount_code_id : null, discount_ends_at: discount?.endsAt ?? null,
    sim_card_ok: true, ...(card ?? {}), updated_at: new Date().toISOString()
  }).eq('user_id', accountId)
  if (error) dbError(error, 'sync subscription')

  const last4 = card?.card_last4 ?? null
  const sameSub = prev?.provider_subscription_id === sub.id
  // The billing history names the modules in its note: `plan` alone only says the largest size.
  const held = pick ? pickName(pick) : null
  // A change of modules (a module added or removed, a size changed), and the move from an old plan to modules.
  const otherPick = !!pick && (!prevPick || !samePick(prevPick, pick))
  if (status === 'trialing') {
    await logEvent({ user_id: accountId, type: 'trial_started', plan, billing_cycle: cycle, card_last4: last4, detail: held, stripe_invoice_id: `trial:${sub.id}` })
    // A trial whose modules were changed, or that was switched from an old plan to the modules: the first entry stays,
    // this one says what the trial holds now (a switch is written as it is after the trial, and for a test account).
    if (sameSub && otherPick) {
      await logEvent({
        user_id: accountId, type: 'plan_changed', plan, billing_cycle: cycle, card_last4: last4, detail: prevPick ? held : `Switched to ${held}`,
        from_plan: isPlanId(prev?.plan) ? prev.plan : null,
        from_cycle: prevPick ? cycle : prev?.billing_cycle === 'monthly' || prev?.billing_cycle === 'yearly' ? prev.billing_cycle : null
      })
    }
  } else if (status === 'canceled' && prev?.status !== 'canceled') {
    await logEvent({ user_id: accountId, type: 'canceled', plan, billing_cycle: cycle, detail: held, stripe_invoice_id: `canceled:${sub.id}` })
  } else if (sameSub && (prev?.plan !== plan || prev?.billing_cycle !== cycle || otherPick) && status !== 'canceled') {
    await logEvent({
      user_id: accountId, type: 'plan_changed', plan, billing_cycle: cycle, card_last4: last4,
      detail: pick && !prevPick ? `Switched to ${held}` : held,
      from_plan: prev && isPlanId(prev.plan) ? prev.plan : null,
      from_cycle: prev && (prev.billing_cycle === 'monthly' || prev.billing_cycle === 'yearly') ? prev.billing_cycle : null
    })
  }
  // The plan survey the customer finished before starting ("Help me choose my plan"): what they really took is written next
  // to it, once, for the comparison in the admin area. Most accounts have no survey, and nothing happens. It never
  // throws (server/services/planSurvey.service.ts).
  if (pick && (status === 'trialing' || status === 'active')) await recordSurveyPick(accountId, pick, cycle)
  // A plan with an onboarding specialist: his introduction goes out once, the moment the plan starts (a trial
  // counts). It never stops what Stripe told us from being written down.
  if (ONBOARDING_PLANS.includes(plan) && (status === 'trialing' || status === 'active')) {
    await emailOnboardingIfDue(accountId).catch(err => console.error('[billing] onboarding email failed:', (err as Error).message))
  }
  return { accountId, subscriptionId: sub.id, status, plan, pick, cycle, trialEnd, periodEnd, cardBrand: card?.card_brand ?? null, cardLast4: last4, discount }
}

// ---------- Receipts ----------

async function invoiceCardLast4(invoice: Stripe.Invoice): Promise<string | null> {
  try {
    const stripe = useStripe()
    const { data } = await stripe.invoicePayments.list({ invoice: invoice.id!, limit: 1 })
    const pi = id(data[0]?.payment.payment_intent)
    if (!pi) return null
    const intent = await stripe.paymentIntents.retrieve(pi, { expand: ['payment_method'] })
    const pm = intent.payment_method
    return pm && typeof pm !== 'string' ? pm.card?.last4 ?? null : null
  } catch (err) {
    console.error('[stripe] invoice card lookup', (err as Error).message)
    return null
  }
}

/** Downloads the invoice PDF from Stripe. Null when the invoice has none; throws when the download fails, so it is retried. */
export async function fetchInvoicePdf(invoice: Stripe.Invoice): Promise<Buffer | null> {
  if (!invoice.invoice_pdf) return null
  const res = await fetch(invoice.invoice_pdf, { signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`invoice pdf download failed (${res.status})`)
  return Buffer.from(await res.arrayBuffer())
}

/** What a subscription bills, by name: the plan, or every module with its size. */
export const billedName = (on: Billed) => (on.kind === 'modules' ? pickName(on.pick) : PLANS[on.plan].name)
/** What a copied subscription bills, for the receipt. */
const billedOn = (synced: { plan: PlanId; cycle: BillingCycle; pick?: ModulePick | null } | null): Billed | null =>
  !synced ? null : synced.pick ? { kind: 'modules', pick: synced.pick, cycle: synced.cycle } : { kind: 'plan', plan: synced.plan, cycle: synced.cycle }
/**
 * What an invoice itself says it billed: Stripe copies onto every invoice what the subscription's own notes said on
 * the day it was made. So a receipt sent again later names what was paid for then, not what the account holds today.
 */
function billedOnInvoice(invoice: Stripe.Invoice, plan: string | null): Billed | null {
  const meta = invoice.parent?.subscription_details?.metadata
  const cycle = meta?.cycle === 'yearly' ? 'yearly' : meta?.cycle === 'monthly' ? 'monthly' : null
  if (!cycle) return null
  const pick = pickOfMetadata(meta)
  if (pick) return { kind: 'modules', pick, cycle }
  return isPlanId(plan) ? { kind: 'plan', plan, cycle } : null
}

/**
 * What an invoice was for. `text` is what the receipt email says ("Growth plan (monthly)", "3 full scans (extra
 * credits)"), in the language handed over. `detail` goes in the billing history and is always English.
 */
function describeInvoice(invoice: Stripe.Invoice, on: Billed | null, language?: MailLanguage): { text: string; detail: string | null; credit: { kind: CreditKind; qty: number } | null } {
  const kind = invoice.metadata?.credit_kind
  const qty = Number(invoice.metadata?.qty)
  if (invoice.metadata?.kind === 'credits' && isCreditKind(kind) && qty > 0) {
    const name = creditName(kind, qty)
    return { text: stIn(language, '{credits} (extra credits)', { credits: creditName(kind, qty, sayIn(language)) }), detail: name, credit: { kind, qty } }
  }
  if (!on) return { text: 'PostingExpress.ai', detail: null, credit: null }
  // Modules are named one by one ("SEO & GEO Scan Growth + AI Content Explore"): their names are not translated.
  const named = { plan: billedName(on) }
  // An account that holds the separate plans has no one plan to name: "SEO & GEO Scan Growth + AI Content Explore
  // (monthly)", as its other emails write it, not "… plan (monthly)".
  if (on.kind === 'modules') return { text: on.cycle === 'yearly' ? stIn(language, '{plan} (yearly)', named) : stIn(language, '{plan} (monthly)', named), detail: null, credit: null }
  const text = on.cycle === 'yearly' ? stIn(language, '{plan} plan (yearly)', named) : stIn(language, '{plan} plan (monthly)', named)
  return { text, detail: null, credit: null }
}

/** The plan and cycle an account is on, for the billing history. Null when it cannot be read: a payment is recorded all the same. */
async function planOfAccount(accountId: string): Promise<{ plan: PlanId; cycle: BillingCycle } | null> {
  const { data } = await useAdminSupabase().from('subscriptions').select('plan, billing_cycle').eq('user_id', accountId).maybeSingle()
  if (!data || !isPlanId(data.plan)) return null
  return { plan: data.plan, cycle: data.billing_cycle === 'yearly' ? 'yearly' : 'monthly' }
}

/** Who gets the receipt: see `usesPasswordLogin`. `stripeEmail` is the email the customer typed on Stripe's page. */
export async function receiptRecipient(accountId: string, stripeEmail: string | null | undefined): Promise<{ to: string; name: string | null }> {
  const db = useAdminSupabase()
  const [{ data: auth }, { data: profile }] = await Promise.all([
    db.auth.admin.getUserById(accountId),
    db.from('profiles').select('full_name').eq('id', accountId).maybeSingle()
  ])
  const user = auth.user
  const accountEmail = user?.email ?? ''
  const to = user && usesPasswordLogin(user) ? accountEmail : (stripeEmail || accountEmail)
  if (!to) throw new Error(`no email address to send the receipt to (account ${accountId})`)
  return { to, name: profile?.full_name ?? null }
}

// ---------- Free trial started ----------

export interface TrialFacts {
  plan: PlanId; cycle: BillingCycle; trialEnd: string; cardBrand: string | null; cardLast4: string | null
  /** The modules the trial is of, for an account that is sold in modules: the email names them and their price. */
  pick?: ModulePick | null
  /** The discount code the trial was started with: the first payment the email names is then the reduced one. */
  discount?: AccountDiscount | null
}

/**
 * What an email about a trial says and who reads it: the plan, the day the trial ends, the first payment and the card,
 * written in the language of the account's owner, for the same address as the receipts will go to. The email that a
 * trial has started and the reminder before it ends (server/services/trialReminder.service.ts) are both made from this.
 */
export async function trialMailFor(accountId: string, t: TrialFacts, stripeEmail: string | null | undefined): Promise<{ mail: TrialStartedMail; language: UiLanguageCode | null }> {
  const [{ to, name }, language] = await Promise.all([receiptRecipient(accountId, stripeEmail), ownerLanguage(accountId)])
  const base = jobSiteUrl()
  return {
    language,
    mail: {
      // An account that is sold the separate plans: the email names each plan it holds, and only what they include.
      to, name, planName: t.pick ? pickName(t.pick) : PLANS[t.plan].name, pick: t.pick ?? null, cycle: t.cycle,
      amount: money(chargeCentsWith((t.pick ? pickChargeAmount(t.pick, t.cycle) : chargeAmount(t.plan, t.cycle)) * 100, t.cycle, t.discount, t.trialEnd), 'usd', language),
      trialEnds: fmtDay(new Date(t.trialEnd), language),
      card: t.cardBrand ? (t.cardLast4 ? stIn(language, '{brand} ending {last4}', { brand: t.cardBrand, last4: t.cardLast4 }) : t.cardBrand) : null,
      dashboardUrl: base ? `${base}/app` : null, billingUrl: base ? `${base}/app/billing` : null
    }
  }
}

/**
 * Emails "your 7-day free trial has started": the plan, the day the trial ends, and that the card is then charged
 * automatically. It goes to the same address as the receipts will, in the language of the account's owner. Throws
 * when it cannot be sent.
 */
export async function emailTrialStarted(accountId: string, t: TrialFacts, stripeEmail: string | null | undefined): Promise<void> {
  const { mail, language } = await trialMailFor(accountId, t, stripeEmail)
  await sendTrialStartedEmail(undefined, mail, language)
}

/**
 * The email address the customer typed on Stripe's page, for an account that pays through Stripe. An account that
 * does not log in with a password gets its billing emails there (see `receiptRecipient`). Null when there is none or
 * Stripe cannot be asked: the email then goes to the address of the account itself.
 */
export async function stripeEmailOf(row: { provider: string | null; provider_customer_id: string | null }): Promise<string | null> {
  if (row.provider !== 'stripe' || !row.provider_customer_id || !stripeEnabled()) return null
  try {
    const customer = await useStripe().customers.retrieve(row.provider_customer_id)
    return customer.deleted ? null : customer.email ?? null
  } catch (err) {
    console.error('[stripe] customer email', (err as Error).message)
    return null
  }
}

// ---------- Onboarding specialist ----------

/**
 * Sends the onboarding specialist's introduction to an account that is on a plan that includes one (ONBOARDING_PLANS)
 * and has not had it yet. A free trial counts: the email goes out the moment the trial starts. An account that has
 * set its plan to end is left alone.
 *
 * Once per account, for good: the account's row is marked in the same step that decides to send, so the webhook, the
 * thank-you page and a later change of plan cannot send a second one. If sending fails the mark is taken off again,
 * and the next time the plan is looked at it is tried again. Answers whether an email went out. Throws when it
 * could not be sent: callers catch that, because this email must never stop a plan from starting.
 */
export async function emailOnboardingIfDue(accountId: string): Promise<boolean> {
  const db = useAdminSupabase()
  const { data: claimed, error } = await db.from('subscriptions').update({ onboarding_email_at: new Date().toISOString() })
    .eq('user_id', accountId).in('plan', [...ONBOARDING_PLANS]).in('status', ['trialing', 'active'])
    .eq('cancel_at_period_end', false).is('onboarding_email_at', null).select(`plan, provider, provider_customer_id${MODULE_COLUMNS}`)
  if (error) dbError(error, 'claim onboarding email')
  const row = claimed[0]
  if (!row || !isPlanId(row.plan)) return false

  try {
    const [{ to, name }, language] = await Promise.all([receiptRecipient(accountId, await stripeEmailOf(row)), ownerLanguage(accountId)])
    const base = jobSiteUrl()
    // An account that is sold the separate plans: `plan` only holds its largest size. The email names the plans
    // that come with the specialist, and offers help with what the account holds.
    const pick = isModuleAccount(row) ? pickOf(entitlementsOf(row)) : null
    await sendOnboardingSpecialistEmail(undefined, { to, name, planName: PLANS[row.plan].name, pick, dashboardUrl: base ? `${base}/app` : null }, language)
  } catch (err) {
    await db.from('subscriptions').update({ onboarding_email_at: null }).eq('user_id', accountId)
    throw err
  }
  console.log(`[billing] onboarding email sent (account ${accountId})`)
  return true
}

/**
 * Sends the trial email for a Stripe trial, once. The webhook and the thank-you page can both get here at the same moment:
 * the one that marks the "Trial started" row of the billing history as sent first wins (the same mark receipts use). If
 * sending then fails, the mark is removed again so the next attempt can send it. `source` is only for the log.
 */
async function sendTrialStarted(source: string, synced: SyncedSubscription, stripeEmail: string | null | undefined): Promise<void> {
  if (synced.status !== 'trialing' || !synced.trialEnd) return
  const db = useAdminSupabase()
  const key = `trial:${synced.subscriptionId}`
  const { data: claimed, error } = await db.from('billing_events')
    .update({ receipt_sent_at: new Date().toISOString() }).eq('stripe_invoice_id', key).is('receipt_sent_at', null).select('id')
  if (error) dbError(error, 'claim trial email')
  if (!claimed.length) return

  try {
    await emailTrialStarted(synced.accountId, { ...synced, trialEnd: synced.trialEnd }, stripeEmail)
  } catch (err) {
    await db.from('billing_events').update({ receipt_sent_at: null }).eq('stripe_invoice_id', key)
    throw err
  }
  console.log(`[stripe] trial email sent for ${synced.subscriptionId} (${source})`)
}

/**
 * A paid invoice: record it in the billing history, update the plan, and email the receipt with the PDF attached.
 * Both the webhook and the thank-you page call this, whichever is first, so everything here is safe to run twice.
 * `source` is only for the log.
 */
export async function handleInvoicePaid(source: string, invoiceRef: Stripe.Invoice): Promise<void> {
  const stripe = useStripe()
  const invoice = await stripe.invoices.retrieve(invoiceRef.id!)
  const subId = id(invoice.parent?.subscription_details?.subscription)
  const accountId = invoice.parent?.subscription_details?.metadata?.user_id
    ?? invoice.metadata?.user_id ?? await accountForCustomer(id(invoice.customer))
  if (!accountId) { console.error('[stripe] paid invoice without an account', invoice.id); return }

  const db = useAdminSupabase()
  const synced = subId ? await syncSubscription(subId) : null
  // What a discount code took off this invoice, and which code. The code's id is on the plan since Checkout.
  const off = (invoice.total_discount_amounts ?? []).reduce((sum, d) => sum + d.amount, 0)
  const code = off > 0 ? await loadDiscountCode(invoice.parent?.subscription_details?.metadata?.discount_code_id) : null
  // A plan payment that a code brought down to nothing is still a payment: it goes in the billing history, at $0.
  const freeByCode = invoice.amount_paid <= 0 && !!code && invoice.subtotal > 0
  if (invoice.amount_paid <= 0 && !freeByCode) {
    // The $0 invoice that starts a free trial: nothing to receipt, but the customer is told their trial has started.
    // A failure is passed on, so the webhook answers with an error and Stripe tries again later.
    if (synced && invoice.billing_reason === 'subscription_create') await sendTrialStarted(source, synced, invoice.customer_email)
    return
  }

  const desc = describeInvoice(invoice, billedOn(synced))
  // The first real payment of a plan is "Plan started" (whether it came at once, when a trial ended on its own, or when the
  // customer pressed Subscribe now). Every later one is a plain payment.
  const { count: paidBefore } = await db.from('billing_events').select('id', { count: 'exact', head: true })
    .eq('user_id', accountId).in('type', ['subscribed', 'renewed']).not('stripe_invoice_id', 'is', null)
  const type: BillingEvent['type'] = desc.credit ? 'credit_purchased'
    : invoice.billing_reason === 'subscription_create' || !paidBefore ? 'subscribed' : 'renewed'
  // A pack is paid on its own invoice, which does not name the plan: read the plan the buyer is on.
  const on = synced ?? (desc.credit ? await planOfAccount(accountId) : null)

  const logged = await logEvent({
    user_id: accountId, type, plan: on?.plan ?? null, billing_cycle: on?.cycle ?? null, amount_cents: invoice.amount_paid,
    card_last4: freeByCode ? null : await invoiceCardLast4(invoice),
    // A payment for modules names them, since `plan` only says the largest size.
    detail: desc.detail ?? ([synced?.pick ? pickName(synced.pick) : null, code ? discountDetail(code.code, off) : null].filter(Boolean).join(', ') || null),
    stripe_invoice_id: invoice.id!, invoice_number: invoice.number,
    credit_kind: desc.credit?.kind ?? null, credit_qty: desc.credit?.qty ?? null
  })

  // A "first payment only" code has now done its work: take it off the plan in Stripe, so nothing later is discounted
  // (see stripeCouponFor). The plan's price is not touched. If this fails the coupon still runs out by itself after
  // its month, so the payment is recorded and the receipt sent all the same.
  if (code?.duration === 'once' && subId && synced?.discount) {
    try {
      await stripe.subscriptions.update(subId, { discounts: '' })
      await syncSubscription(subId)
    } catch (err) {
      console.error('[stripe] could not take the used discount off', subId, (err as Error).message)
    }
  }
  if (!logged || logged.receipt_sent_at || freeByCode) return

  // Only one caller may send the receipt: the webhook and the thank-you page can run at the same moment. The one that
  // marks it as sent first wins. If sending then fails, the mark is removed again so the next attempt can send it.
  const { data: claimed, error: claimError } = await db.from('billing_events')
    .update({ receipt_sent_at: new Date().toISOString() }).eq('id', logged.id).is('receipt_sent_at', null).select('id')
  if (claimError) dbError(claimError, 'claim receipt')
  if (!claimed.length) return

  try {
    await sendReceipts(accountId, invoice, billedOn(synced))
  } catch (err) {
    await db.from('billing_events').update({ receipt_sent_at: null }).eq('id', logged.id)
    throw err
  }
  console.log(`[stripe] receipt sent for ${invoice.id} (${source})`)
}

/** What a receipt says was paid, how much and when, written for a reader of the language handed over (English without one). */
const receiptWords = (invoice: Stripe.Invoice, on: Billed | null, language?: MailLanguage) => ({
  description: describeInvoice(invoice, on, language).text,
  amount: money(invoice.amount_paid, invoice.currency, language), date: fmtDate(invoice.created, language)
})

/** What the receipt of an invoice says, with the PDF. Everything but who it goes to. */
async function receiptBody(invoice: Stripe.Invoice, on: Billed | null, language?: MailLanguage) {
  const base = jobSiteUrl()
  return {
    ...receiptWords(invoice, on, language),
    invoiceNumber: invoice.number, invoiceUrl: invoice.hosted_invoice_url ?? null, billingUrl: base ? `${base}/app/billing` : null,
    pdf: await fetchInvoicePdf(invoice)
  }
}

/**
 * Sends the receipt of a past payment again, with its invoice PDF: staff do this from the admin area when a customer
 * lost theirs. `to` sends it to another address than the first receipt went to (a bookkeeper, say). The site owner
 * gets no copy this time. Returns the address it went to. Like the first receipt, it is written in the language of
 * the account's owner.
 */
export async function resendReceipt(accountId: string, plan: string | null, invoice: Stripe.Invoice, to?: string): Promise<string> {
  const [own, language] = await Promise.all([receiptRecipient(accountId, invoice.customer_email).catch(() => null), ownerLanguage(accountId)])
  const sendTo = to ?? own?.to
  if (!sendTo) throw createError({ statusCode: 409, message: 'This account has no email address on file. Enter the address to send the receipt to.' })
  const body = await receiptBody(invoice, billedOnInvoice(invoice, plan), language)
  await sendPaymentReceiptEmail(undefined, { ...body, name: own?.name ?? null, to: sendTo }, language)
  return sendTo
}

/** Emails the customer's receipt with the invoice PDF in the language of the account's owner, and an English copy to the site owner. */
async function sendReceipts(accountId: string, invoice: Stripe.Invoice, on: Billed | null): Promise<void> {
  const [{ to, name }, language] = await Promise.all([receiptRecipient(accountId, invoice.customer_email), ownerLanguage(accountId)])
  const mail = { ...await receiptBody(invoice, on, language), name }
  // A failure here is passed on, so the webhook answers with an error and Stripe tries again later.
  await sendPaymentReceiptEmail(undefined, { ...mail, to }, language)

  // A copy for the site owner, so they hear about every payment. This one must never stop the customer's receipt.
  const { billingNotifyEmail } = useRuntimeConfig()
  if (billingNotifyEmail) {
    await sendPaymentReceiptEmail(undefined, { ...mail, ...receiptWords(invoice, on), to: billingNotifyEmail, payer: `${name ? `${name} ` : ''}<${to}>` })
      .catch(err => console.error('[stripe] owner copy failed', (err as Error).message))
  }
}

/** A failed payment: Stripe marks the subscription past due, which starts our 3 day grace period. */
export async function handleInvoiceFailed(invoiceRef: Stripe.Invoice): Promise<void> {
  const subId = id(invoiceRef.parent?.subscription_details?.subscription)
  if (!subId) return
  const synced = await syncSubscription(subId)
  if (!synced) return
  await logEvent({ user_id: synced.accountId, type: 'payment_failed', plan: synced.plan, billing_cycle: synced.cycle, amount_cents: invoiceRef.amount_due })
}

/** The account and invoice a card payment belongs to, or null when it is not one of ours. */
async function chargeOwner(charge: Stripe.Charge): Promise<{ accountId: string; invoice: Stripe.Invoice } | null> {
  const stripe = useStripe()
  const pi = id(charge.payment_intent)
  if (!pi) return null
  const { data } = await stripe.invoicePayments.list({ payment: { type: 'payment_intent', payment_intent: pi }, limit: 1 })
  const invoiceId = id(data[0]?.invoice)
  if (!invoiceId) return null
  const invoice = await stripe.invoices.retrieve(invoiceId)
  const accountId = invoice.parent?.subscription_details?.metadata?.user_id ?? invoice.metadata?.user_id ?? await accountForCustomer(id(invoice.customer))
  return accountId ? { accountId, invoice } : null
}

/**
 * Sends money of one paid invoice back to the card it was paid with, and writes it in the billing history (the same
 * entry Stripe's own refund notice makes, whichever is first). Returns what went back, in cents. Throws what Stripe
 * said when it refuses. Staff's Refund button and the switch to the modules (./switch.ts) both give money back here.
 * `idempotencyKey` makes a repeated call the same refund, not a second one.
 */
// Only staff ever read this one (the Refund button, and the alert after a switch whose refund failed), so it is
// plain English and kept off the line that answers: a customer's sentence would sit there and be translated.
const NO_CARD_PAYMENT = 'No card payment was found for this invoice, so there is nothing to refund through Stripe.'
export async function refundInvoice(invoiceId: string, cents: number, opts: { metadata: Record<string, string>; idempotencyKey: string }): Promise<number> {
  const stripe = useStripe()
  const { data: paid } = await stripe.invoicePayments.list({ invoice: invoiceId, limit: 1 })
  const intent = id(paid[0]?.payment.payment_intent)
  if (!intent) throw createError({ statusCode: 409, message: NO_CARD_PAYMENT })
  const refund = await stripe.refunds.create({
    payment_intent: intent, amount: cents, reason: 'requested_by_customer', metadata: opts.metadata
  }, { idempotencyKey: opts.idempotencyKey })
  const chargeId = id(refund.charge)
  if (chargeId) await handleChargeRefunded(await stripe.charges.retrieve(chargeId))
  return refund.amount
}

/** How many credits of a pack were paid for by part of its price: all of them for the full price, rounded down otherwise. */
export const creditShare = (qty: number, part: number, price: number) => (part >= price ? qty : Math.floor(qty * Math.max(0, part) / Math.max(1, price)))

/**
 * A refund: logged in the billing history, and a refunded credit pack takes back its credits in proportion: half the
 * price back, half the credits. Stripe reports the total refunded on the charge so far, so only what is new since the
 * last entry is logged: two part refunds of $10 are two entries of $10, not $10 and $20. The entry's key holds that
 * total, which also makes this safe to run twice (the admin's refund button records the refund at once, and Stripe's
 * webhook follows).
 */
export async function handleChargeRefunded(charge: Stripe.Charge): Promise<void> {
  const owner = await chargeOwner(charge)
  if (!owner) return
  const { accountId, invoice } = owner
  // Key by invoice (in_…) so the admin Refund button can see what is already back, and match the payment row.
  const keyPrefix = `refund:${invoice.id}:`
  const { data: earlier, error } = await useAdminSupabase().from('billing_events')
    .select('amount_cents').eq('type', 'refunded').like('stripe_invoice_id', `${keyPrefix}%`)
  if (error) dbError(error, 'load earlier refunds')
  const amount = charge.amount_refunded - earlier.reduce((sum: number, r: { amount_cents: number }) => sum + r.amount_cents, 0)
  if (amount <= 0) return

  const desc = describeInvoice(invoice, null)
  let detail = desc.detail ? `${desc.detail}, ${charge.refunded ? 'refunded' : 'partly refunded'}` : (charge.refunded ? 'Full refund' : 'Partial refund')
  if (desc.credit) {
    const { kind, qty } = desc.credit
    const due = creditShare(qty, charge.amount_refunded, charge.amount) - creditShare(qty, charge.amount_refunded - amount, charge.amount)
    if (due > 0) {
      const taken = await reverseCredits(accountId, kind, due, `charge:${charge.id}:${charge.amount_refunded}`)
      detail += taken < due ? ` (${taken} of ${due} credits taken back, the rest were already used)` : ` (${due} credits taken back)`
    }
  }
  await logEvent({
    user_id: accountId, type: 'refunded', plan: null, amount_cents: amount, detail, stripe_invoice_id: `${keyPrefix}${charge.amount_refunded}`,
    credit_kind: desc.credit?.kind ?? null, credit_qty: desc.credit?.qty ?? null
  })
}

/**
 * A chargeback: the customer asked their bank for the money back. While the bank decides, the credits bought with
 * that payment are taken back so they cannot be spent in the meantime, and the site owner is emailed, because the
 * answer to the bank is given in the Stripe dashboard (and has a deadline). Won: the credits come back. Lost: the
 * money is gone, so it is logged like a refund. Safe to run twice: every step has its own key.
 */
export async function handleDispute(dispute: Stripe.Dispute, stage: 'created' | 'closed'): Promise<void> {
  const charge = typeof dispute.charge === 'string' ? await useStripe().charges.retrieve(dispute.charge) : dispute.charge
  const owner = await chargeOwner(charge)
  const desc = owner ? describeInvoice(owner.invoice, null) : null
  const credit = desc?.credit ?? null
  const lines: string[] = []

  if (owner && credit && stage === 'created') {
    const taken = await reverseCredits(owner.accountId, credit.kind, credit.qty, `dispute:${dispute.id}`)
    lines.push(`${taken} of the ${credit.qty} credits bought with it were taken back while the bank decides.`)
  }
  if (owner && stage === 'closed' && dispute.status === 'won' && credit) {
    const { data } = await useAdminSupabase().from('credit_ledger').select('delta')
      .eq('user_id', owner.accountId).eq('kind', credit.kind).eq('reason', 'reversal').eq('ref', `dispute:${dispute.id}`).maybeSingle()
    const back = -(data?.delta ?? 0)
    if (back > 0) {
      const res = await grantPaidCredits(owner.accountId, credit.kind, back, 0, `dispute-won:${dispute.id}`)
      lines.push(res.result === 'over'
        ? `The ${back} credits taken back could not be returned: the wallet is full. Add them by hand.`
        : `The ${back} credits taken back were returned.`)
    }
  }
  if (owner && stage === 'closed' && dispute.status === 'lost') {
    await logEvent({
      user_id: owner.accountId, type: 'refunded', plan: null, amount_cents: dispute.amount, stripe_invoice_id: `dispute:${dispute.id}`,
      detail: `${desc?.detail ?? 'Payment'}, chargeback lost`, credit_kind: credit?.kind ?? null, credit_qty: credit?.qty ?? null
    })
  }

  const { billingNotifyEmail } = useRuntimeConfig()
  const amount = money(dispute.amount, dispute.currency)
  const due = dispute.evidence_details?.due_by ? fmtDate(dispute.evidence_details.due_by) : null
  const text = [
    stage === 'created'
      ? `A customer disputed a payment of ${amount} with their bank (reason: ${dispute.reason.replace(/_/g, ' ')}).${due ? ` Answer in the Stripe dashboard before ${due}, or it is lost.` : ''}`
      : `The dispute over a payment of ${amount} is closed: ${dispute.status === 'won' ? 'won, the money stays with us' : dispute.status === 'lost' ? 'lost, the money went back to the customer' : dispute.status}.`,
    owner ? `Account: ${owner.accountId}. ${desc?.detail ?? ''}` : 'No account here matches this payment.',
    ...lines,
    `Stripe: https://dashboard.stripe.com/disputes/${dispute.id}`
  ].join('\n')
  console.warn('[stripe] dispute', stage, dispute.id, dispute.status)
  if (stage === 'created') {
    logSecurity(undefined, 'chargeback', {
      subject: owner?.accountId ?? dispute.id,
      detail: { disputeId: dispute.id, amount: dispute.amount, currency: dispute.currency, reason: dispute.reason, accountId: owner?.accountId ?? null }
    })
  }
  if (billingNotifyEmail) {
    await sendEmail(undefined, {
      to: billingNotifyEmail, subject: stage === 'created' ? `Chargeback: ${amount} disputed` : `Chargeback ${dispute.status}: ${amount}`,
      text, html: text.split('\n').map(l => `<p>${escapeHtml(l)}</p>`).join('')
    }).catch(err => console.error('[stripe] dispute email', (err as Error).message))
  }
}

// ---------- Checkout ----------

/**
 * Writes the billing-history row and sends the receipt for the invoice behind a paid session, without waiting for Stripe's
 * `invoice.paid` webhook, which can be late. Never fails the thank-you page: if the email cannot be sent now, the webhook
 * retry sends it.
 */
async function recordSessionInvoice(session: Stripe.Checkout.Session): Promise<void> {
  const invoiceId = id(session.invoice)
  // Nothing was charged: a free trial. Unless a discount code took the whole price off, which is recorded like a payment.
  if (!invoiceId || !((session.amount_total ?? 0) > 0 || (session.total_details?.amount_discount ?? 0) > 0)) return
  try {
    await handleInvoicePaid('thank-you page', { id: invoiceId } as Stripe.Invoice)
  } catch (err) {
    console.error('[stripe] could not record the invoice yet:', (err as Error).message)
  }
}

/** Reads a finished Checkout session and applies it: starts the plan, or adds the credits. Safe to repeat. */
export async function fulfilCheckoutSession(sessionId: string): Promise<{ accountId: string; summary: CheckoutSummary }> {
  const stripe = useStripe()
  const session = await stripe.checkout.sessions.retrieve(sessionId)
  const meta = session.metadata ?? {}
  const accountId = meta.user_id
  if (!accountId) throw createError({ statusCode: 400, message: 'This payment is not linked to an account.' })
  const paid = session.status === 'complete' && (session.payment_status === 'paid' || session.payment_status === 'no_payment_required')
  const amount = (session.amount_total ?? 0) / 100

  if (session.mode === 'subscription') {
    const subId = id(session.subscription)
    // The customer's one discount is now used, whether the plan starts with a free trial or a payment.
    if (paid && meta.discount_code_id) await recordRedemption(meta.discount_code_id, accountId, session.id)
    const synced = paid && subId ? await syncSubscription(subId) : null
    // A new free trial: tell the customer at once, without waiting for Stripe's webhook. Never fails the thank-you page:
    // if the email cannot be sent now, the webhook for the trial's $0 invoice sends it.
    if (synced) {
      await sendTrialStarted('checkout', synced, session.customer_details?.email)
        .catch(err => console.error('[stripe] could not send the trial email yet:', (err as Error).message))
    }
    if (paid) await recordSessionInvoice(session)
    const { plan, cycle } = meta
    return {
      accountId,
      summary: {
        status: paid ? 'paid' : 'pending', kind: 'plan',
        plan: synced?.plan ?? (isPlanId(plan) ? plan : undefined), pick: synced?.pick ?? null, cycle: synced?.cycle ?? (cycle === 'yearly' ? 'yearly' : 'monthly'),
        trial: synced?.status === 'trialing', trialEnd: synced?.trialEnd ?? null, amount, domain: meta.domain || null,
        discount: synced?.discount ?? null
      }
    }
  }

  const kind = meta.credit_kind
  const qty = Number(meta.qty)
  if (!isCreditKind(kind) || !(qty > 0)) throw createError({ statusCode: 400, message: 'This payment is not for credits.' })
  let balance: number | null = null
  if (paid) {
    const res = await grantPaidCredits(accountId, kind, qty, session.amount_total ?? 0, session.id)
    balance = res.balance
    if (res.result === 'over') {
      // The customer paid but their wallet filled up in the meantime. Checkout blocks this normally, so it is a rare race.
      const { billingNotifyEmail } = useRuntimeConfig()
      const text = `Account ${accountId} paid for ${creditName(kind, qty)} (session ${session.id}) but the wallet is full, so no credits were added. Add them by hand or refund the payment.`
      console.error('[stripe]', text)
      if (billingNotifyEmail) await sendEmail(undefined, { to: billingNotifyEmail, subject: 'Credits could not be added after a payment', text, html: `<p>${escapeHtml(text)}</p>` }).catch(() => {})
    }
    await recordSessionInvoice(session)
  }
  return { accountId, summary: { status: paid ? 'paid' : 'pending', kind: 'credits', creditKind: kind, qty, balance, amount } }
}
