import { largestSize, type Entitlements, type ModuleId } from './entitlements'
import { phrase } from './phrases'
import { PLANS, chargeAmount, isPlanId, type BillingCycle, type PlanId } from './plans'

/**
 * The modules the product is sold in, and what each size of each costs. This is the only place the module prices
 * live: the pages, Stripe, the receipts and the admin figures all read them here.
 *
 * Set by the owner on 29 December 2026. `monthly` is the price of a month paid by the month; `yearly` is the price
 * per month when the year is paid at once (20% off, rounded to the whole dollar), so a yearly payer is charged 12 of
 * them. Sizes are the PlanIds of plans.ts: 'starter' is Explore, 'growth' is Growth, 'agency' is Accelerate.
 *
 * What a module includes is not here: every allowance table in plans.ts is read with the size of the module the
 * thing belongs to (see entitlements.ts).
 */
export const MODULES: Record<ModuleId, { name: string; tagline: string; monthly: Record<PlanId, number>; yearly: Record<PlanId, number> }> = {
  scan: {
    name: 'SEO & GEO Scan',
    tagline: phrase('See how Google and the AI assistants find your business, and what to fix first.'),
    monthly: { starter: 15, growth: 30, agency: 129 },
    yearly: { starter: 12, growth: 24, agency: 103 }
  },
  content: {
    name: 'AI Content',
    tagline: phrase('Articles written for Google and the AI assistants, planned and published for you.'),
    monthly: { starter: 9, growth: 18, agency: 36 },
    yearly: { starter: 7, growth: 14, agency: 29 }
  },
  social: {
    name: 'Social Publish',
    tagline: phrase('Every article turned into posts for your social networks.'),
    monthly: { starter: 9, growth: 18, agency: 36 },
    yearly: { starter: 7, growth: 14, agency: 29 }
  }
}

/**
 * The modules a customer can buy today. Social Publish is built and priced but its tab is not open yet (see
 * SOCIAL_TAB_LIVE in socialNetworks.ts): it goes on sale by adding it here, in the change that opens the tab.
 */
export const MODULES_ON_SALE: readonly ModuleId[] = ['scan', 'content']

/**
 * The size most customers take (set by the owner, 29 December 2026). The price cards and the sign-up box open with
 * it picked for SEO & GEO Scan and for AI Content, the picker marks it "Most popular", and the compare chart of the
 * Pricing page highlights its column.
 */
export const POPULAR_SIZE: PlanId = 'growth'
/**
 * Whether a new customer can still start one of the plans sold before the modules (Explore, Growth, Accelerate as
 * one plan). True until the pages sell the modules; set to false in the change that releases them. Customers who
 * have an old plan keep it either way.
 */
export const OLD_PLANS_ON_SALE = true
/**
 * Whether a customer can buy modules on the live website. False until the pages that sell them are released: set to
 * true in that change, together with OLD_PLANS_ON_SALE = false. Off the live website (a developer's machine, with
 * test payments) modules can always be bought, so the whole path can be rehearsed before the release.
 */
export const MODULE_PLANS_RELEASED = false
/**
 * The day the separate plans and their prices take effect, as the emails about them name it (set by the owner:
 * "keep the new price effective date on 1/1"). It is a date, the same one everywhere in the world, whatever the hour
 * an email is written: the announcement goes out days before it, and the notice with the link a minute before it
 * starts in Hong Kong. The 30 days to switch are counted from it too (server/services/planNotice.service.ts).
 */
export const MODULE_RELEASE_DAY = '2027-01-01'
/**
 * The day the Terms of Service and the Cancellation Policy written for the modules came into force, shown on both
 * pages as "Last updated" (app/pages/terms.vue, app/pages/cancellation-policy.vue). SET IT TO THE DAY OF THE RELEASE
 * in the change that sets MODULE_PLANS_RELEASED to true: until then only a developer's machine shows those pages.
 */
export const MODULE_TERMS_DAY = '2026-12-30'
export const moduleOnSale = (module: ModuleId) => MODULES_ON_SALE.includes(module)

/**
 * What a customer picks: a size for SEO & GEO Scan and for AI Content (null: not taken), and whether Social Publish
 * comes with AI Content. Social Publish has no size of its own, so a pick can never hold two different ones.
 */
export interface ModulePick { scan: PlanId | null; content: PlanId | null; social: boolean }

/** A module's price per month at a size: the number the cards show. A yearly payer is charged 12 of these at once. */
export const modulePrice = (module: ModuleId, size: PlanId, cycle: BillingCycle): number => MODULES[module][cycle][size]

