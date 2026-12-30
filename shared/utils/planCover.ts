import { coveredSiteIds, seatedMemberIds, type Entitlements, type ModuleId, type SeatRow, type SiteCoverRow } from './entitlements'
import { PLANS, actionPeriod, actionResetDay } from './plans'

/**
 * Websites and people, counted per plan (set by the owner on 29 December 2026).
 *
 * An account sold in modules can hold SEO & GEO Scan and AI Content in different sizes. The account can have as
 * many websites and people as its largest size allows (`Entitlements.account`); each plan works on as many
 * websites, and for as many people, as its own size. The customer chooses which ones: a mark on each website
 * (`sites.scan_covered`, `sites.content_covered`) and a tick on each person (`account_members.use_scan`,
 * `use_content`, `use_social`). Social Publish has no websites of its own: it works on the ones of AI Content.
 *
 * Who is counted is in entitlements.ts (coveredSiteIds, seatedMemberIds: oldest first, never more than the size
 * allows, the owner always seated). This file holds what is built on that, with no database and no network, so it
 * can be tested alone: what a page is told, what a new website or a new person starts with, and whether a tick may
 * be changed.
 *
 * An account on one of the plans sold before the modules holds every plan at one size, on every website and for
 * every person: nothing here ever changes anything for it (`modules: false`).
 */

/** The plans that have websites of their own. */
export type CoverPlan = 'scan' | 'content'
export const COVER_PLANS: readonly CoverPlan[] = ['scan', 'content']
/** The plan whose websites a plan works on: Social Publish follows AI Content. */
export const coverPlanOf = (module: ModuleId): CoverPlan => (module === 'scan' ? 'scan' : 'content')

/** What the rules read of an account: what it holds, and whether it is sold in modules (see isModuleAccount). */
export interface CoverAccount extends Entitlements { modules: boolean }

/** Whether each plan works on one website, and whether one person may use each plan: what a page is told. */
export type SiteCover = Record<CoverPlan, boolean>
export type PlanSeats = Record<ModuleId, boolean>
const EVERY_SITE: SiteCover = { scan: true, content: true }
const EVERY_SEAT: PlanSeats = { scan: true, content: true, social: true }

// ---------- Who is covered ----------

/** The websites a plan works on, or null when it works on every website (a plan sold before the modules). */
export const planSiteIds = (account: CoverAccount, module: ModuleId, sites: readonly SiteCoverRow[], unlimited = false): Set<string> | null =>
  account.modules ? coveredSiteIds(sites, module, account, unlimited) : null
/** Whether a plan works on this one website. */
export const planWorksOn = (siteId: string, account: CoverAccount, module: ModuleId, sites: readonly SiteCoverRow[], unlimited = false): boolean =>
  planSiteIds(account, module, sites, unlimited)?.has(siteId) ?? true

/** The people who may use a plan, or null when everyone on the account may (a plan sold before the modules). */
export const planSeatIds = (account: CoverAccount, module: ModuleId, members: readonly SeatRow[], unlimited = false): Set<string> | null =>
  account.modules ? seatedMemberIds(members, module, account, unlimited) : null
/**
 * Whether this person may use a plan. `memberId` is the person's row in `account_members`; null is the owner of an
 * account made before teams existed, who has no row and owns the account.
 */
export const hasSeat = (memberId: string | null, account: CoverAccount, module: ModuleId, members: readonly SeatRow[], unlimited = false): boolean =>
  memberId === null || (planSeatIds(account, module, members, unlimited)?.has(memberId) ?? true)

/** For each website, which plans work on it. On a plan sold before the modules: all of them, on every website. */
export function siteCovers(account: CoverAccount, sites: readonly SiteCoverRow[], unlimited = false): Map<string, SiteCover> {
  const scan = planSiteIds(account, 'scan', sites, unlimited)
  const content = planSiteIds(account, 'content', sites, unlimited)
  return new Map(sites.map(s => [s.id, account.modules ? { scan: scan!.has(s.id), content: content!.has(s.id) } : EVERY_SITE]))
}

/** For each person, which plans they may use. On a plan sold before the modules: all of them, for everyone. */
export function memberSeats(account: CoverAccount, members: readonly SeatRow[], unlimited = false): Map<string, PlanSeats> {
  if (!account.modules) return new Map(members.map(m => [m.id, EVERY_SEAT]))
  const seated = { scan: seatedMemberIds(members, 'scan', account, unlimited), content: seatedMemberIds(members, 'content', account, unlimited), social: seatedMemberIds(members, 'social', account, unlimited) }
  return new Map(members.map(m => [m.id, { scan: seated.scan.has(m.id), content: seated.content.has(m.id), social: seated.social.has(m.id) }]))
}

