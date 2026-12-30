import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import { coveredSiteIds, type ModuleId, type SeatRow, type SiteCoverRow } from '../../shared/utils/entitlements'
import { MODULES } from '../../shared/utils/modules'
import {
  coverChange, coverMonth, hasSeat, heldBackSiteIds, memberSeats, planWorksOn, seatChange, siteCovers, siteRoom, seatRoom,
  type CoverAccount, type CoverPlan, type PlanRoom, type PlanSeats, type SiteCover
} from '../../shared/utils/planCover'
import { ACTION_RESET_DATE_TAG, PLANS, actionResetText } from '../../shared/utils/plans'
import type { SubscriptionRow } from '../utils/access'
import { moduleNotHeld, noSeat, siteNotCovered } from '../utils/moduleRefusal'
import { COVER_CHANGED_COLUMNS, COVER_IN_DATABASE, STANDING_COLUMNS, standingOf, type Standing } from '../utils/standing'
import type { Workspace } from '../utils/workspace'

/**
 * Websites and people are counted per plan (the rules: shared/utils/planCover.ts). This file is where the server
 * asks them: it stops a request a plan does not cover, tells the automatic jobs which websites to leave alone, and
 * saves the customer's choice of websites.
 *
 * Only an account sold in modules is ever stopped here. For an account on one of the plans sold before the modules
 * every question below is answered from its `subscriptions` row alone, with "yes, as before".
 */

const SITE_COLUMNS = 'id, domain, created_at, scan_covered, content_covered'
const MEMBER_COLUMNS = 'id, user_id, role, status, created_at, use_scan, use_content, use_social'
// When a covered website was last taken off each plan is read only once the database has the columns (the migration
// of 14 February 2027: see COVER_CHANGED_COLUMNS in standing.ts).
const CHANGED_COLUMN: Record<CoverPlan, 'scan_sites_changed_at' | 'content_sites_changed_at'> = { scan: 'scan_sites_changed_at', content: 'content_sites_changed_at' }

export interface CoverSite extends SiteCoverRow { domain: string }
export interface CoverMember extends SeatRow { user_id: string | null }

/** What the rules need of one account. On a plan sold before the modules the websites and people are not read. */
export interface AccountCover {
  account: CoverAccount
  /** A testing account with no limits (see unlimited.ts): every marked website and every ticked person counts. */
  unlimited: boolean
  sites: CoverSite[]
  members: CoverMember[]
  /** When a covered website was last taken off each plan. Always null until COVER_IN_DATABASE is on. */
  changedAt: Record<CoverPlan, string | null>
}

/** Reads it with the server's own access (the team is not readable with a person's). `people`: the team is needed too. */
export async function loadCover(db: SupabaseClient, accountId: string, opts: { event?: H3Event; people?: boolean } = {}): Promise<AccountCover> {
  const { data: sub, error } = await db.from('subscriptions').select(`${STANDING_COLUMNS}${COVER_CHANGED_COLUMNS}`).eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load plan')
  const standing = standingOf(sub as SubscriptionRow | null)
  const account: CoverAccount = { scan: standing.scan, content: standing.content, social: standing.social, account: standing.account, modules: standing.billingModel === 'modules' }
  const changedAt = { scan: (COVER_IN_DATABASE && sub?.scan_sites_changed_at) || null, content: (COVER_IN_DATABASE && sub?.content_sites_changed_at) || null }
  if (!account.modules) return { account, unlimited: false, sites: [], members: [], changedAt }
  const [sites, members, unlimited] = await Promise.all([
    db.from('sites').select(SITE_COLUMNS).eq('user_id', accountId),
    opts.people ? db.from('account_members').select(MEMBER_COLUMNS).eq('account_id', accountId) : null,
    isUnlimitedAccount(accountId, opts.event)
  ])
  if (sites.error) dbError(sites.error, 'load websites')
  if (members?.error) dbError(members.error, 'load team')
  return { account, unlimited, sites: (sites.data ?? []) as unknown as CoverSite[], members: (members?.data ?? []) as unknown as CoverMember[], changedAt }
}

// ---------- A request ----------

/**
 * Stops a request that belongs to one plan when that plan does not cover it, on an account sold in modules:
 * - the signed-in person has no seat in the plan (the owner always has one): see noSeat,
 * - the plan does not work on the website the request is about: see siteNotCovered.
 * Each with one sentence, the one the lock card of the page means.
 *
 * `site`: the website the request is about, by id or by address. Left out for a request about no one website.
 * The person is the one the request was let in as (requireMember keeps them on the request). A call with no person
 * on the request (a job, staff working on a customer's account) is only held to the website.
 *
 * It says nothing when the account does not hold the plan at all: that is refused, by name, where the plan's own
 * work is checked (moduleNotHeld). Reading what already exists never comes here: an old report and an article that
 * was already written stay readable.
 */