/** The modules of a pick, each with its size, in the order they are shown and billed. */
export const pickParts = (pick: ModulePick): { module: ModuleId; size: PlanId }[] => [
  ...(pick.scan ? [{ module: 'scan' as const, size: pick.scan }] : []),
  ...(pick.content ? [{ module: 'content' as const, size: pick.content }] : []),
  ...(pick.content && pick.social ? [{ module: 'social' as const, size: pick.content }] : [])
]

/** What a pick costs per month, in dollars. */
export const pickMonthlyPrice = (pick: ModulePick, cycle: BillingCycle): number =>
  pickParts(pick).reduce((sum, p) => sum + modulePrice(p.module, p.size, cycle), 0)
/** What is charged for a pick each time: a month, or 12 months at once. */
export const pickChargeAmount = (pick: ModulePick, cycle: BillingCycle): number =>
  pickMonthlyPrice(pick, cycle) * (cycle === 'yearly' ? 12 : 1)
/** The cheapest thing on sale, per month paid yearly: the "from $7 a month" of the public pages. */
export const lowestModulePrice = (cycle: BillingCycle = 'yearly'): number =>
  Math.min(...MODULES_ON_SALE.flatMap(m => Object.values(MODULES[m][cycle])))

/** Why a pick cannot be bought, or null when it can. */
export type PickProblem = 'empty' | 'social-needs-content' | 'not-on-sale'
export function pickProblem(pick: ModulePick): PickProblem | null {
  if (!pick.scan && !pick.content) return 'empty'
  if (pick.social && !pick.content) return 'social-needs-content'
  if (pickParts(pick).some(p => !moduleOnSale(p.module))) return 'not-on-sale'
  return null
}

/** Reads a pick that arrived from outside (a form, Stripe's metadata). Anything that is not a size counts as not taken. */
export const cleanPick = (v: { scan?: unknown; content?: unknown; social?: unknown } | null | undefined): ModulePick => {
  const content = isPlanId(v?.content) ? v.content : null
  return { scan: isPlanId(v?.scan) ? v.scan : null, content, social: content !== null && (v?.social === true || v?.social === '1' || v?.social === 'true') }
}

/** What an account holds, as a pick. */
export const pickOf = (e: Pick<Entitlements, ModuleId>): ModulePick => ({ scan: e.scan, content: e.content, social: e.content !== null && e.social !== null })
/** What a pick gives. */
export const entitlementsOfPick = (pick: ModulePick): Entitlements =>
  ({ scan: pick.scan, content: pick.content, social: pick.content && pick.social ? pick.content : null, account: largestSize([pick.scan, pick.content]) })
/** The `subscriptions` columns of a pick (see the migration of 9 February 2027). `plan` holds the largest size. */
export const pickColumns = (pick: ModulePick) => ({
  billing_model: 'modules' as const, plan: largestSize([pick.scan, pick.content]),
  scan_size: pick.scan, content_size: pick.content, social_held: pick.content !== null && pick.social
})
export const samePick = (a: ModulePick, b: ModulePick) =>
  a.scan === b.scan && a.content === b.content && (a.content !== null && a.social) === (b.content !== null && b.social)

// ---------- Names ----------

/** "SEO & GEO Scan Growth". */
export const modulePartName = (module: ModuleId, size: PlanId) => `${MODULES[module].name} ${PLANS[size].name}`
/** "SEO & GEO Scan Growth + AI Content Explore": what a pick is called on a receipt and in the admin area. */
export const pickName = (pick: ModulePick) => pickParts(pick).map(p => modulePartName(p.module, p.size)).join(' + ')
/**
 * What a sentence of the dashboard calls the plan of an account ("Your {plan} plan includes…").
 * On a plan sold before the separate plans it is the plan's own name, as it always was: "Growth".
 * An account sold in separate plans is told what it holds: the part the sentence is about when it holds that part
 * ("AI Content Growth" for a sentence about articles), and everything it holds otherwise
 * ("SEO & GEO Scan Growth + AI Content Explore").
 */
export function heldPlanName(
  account: { billingModel: 'plan' | 'modules'; planName: string; modules: Record<ModuleId, PlanId | null> } | null | undefined,
  about?: ModuleId
): string {
  if (!account) return ''
  if (account.billingModel !== 'modules') return account.planName
  const size = about ? account.modules[about] : null
  return (about && size ? modulePartName(about, size) : pickName(pickOf(account.modules))) || account.planName
}

// ---------- What a checkout started ----------

