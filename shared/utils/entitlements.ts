import { PLANS, isPlanId, type Access, type ActionId, type PlanExtra, type PlanId, type PlanStatus } from './plans'

/**
 * What an account may use, module by module.
 *
 * The product is sold in modules. Each one has a size (Explore, Growth or Accelerate: the PlanId of plans.ts), and
 * every allowance table in plans.ts is read with the size of the module the thing belongs to:
 * - scan: SEO & GEO Scan. Full scans and quick refreshes, the AI check, the scan report and its extras.
 * - content: AI Content. Articles, topic ideas, Brand DNA, the article calendar.
 * - social: Social Publish. Posts made from articles. It has no size of its own: it is always the size of AI Content.
 * - account: the largest size held. How many websites and people the account can have in total, and the perks of the
 *   Accelerate size.
 *
 * A module the account does not hold is null. An account on one of the plans sold before the modules (Explore, Growth,
 * Accelerate as one plan) holds every module at the size of its plan, so for it nothing here changes anything.
 *
 * This file is the one place that turns an account's `subscriptions` row into those sizes. Nothing else reads the
 * `plan` column to decide what a customer may do.
 */
export type ModuleId = 'scan' | 'content' | 'social'
export const MODULE_IDS: readonly ModuleId[] = ['scan', 'content', 'social']

export interface Entitlements {
  scan: PlanId | null
  content: PlanId | null
  social: PlanId | null
  /** The largest size held. An account always has one: the smallest, when nothing can be read. */
  account: PlanId
}

/**
 * How an account is billed: 'plan' is one of the plans sold before the modules (one plan, every module, one size),
 * 'modules' is the modules it picked, each with its own size.
 */
export type BillingModel = 'plan' | 'modules'
export const isModuleAccount = (row: { billing_model?: unknown } | null | undefined): boolean => row?.billing_model === 'modules'

/**
 * What the reader reads of an account's `subscriptions` row. `plan` is all there is on a plan sold before the
 * modules. A module account (`billing_model = 'modules'`) has a size for SEO & GEO Scan and for AI Content (empty
 * when it does not hold the module) and a mark for Social Publish; its `plan` column then holds the largest size,
 * for the places that only show a name.
 */
export interface EntitlementRow {
  plan?: unknown
  billing_model?: unknown
  scan_size?: unknown
  content_size?: unknown
  social_held?: unknown
}

const SIZES = Object.keys(PLANS) as PlanId[]
/** The largest of the sizes given; the smallest size when there is none. */
export const largestSize = (sizes: readonly (PlanId | null | undefined)[]): PlanId =>
  sizes.reduce<PlanId>((top, size) => (size && SIZES.indexOf(size) > SIZES.indexOf(top) ? size : top), SIZES[0]!)

/**
 * The sizes an account holds. Fails closed: a row that cannot be read gives the smallest size of everything, the same
 * answer every reader gave before this file existed. (Whether the account may use anything at all is a separate
 * question: its trial or payment, see `isPaidPlan` and `isTrialPlan`.)
 *
 * A module account holds only what its row names. Social Publish needs AI Content and is always its size, so a mark
 * for Social Publish on a row without AI Content gives nothing.
 */
export function entitlementsOf(row: EntitlementRow | null | undefined): Entitlements {
  if (isModuleAccount(row)) {
    const scan = isPlanId(row!.scan_size) ? row!.scan_size : null
    const content = isPlanId(row!.content_size) ? row!.content_size : null
    return { scan, content, social: row!.social_held === true ? content : null, account: largestSize([scan, content]) }
  }
  const plan: PlanId = isPlanId(row?.plan) ? row.plan : 'starter'
  return { scan: plan, content: plan, social: plan, account: plan }
}

/** The next size up, or null on the largest: what an account sold in modules is offered when an allowance is used up. */
export const sizeAbove = (size: PlanId): PlanId | null => SIZES[SIZES.indexOf(size) + 1] ?? null

/** The size to work with where one is needed even for a module that is not held: the smallest. */
export const sizeOr = (size: PlanId | null | undefined): PlanId => size ?? 'starter'

/**
 * The size an old scan report is shown at: the size of SEO & GEO Scan, or, for an account that no longer holds it,
 * the largest size it does hold. A report holds no more than the scan that made it collected, so this never shows
 * more than was paid for when it was made.
 */
export const reportSize = (e: Entitlements): PlanId => e.scan ?? e.account

/**
 * Whether a scan report is shown locked (about half of every section blurred).
 *
 * A trial report stays locked until the account pays, including a full scan run during the trial. A paid quick
 * refresh is locked only while the account is unpaid. Decided on every read, so the report opens the moment the
 * payment goes through and needs no new scan.
 *
 * `scanHeld`: the account holds SEO & GEO Scan. The trial's report opens when that module is paid for, not when
 * any module is: an account that pays for AI Content alone keeps it locked. A report made while SEO & GEO Scan was
 * paid for stays readable after the module is given up. (An account on one of the plans sold before the modules
 * holds every module, so for it this is the rule it always was.)
 */