/** How many websites a plan works on and how many its size allows; how many people use it and how many seats it has. */
export interface PlanRoom { used: number; limit: number }
export function siteRoom(account: CoverAccount, plan: CoverPlan, sites: readonly SiteCoverRow[], unlimited = false): PlanRoom | null {
  const size = account[plan]
  return size ? { used: coveredSiteIds(sites, plan, account, unlimited).size, limit: PLANS[size].siteLimit } : null
}
export function seatRoom(account: CoverAccount, module: ModuleId, members: readonly SeatRow[], unlimited = false): PlanRoom | null {
  const size = account[module]
  return size ? { used: seatedMemberIds(members, module, account, unlimited).size, limit: PLANS[size].seatLimit } : null
}

// ---------- A new website, a new person ----------

/**
 * The marks a website starts with when it is added. A plan that still has room works on it. A plan that is full
 * does not: the website is added all the same (the account has room while its largest size has), marked as not
 * covered by that plan, and `full` names the plan so the customer is told at once. A plan the account does not
 * hold keeps its mark, so the website is there for it the day the plan is added.
 */
export function newSiteMarks(account: CoverAccount, sites: readonly SiteCoverRow[], unlimited = false): { scan_covered: boolean; content_covered: boolean; full: CoverPlan[] } {
  const full = !account.modules || unlimited ? [] : COVER_PLANS.filter((plan) => {
    const room = siteRoom(account, plan, sites)
    return !!room && room.used >= room.limit
  })
  return { scan_covered: !full.includes('scan'), content_covered: !full.includes('content'), full }
}

/**
 * The ticks a person starts with when they are invited (or switched on again): every plan that still has a seat.
 * A plan with no seat left is not ticked, and `full` names it so the inviter is told which plan the person cannot
 * use yet. `keep` is what the person was ticked for before (switched on again): a tick that was off stays off.
 */
export function newSeatMarks(account: CoverAccount, members: readonly SeatRow[], unlimited = false, keep?: Pick<SeatRow, 'use_scan' | 'use_content' | 'use_social'>): { use_scan: boolean; use_content: boolean; use_social: boolean; full: ModuleId[] } {
  const wanted: Record<ModuleId, boolean> = { scan: keep?.use_scan !== false, content: keep?.use_content !== false, social: keep?.use_social !== false }
  const full = !account.modules || unlimited ? [] : (['scan', 'content', 'social'] as const).filter((module) => {
    const room = seatRoom(account, module, members)
    return wanted[module] && !!room && room.used >= room.limit
  })
  return { use_scan: wanted.scan && !full.includes('scan'), use_content: wanted.content && !full.includes('content'), use_social: wanted.social && !full.includes('social'), full }
}

// ---------- Changing a tick ----------

/**
 * The month a change of websites is counted in: the calendar month (UTC), the same month the account's articles and
 * its other monthly allowances are counted in (actionPeriod in plans.ts).
 */
export const coverMonth = (now: Date = new Date()): string => actionPeriod(false, now)
/**
 * The day from which a website can be taken off a plan again ('2027-03-01'), or null when it can be done today.
 * `lastChange` is when a covered website was last taken off that plan.
 */
export function coverOpensOn(lastChange: string | null | undefined, now: Date = new Date()): string | null {
  if (!lastChange) return null
  const at = new Date(lastChange)
  return !Number.isNaN(at.getTime()) && coverMonth(at) === coverMonth(now) ? actionResetDay(coverMonth(now)) : null
}

/** Everyone (every website, every person) who was counted before is still counted after. */
const keeps = (before: ReadonlySet<string>, then: ReadonlySet<string>) => [...before].every(id => then.has(id))

/**
 * Whether the mark of one website may be changed, and what the change is.
 * - `set`: the mark is written. `counts` is true when a covered website is taken off: that is what can be done once
 *   in each allowance month for each plan.
 * - `same`: nothing to write, the website is already as asked.
 * - refused: `not-held` (the account does not hold the plan, or is not sold in modules), `no-room` (the plan's size
 *   has no website left: untick another first, or move up a size), `this-month` (a website was already taken off
 *   this plan this month; `from` is the day it can be done again).
 *
 * Ticking is always allowed while the plan has room. `monthly`: the once-a-month rule is on (it needs the column of
 * the migration of 14 February 2027: see COVER_IN_DATABASE). A testing account with no limits is never held to it.
 */