// A checkout starts a pick of modules, or (before the modules) one of the plans. `plan` is always known: for a
// pick it is the largest size. These say the three things the thank-you page and the ad reports need of either.

/** Its name: "SEO & GEO Scan Growth + AI Content Explore", or "Growth". */
export const boughtName = (plan: PlanId, pick: ModulePick | null | undefined) => (pick ? pickName(pick) : PLANS[plan].name)
/** What one payment for it is, in dollars, in full. */
export const boughtChargeAmount = (plan: PlanId, cycle: BillingCycle, pick: ModulePick | null | undefined) =>
  (pick ? pickChargeAmount(pick, cycle) : chargeAmount(plan, cycle))
/** What it is called in the ad reports: "scan_growth_yearly+content_starter_yearly", or "growth_yearly". */
export const boughtId = (plan: PlanId, cycle: BillingCycle, pick: ModulePick | null | undefined) =>
  (pick ? pickParts(pick).map(p => moduleLookupKey(p.module, p.size, cycle)).join('+') : `${plan}_${cycle}`)

// ---------- Stripe prices ----------

/**
 * The lookup key of a module's Stripe price: `scan_growth_yearly`. The plans sold before the modules have keys with
 * two parts (`growth_yearly`), so the two can never be mistaken for each other.
 */
export const moduleLookupKey = (module: ModuleId, size: PlanId, cycle: BillingCycle) => `${module}_${size}_${cycle}`

const isCycle = (v: unknown): v is BillingCycle => v === 'monthly' || v === 'yearly'
const isModuleId = (v: unknown): v is ModuleId => v === 'scan' || v === 'content' || v === 'social'

/** What one line of a Stripe subscription bills: one of the old plans, or one module at a size. */
export type BilledLine = { kind: 'plan'; plan: PlanId; cycle: BillingCycle } | { kind: 'module'; module: ModuleId; size: PlanId; cycle: BillingCycle }

/**
 * Reads one line of a Stripe subscription from its price: the lookup key first, then the price's own metadata (a
 * price that was replaced by a newer one loses its key but keeps its metadata). Null when the price is not one of
 * ours: nothing is guessed.
 */
export function billedLine(price: { lookup_key?: string | null; metadata?: Record<string, string> | null } | null | undefined): BilledLine | null {
  const parts = (price?.lookup_key ?? '').split('_')
  if (parts.length === 3 && isModuleId(parts[0]) && isPlanId(parts[1]) && isCycle(parts[2])) return { kind: 'module', module: parts[0], size: parts[1], cycle: parts[2] }
  if (parts.length === 2 && isPlanId(parts[0]) && isCycle(parts[1])) return { kind: 'plan', plan: parts[0], cycle: parts[1] }
  const meta = price?.metadata ?? {}
  if (isModuleId(meta.module) && isPlanId(meta.size) && isCycle(meta.cycle)) return { kind: 'module', module: meta.module, size: meta.size, cycle: meta.cycle }
  if (isPlanId(meta.plan) && isCycle(meta.cycle)) return { kind: 'plan', plan: meta.plan, cycle: meta.cycle }
  return null
}

/** What a whole Stripe subscription bills: one old plan, or a pick of modules, always on one billing cycle. */
export type Billed = { kind: 'plan'; plan: PlanId; cycle: BillingCycle } | { kind: 'modules'; pick: ModulePick; cycle: BillingCycle }

/**
 * Puts the lines of a subscription together. Null when they do not make sense as one: a line that is not ours, an
 * old plan beside anything else, two lines for one module, lines on different cycles, Social Publish without AI
 * Content or at another size than AI Content. The caller then leaves the account as it was and raises the alarm,
 * instead of writing down a plan nobody bought.
 */
export function billedOf(lines: readonly (BilledLine | null)[]): Billed | null {
  if (!lines.length || lines.some(l => !l)) return null
  const all = lines as BilledLine[]
  const first = all[0]!
  if (first.kind === 'plan') return all.length === 1 ? first : null
  const pick: ModulePick = { scan: null, content: null, social: false }
  let socialSize: PlanId | null = null
  for (const line of all) {
    if (line.kind !== 'module' || line.cycle !== first.cycle) return null
    if (line.module === 'social') {
      if (socialSize) return null
      socialSize = line.size
    } else {
      if (pick[line.module]) return null
      pick[line.module] = line.size
    }
  }
  if (socialSize && socialSize !== pick.content) return null
  pick.social = socialSize !== null
  return pickProblem(pick) === 'empty' ? null : { kind: 'modules', pick, cycle: first.cycle }
}