export async function requirePlanUse(event: H3Event, accountId: string, module: ModuleId, site?: { id?: string | null; domain?: string | null } | null): Promise<void> {
  const ws = event.context?.workspace as Workspace | undefined
  const person = ws && ws.accountId === accountId && !ws.isOwner ? ws : null
  const cover = await loadCover(useAdminSupabase(event), accountId, { event, people: !!person })
  if (!cover.account.modules || !cover.account[module]) return
  if (person) {
    const seat = cover.members.find(m => m.user_id === person.user.id)
    if (seat && !hasSeat(seat.id, cover.account, module, cover.members, cover.unlimited)) throw noSeat(module)
  }
  if (!site) return
  const row = cover.sites.find(s => (site.id ? s.id === site.id : s.domain === site.domain))
  // A website that is not the account's is for the caller to refuse (404), in its own words.
  if (row && !planWorksOn(row.id, cover.account, module, cover.sites, cover.unlimited)) throw siteNotCovered(module, row.domain)
}

// ---------- The automatic jobs ----------

/** How many account ids one question to the database names at most, so its address stays short. */
const IDS_PER_QUESTION = 100

/**
 * For a job that works through the websites of many accounts: the ids of the websites of these accounts that
 * `module` does not work on, so the job skips them. Only websites of accounts that are sold in modules and hold
 * the module are ever in it. (Whether an account holds the module, and pays for it, is the job's own question, as
 * it was before websites were counted per plan.)
 */
export async function sitesNotCovered(db: SupabaseClient, accountIds: readonly string[], module: ModuleId, now = Date.now()): Promise<Set<string>> {
  const standings = new Map<string, Standing>()
  const ids = [...new Set(accountIds)]
  for (let i = 0; i < ids.length; i += IDS_PER_QUESTION) {
    const { data: subs, error } = await db.from('subscriptions').select(`user_id, ${STANDING_COLUMNS}`).in('user_id', ids.slice(i, i + IDS_PER_QUESTION))
    if (error) throw new Error(`plans: ${error.message}`)
    for (const sub of subs ?? []) standings.set(sub.user_id as string, standingOf(sub as SubscriptionRow, now))
  }
  return sitesNotCoveredOf(db, standings, module)
}

/**
 * The same for a job that has already read where its accounts stand. The websites are only read for the accounts
 * sold in modules: a job that meets none of them asks the database nothing more.
 */
export async function sitesNotCoveredOf(db: SupabaseClient, standings: ReadonlyMap<string, Standing>, module: ModuleId): Promise<Set<string>> {
  const out = new Set<string>()
  const inModules = [...standings].filter(([, standing]) => standing.billingModel === 'modules' && standing[module] !== null)
  for (let i = 0; i < inModules.length; i += IDS_PER_QUESTION) {
    const group = inModules.slice(i, i + IDS_PER_QUESTION)
    const { data: sites, error } = await db.from('sites').select(`user_id, ${SITE_COLUMNS}`).in('user_id', group.map(([accountId]) => accountId))
    if (error) throw new Error(`websites: ${error.message}`)
    for (const [accountId, standing] of group) {
      const mine = ((sites ?? []) as unknown as (CoverSite & { user_id: string })[]).filter(s => s.user_id === accountId)
      const covered = coveredSiteIds(mine, module, standing, await isUnlimitedAccount(accountId))
      for (const s of mine) if (!covered.has(s.id)) out.add(s.id)
    }
  }
  return out
}

// ---------- What a page is told ----------

/**
 * What getMe adds for an account sold in modules: which plans work on each website, and which plans this person
 * may use. (An account on a plan sold before the modules is never asked: every plan, every website, everyone.)
 */
export async function coverView(event: H3Event, ws: Workspace): Promise<{ sites: Map<string, SiteCover>; seats: PlanSeats }> {
  const cover = await loadCover(useAdminSupabase(event), ws.accountId, { event, people: !ws.isOwner })
  const seat = ws.isOwner ? null : cover.members.find(m => m.user_id === ws.user.id)
  // The owner has a seat in every plan the account holds; a plan it does not hold is locked as "not part of your plan".
  const held: PlanSeats = { scan: cover.account.scan !== null, content: cover.account.content !== null, social: cover.account.social !== null }
  return {
    sites: siteCovers(cover.account, cover.sites, cover.unlimited),
    seats: seat ? memberSeats(cover.account, cover.members, cover.unlimited).get(seat.id)! : held
  }
}

// ---------- Choosing the websites of a plan ----------

/**
 * Puts one website on a plan or takes it off, as the customer ticked it on Plan & billing (the rule: coverChange).
 * Ticking is always allowed while the plan has room. Taking a covered website off is allowed once in each allowance
 * month for each plan, once the database remembers when (COVER_IN_DATABASE); until then it is not limited.
 */