export type CoverChange =
  | { ok: true; change: 'set' | 'same'; counts: boolean }
  | { ok: false; reason: 'not-held' | 'no-room' }
  | { ok: false; reason: 'this-month'; from: string }
export function coverChange(
  account: CoverAccount, plan: CoverPlan, sites: readonly SiteCoverRow[], siteId: string, covered: boolean,
  opts: { lastChange?: string | null; unlimited?: boolean; monthly?: boolean; now?: Date } = {}
): CoverChange {
  if (!account.modules || !account[plan]) return { ok: false, reason: 'not-held' }
  const unlimited = !!opts.unlimited
  const mark = plan === 'scan' ? 'scan_covered' : 'content_covered'
  const site = sites.find(s => s.id === siteId)
  const before = coveredSiteIds(sites, plan, account, unlimited)
  const now = before.has(siteId)
  if (covered) {
    if (now) return { ok: true, change: 'same', counts: false }
    // Room means one more website fits: ticking an older website never pushes a newer one off the plan.
    const then = coveredSiteIds(sites.map(s => (s.id === siteId ? { ...s, [mark]: true } : s)), plan, account, unlimited)
    return then.has(siteId) && keeps(before, then) ? { ok: true, change: 'set', counts: false } : { ok: false, reason: 'no-room' }
  }
  // A website that is marked but not covered (the plan is full of older ones) is simply unmarked: nothing is taken away.
  if (!now) return { ok: true, change: site?.[mark] === false ? 'same' : 'set', counts: false }
  const from = opts.monthly && !unlimited ? coverOpensOn(opts.lastChange, opts.now) : null
  return from ? { ok: false, reason: 'this-month', from } : { ok: true, change: 'set', counts: true }
}

/**
 * The websites that are marked for a plan and not covered by it: the plan was full of older ones (it was moved down
 * a size, or the account held more websites than it allows). When the customer takes a covered website off the
 * plan, these are unmarked with it, so the place that came free is theirs to give: without this the next oldest
 * would take it by itself, and with one change a month they could not put it right.
 */
export function heldBackSiteIds(account: CoverAccount, plan: CoverPlan, sites: readonly SiteCoverRow[], unlimited = false): string[] {
  if (!account.modules || !account[plan]) return []
  const mark = plan === 'scan' ? 'scan_covered' : 'content_covered'
  const covered = coveredSiteIds(sites, plan, account, unlimited)
  return sites.filter(s => s[mark] !== false && !covered.has(s.id)).map(s => s.id)
}

/**
 * Whether the tick of one person may be changed. The owner always has every plan and cannot be unticked. A person
 * can be ticked while the plan has a seat left; people can be changed at any time.
 * Refused: `not-held`, `owner`, `off` (the person is switched off: switch them on first), `no-seat`.
 */
export type SeatChange = { ok: true; change: 'set' | 'same' } | { ok: false; reason: 'not-held' | 'owner' | 'off' | 'no-seat' }
export function seatChange(account: CoverAccount, module: ModuleId, members: readonly SeatRow[], memberId: string, use: boolean, unlimited = false): SeatChange {
  if (!account.modules || !account[module]) return { ok: false, reason: 'not-held' }
  const mark = module === 'scan' ? 'use_scan' : module === 'content' ? 'use_content' : 'use_social'
  const member = members.find(m => m.id === memberId)
  if (member?.role === 'owner') return use ? { ok: true, change: 'same' } : { ok: false, reason: 'owner' }
  if (!use) return { ok: true, change: member?.[mark] === false ? 'same' : 'set' }
  if (member?.status === 'disabled') return { ok: false, reason: 'off' }
  const before = seatedMemberIds(members, module, account, unlimited)
  if (before.has(memberId)) return { ok: true, change: 'same' }
  // A seat left means one more person fits: ticking someone who joined earlier never takes another person's seat.
  const then = seatedMemberIds(members.map(m => (m.id === memberId ? { ...m, [mark]: true } : m)), module, account, unlimited)
  return then.has(memberId) && keeps(before, then) ? { ok: true, change: 'set' } : { ok: false, reason: 'no-seat' }
}