/**
 * What a Stripe subscription writes in its own metadata about a pick, so an invoice made from it still says what was
 * billed that day. An empty value takes a key off: `plan` is cleared, because a subscription that holds modules must
 * never be read as one of the old plans.
 */
export const pickMetadata = (pick: ModulePick, cycle: BillingCycle): Record<string, string> =>
  ({ kind: 'modules', scan: pick.scan ?? '', content: pick.content ?? '', social: pick.content && pick.social ? '1' : '', cycle, plan: '' })
/** The pick written in a subscription's or an invoice's metadata, or null when it is not about modules. */
export const pickOfMetadata = (meta: Record<string, string> | null | undefined): ModulePick | null => {
  if (meta?.kind !== 'modules') return null
  const pick = cleanPick(meta)
  return pickProblem(pick) === 'empty' ? null : pick
}

// ---------- Changing what an account holds ----------

const ORDER = Object.keys(PLANS) as PlanId[]
const rank = (size: PlanId | null) => (size ? ORDER.indexOf(size) : -1)

/** True when a pick moves SEO & GEO Scan or AI Content to a smaller size (not when it removes one). Staff do that, not the customer. */
export const pickShrinks = (from: ModulePick, to: ModulePick) =>
  (to.scan !== null && rank(to.scan) < rank(from.scan)) || (to.content !== null && rank(to.content) < rank(from.content))

/** What a `subscriptions` row says about a change of modules that waits for the renewal. */
export interface WaitingPickRow {
  status?: unknown; billing_cycle?: unknown; cancel_at_period_end?: unknown
  /** What the account holds from the renewal on, and the day that is (the end of the period it was asked in). */
  pending_modules?: unknown; pending_from?: unknown
}

/** The pick written on an account to start at its renewal, or null. */
export function waitingPick(row: WaitingPickRow | null | undefined): ModulePick | null {
  const v = row?.pending_modules
  if (!v || typeof v !== 'object' || typeof row?.pending_from !== 'string') return null
  const pick = cleanPick(v as Record<string, unknown>)
  return pickProblem(pick) === 'empty' ? null : pick
}

/** The same, for what a customer is shown: only while the plan is running and not set to end. */
export const comingPick = (row: WaitingPickRow | null | undefined): ModulePick | null =>
  row && row.status === 'active' && row.cancel_at_period_end !== true ? waitingPick(row) : null

/**
 * With Stripe, the prices of a waiting pick are put on the subscription at once, so that the renewal charges them,
 * while our own row keeps what was paid for (the same way a smaller old plan waits: see waitingPlanHolds in
 * plans.ts). This says whether that is still right when Stripe's subscription is copied onto our row.
 */
export function waitingPickHolds(
  row: WaitingPickRow | null | undefined,
  billed: { pick: ModulePick; cycle: BillingCycle; status: string; periodEnd: string },
  now = Date.now()
): boolean {
  const waiting = waitingPick(row)
  if (!row || !waiting) return false
  const from = new Date(row.pending_from as string).getTime()
  return billed.status === 'active' && samePick(billed.pick, waiting) && billed.cycle === row.billing_cycle
    && new Date(billed.periodEnd).getTime() <= from && now < from
}

/**
 * What a change from one pick to another is made of.
 * - `now`: true when something is added or moved up a size. That part starts at once and is charged at once, for the
 *   days left until the renewal; the renewal day does not move.
 * - `later`: true when something is removed or moved down a size. That part waits for the renewal and nothing is
 *   refunded.
 * A change can be both (AI Content added and Scan removed in one go).
 */
export function pickChange(from: ModulePick, to: ModulePick): { now: boolean; later: boolean } {
  const pairs: [number, number][] = [
    [rank(from.scan), rank(to.scan)],
    [rank(from.content), rank(to.content)],
    [from.content && from.social ? rank(from.content) : -1, to.content && to.social ? rank(to.content) : -1]
  ]
  return { now: pairs.some(([a, b]) => b > a), later: pairs.some(([a, b]) => b < a) }
}

/**
 * The pick an account holds from today when it asks for `to`: everything that is added or moved up is taken from
 * `to`, everything that would be removed or moved down stays as it is until the renewal.
 */
export function pickNow(from: ModulePick, to: ModulePick): ModulePick {
  const scan = rank(to.scan) > rank(from.scan) ? to.scan : from.scan
  const content = rank(to.content) > rank(from.content) ? to.content : from.content
  return { scan, content, social: content !== null && (from.social || to.social) }
}