export const reportLocked = (level: string, status: PlanStatus, paidWith: string | null, scanHeld: boolean): boolean =>
  status === 'active' || status === 'past_due'
    ? paidWith === 'trial' && !scanHeld
    : status === 'trialing' || paidWith === 'trial' || level !== 'full'

// ---------- Websites and people per module ----------

/** The module a website mark or a seat belongs to. Social Publish works on the websites of AI Content. */
const COVER_MODULE: Record<ModuleId, 'scan' | 'content'> = { scan: 'scan', content: 'content', social: 'content' }

/** What is read of a `sites` row. A row without the marks (read before they existed) counts as marked for both. */
export interface SiteCoverRow { id: string; created_at?: string | null; scan_covered?: boolean | null; content_covered?: boolean | null }

/**
 * The websites a module works on: the ones marked for it, oldest first, and never more than its size allows
 * (`siteLimit` in plans.ts). So a mark alone never covers more websites than were paid for. None when the module is
 * not held. `unlimited`: a testing account with no limits (see unlimited.ts) is covered on every marked website.
 */
export function coveredSiteIds(sites: readonly SiteCoverRow[], module: ModuleId, e: Entitlements, unlimited = false): Set<string> {
  const size = e[module]
  if (!size) return new Set()
  const mark = COVER_MODULE[module] === 'scan' ? 'scan_covered' : 'content_covered'
  const marked = sites.filter(s => s[mark] !== false)
    .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id.localeCompare(b.id))
  return new Set((unlimited ? marked : marked.slice(0, PLANS[size].siteLimit)).map(s => s.id))
}
/** Whether `module` works on this one website. */
export const siteCovered = (siteId: string, sites: readonly SiteCoverRow[], module: ModuleId, e: Entitlements, unlimited = false): boolean =>
  coveredSiteIds(sites, module, e, unlimited).has(siteId)

/** What is read of an `account_members` row (the owner is one of them). A row without the marks counts as marked for every module. */
export interface SeatRow { id: string; role?: string | null; created_at?: string | null; status?: string | null; use_scan?: boolean | null; use_content?: boolean | null; use_social?: boolean | null }
const SEAT_MARK: Record<ModuleId, 'use_scan' | 'use_content' | 'use_social'> = { scan: 'use_scan', content: 'use_content', social: 'use_social' }

/**
 * The people of an account who may use a module: the owner always, then the ones ticked for it (and not switched
 * off), oldest first, and never more people than the module's size has seats (`seatLimit` in plans.ts). So a tick
 * alone never seats more people than were paid for. Nobody when the module is not held.
 */
export function seatedMemberIds(members: readonly SeatRow[], module: ModuleId, e: Entitlements, unlimited = false): Set<string> {
  const size = e[module]
  if (!size) return new Set()
  const isOwner = (m: SeatRow) => m.role === 'owner'
  const seated = members.filter(m => isOwner(m) || (m.status !== 'disabled' && m[SEAT_MARK[module]] !== false))
    .sort((a, b) => Number(isOwner(b)) - Number(isOwner(a)) || (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id.localeCompare(b.id))
  return new Set((unlimited ? seated : seated.slice(0, PLANS[size].seatLimit)).map(m => m.id))
}

// ---------- Paid or trial ----------

/** The account has paid: a running paid plan, or one whose last payment failed and is still in its days of grace. */
export const isPaidPlan = (status: PlanStatus | null | undefined, access: Access): boolean =>
  (status === 'active' && access === 'full') || access === 'grace'
/** The account is in a running free trial. */
export const isTrialPlan = (status: PlanStatus | null | undefined, access: Access): boolean =>
  status === 'trialing' && access === 'full'

// ---------- Which module a thing belongs to ----------

/**
 * The module each monthly allowance belongs to (see ACTION_LIMITS in plans.ts). 'account' is for the one that belongs
 * to a part of the product with no module yet: the reply to a Google review (Local).
 */
export const ACTION_MODULE: Record<ActionId, ModuleId | 'account'> = {
  topic_ideas: 'content',
  plan_month: 'content',
  keyword_topics: 'content',
  website_read: 'content',
  article_write: 'content',
  review_reply: 'account',
  social_posts: 'social',
  x_posts: 'social'
}
/** The size an allowance is read with, or null when the account does not hold its module. */
export const actionSize = (action: ActionId, e: Entitlements): PlanId | null => e[ACTION_MODULE[action]]

/** The module each extra of the bigger sizes belongs to (see PLAN_EXTRAS in plans.ts). */
export const EXTRA_MODULE: Record<PlanExtra, ModuleId> = {
  backlinks: 'scan',
  ux: 'scan',
  rivals: 'scan',
  personas: 'content'
}
