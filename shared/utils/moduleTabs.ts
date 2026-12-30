import type { ModuleId } from './entitlements'
import { MODULES, moduleOnSale } from './modules'
import { fillPhrase, phrase, type Say } from './phrases'
import { coverPlanOf, type PlanSeats, type SiteCover } from './planCover'
import type { PlanId } from './plans'

/**
 * Which tabs of the dashboard an account can open with the modules it holds, and what it is told about a module it
 * does not hold. A tab of a module the customer does not have stays in the menu with a lock; its page shows what
 * the tab does, the price and an "Add" button (components/dash/ModuleLocked.vue).
 *
 * Each tab names the modules that open it in app/utils/dashboard.ts (`modules`): holding one of them is enough. A
 * tab that names none is open to everyone (Integrations, Settings, and the tabs that are still "Coming soon").
 *
 * An account on one of the plans sold before the modules holds every module, so nothing here ever locks anything
 * for it.
 */

/** The modules an account holds, each with its size: `Account.modules`. Null is a module it does not hold. */
export type HeldModules = Record<ModuleId, PlanId | null>

/**
 * Whether a tab is locked for an account. Null when it is open; otherwise the module to offer: the first of the
 * tab's modules that can be bought today.
 */
export function tabLock(opens: readonly ModuleId[] | null | undefined, held: HeldModules | null | undefined): ModuleId | null {
  if (!opens?.length || !held) return null
  if (opens.some(m => held[m] !== null)) return null
  return opens.find(moduleOnSale) ?? opens[0]!
}

/**
 * The one module a page that belongs to both SEO & GEO Scan and AI Content (Home) offers in a small card: the one
 * of the two the account does not hold. Null when it holds both.
 */
export const moduleToOffer = (held: HeldModules | null | undefined): 'scan' | 'content' | null =>
  !held ? null : (['scan', 'content'] as const).find(m => held[m] === null) ?? null

/** The lowest price of a module: its smallest size, per month when the year is paid at once. The lock card's "From". */
export const moduleFromPrice = (module: ModuleId): number => Math.min(...Object.values(MODULES[module].yearly))

/**
 * What a customer is told when something needs a module the account does not hold. The server refuses with it and
 * the lock card says the same, so both mean one thing. A module that is not sold yet is not offered.
 */
export const moduleNotHeldMessage = (module: ModuleId, say: Say = fillPhrase): string =>
  moduleOnSale(module)
    ? say(phrase('{module} is not part of your plan. Add it in Plan & billing.'), { module: MODULES[module].name })
    : say(phrase('{module} is not part of your plan, and it is not on sale yet.'), { module: MODULES[module].name })

// ---------- A plan the account holds, but not on this website or not for this person ----------
// Websites and people are counted per plan (see planCover.ts). Only an account sold in modules can meet these.

/**
 * Why something of a plan cannot be used: the account does not hold it ('module'), it does not work on the website
 * being looked at ('site'), or the person has no seat in it ('seat'). The lock card draws all three.
 */
export type LockReason = 'module' | 'site' | 'seat'

/**
 * Why `module` cannot be used by this person on this website, or null when it can.
 * `seats`: the plans the person may use (`Me.member.seats`). `cover`: the plans that work on the website being
 * looked at (`Site.cover`). Either left out (no website chosen yet, an answer read before they existed) holds
 * nothing back.
 */
export function moduleLockWhy(module: ModuleId, held: HeldModules | null | undefined, seats?: PlanSeats | null, cover?: SiteCover | null): LockReason | null {
  if (!held) return null
  if (held[module] === null) return 'module'
  if (seats && !seats[module]) return 'seat'
  if (cover && !cover[coverPlanOf(module)]) return 'site'
  return null
}

/**
 * Whether a tab is locked for this person on this website, and why. A tab that two plans open (Home) is open while
 * one of them can be used. Null when it is open; otherwise the plan the lock card speaks of and the reason: the
 * plan to offer when none is held (see tabLock), else the first of the tab's plans the account holds.
 */
export function tabLockWhy(opens: readonly ModuleId[] | null | undefined, held: HeldModules | null | undefined, seats?: PlanSeats | null, cover?: SiteCover | null): { module: ModuleId; reason: LockReason } | null {
  const missing = tabLock(opens, held)
  if (missing) return { module: missing, reason: 'module' }
  if (!opens?.length || !held) return null
  const mine = opens.filter(m => held[m] !== null)
  if (mine.some(m => moduleLockWhy(m, held, seats, cover) === null)) return null
  return { module: mine[0]!, reason: moduleLockWhy(mine[0]!, held, seats, cover)! }
}

/**
 * What a customer is told when a plan the account holds does not work on a website. The server refuses with it and
 * the lock card says the same, so both mean one thing.
 */
export const siteNotCoveredMessage = (module: ModuleId, domain: string, say: Say = fillPhrase): string =>
  say(phrase('{module} does not work on {domain} in your plan. Choose the websites it works on in Plan & billing, or move up a size.'), { module: MODULES[module].name, domain })

/** What a person is told when the account holds a plan and they have no seat in it. */
export const noSeatMessage = (module: ModuleId, say: Say = fillPhrase): string =>
  say(phrase('You do not have a seat for {module}. Ask the account owner to give you a seat.'), { module: MODULES[module].name })