export async function setSiteCover(event: H3Event, ws: Workspace, siteId: string, plan: CoverPlan, covered: boolean): Promise<void> {
  const db = useAdminSupabase(event)
  const cover = await loadCover(db, ws.accountId, { event })
  if (!cover.account.modules) throw createError({ statusCode: 409, message: 'That change is not available for your plan. Please reload the page and try again.' })
  const site = cover.sites.find(s => s.id === siteId)
  if (!site) throw createError({ statusCode: 404, message: 'Website not found.' })
  const name = MODULES[plan].name
  const answer = coverChange(cover.account, plan, cover.sites, siteId, covered, { lastChange: cover.changedAt[plan], unlimited: cover.unlimited, monthly: COVER_IN_DATABASE })
  if (!answer.ok) {
    if (answer.reason === 'not-held') throw moduleNotHeld(plan, 409)
    if (answer.reason === 'this-month') {
      const language = requestUiLanguage(event)
      const date = actionResetText(coverMonth(), language === UI_LANGUAGE_DEFAULT ? ACTION_RESET_DATE_TAG : uiLanguageTag(language))
      throw sayError(409, 'You already took a website off {plan} this month. You can take another one off from {date}.', { plan: name, date })
    }
    const limit = siteRoom(cover.account, plan, cover.sites)!.limit
    throw limit > 1
      ? sayError(409, '{plan} works on {limit} websites in your plan, and all of them are chosen. Untick another website first, or move up a size.', { plan: name, limit })
      : sayError(409, '{plan} works on {limit} website in your plan, and it is chosen. Untick that website first, or move up a size.', { plan: name, limit })
  }
  if (answer.change === 'same') return
  // Taking a covered website off: the websites the plan was too small for are unmarked with it, so the place that
  // came free goes to the website the customer ticks next, not to the next oldest by itself (see heldBackSiteIds).
  const ids = answer.counts ? [siteId, ...heldBackSiteIds(cover.account, plan, cover.sites, cover.unlimited)] : [siteId]
  const { error } = await db.from('sites').update(plan === 'scan' ? { scan_covered: covered } : { content_covered: covered }).in('id', ids).eq('user_id', ws.accountId)
  if (error) dbError(error, 'save website choice')
  if (answer.counts && COVER_IN_DATABASE) {
    const { error: stampError } = await db.from('subscriptions').update({ [CHANGED_COLUMN[plan]]: new Date().toISOString() }).eq('user_id', ws.accountId)
    if (stampError) dbError(stampError, 'save website choice')
  }
  await logActivity(event, ws, 'plan.websites', covered ? `Put ${site.domain} on ${name}` : `Took ${site.domain} off ${name}`)
}

// ---------- Choosing the people of a plan ----------

/** The sentence for a plan that has no seat left. */
export function noSeatLeft(account: CoverAccount, module: ModuleId, members: readonly SeatRow[]) {
  const limit = seatRoom(account, module, members)?.limit ?? PLANS[account.account].seatLimit
  return limit > 1
    ? sayError(409, '{plan} has {limit} seats in your plan, and all of them are taken. Untick another person first, or move up a size.', { plan: MODULES[module].name, limit })
    : sayError(409, '{plan} has {limit} seat in your plan, and the account owner has it. Move up a size to give more people a seat.', { plan: MODULES[module].name, limit })
}

/**
 * The ticks to write for one person, as the owner set them on the team page (the rule: seatChange). Returns only
 * what changes. People can be changed at any time; a plan's seats are never more than its size has.
 */
export function seatPatch(cover: AccountCover, memberId: string, use: Partial<Record<ModuleId, boolean>>): { use_scan?: boolean; use_content?: boolean; use_social?: boolean } {
  const patch: { use_scan?: boolean; use_content?: boolean; use_social?: boolean } = {}
  let members = cover.members as SeatRow[]
  for (const module of ['scan', 'content', 'social'] as const) {
    const want = use[module]
    if (want === undefined) continue
    const answer = seatChange(cover.account, module, members, memberId, want, cover.unlimited)
    if (!answer.ok) {
      if (answer.reason === 'not-held') throw moduleNotHeld(module, 409)
      if (answer.reason === 'owner') throw sayError(403, 'The account owner always has a seat in every plan.')
      if (answer.reason === 'off') throw sayError(409, 'This person is turned off. Turn them on first, then give them a seat.')
      throw noSeatLeft(cover.account, module, members)
    }
    if (answer.change === 'same') continue
    const mark = module === 'scan' ? 'use_scan' : module === 'content' ? 'use_content' : 'use_social'
    patch[mark] = want
    members = members.map(m => (m.id === memberId ? { ...m, [mark]: want } : m))
  }
  return patch
}

/**
 * How many websites each plan works on and how many people use it, against what its size allows. Null for a plan
 * not held. A testing account with no limits is shown the same number as its websites and seats in all (UNLIMITED).
 */
export function planRooms(cover: AccountCover): { sites: Record<CoverPlan, PlanRoom | null>; seats: Record<ModuleId, PlanRoom | null> } {
  const open = (room: PlanRoom | null) => (room && cover.unlimited ? { ...room, limit: UNLIMITED } : room)
  return {
    sites: { scan: open(siteRoom(cover.account, 'scan', cover.sites, cover.unlimited)), content: open(siteRoom(cover.account, 'content', cover.sites, cover.unlimited)) },
    seats: {
      scan: open(seatRoom(cover.account, 'scan', cover.members, cover.unlimited)),
      content: open(seatRoom(cover.account, 'content', cover.members, cover.unlimited)),
      social: open(seatRoom(cover.account, 'social', cover.members, cover.unlimited))
    }
  }
}
