import { entitlementsOf, isModuleAccount, type EntitlementRow } from '../../../shared/utils/entitlements'
import { MODULE_PLANS_RELEASED, pickChargeAmount, pickOf, type ModulePick, type PickProblem } from '../../../shared/utils/modules'
import { chargeAmount, isPlanId, type BillingCycle } from '../../../shared/utils/plans'
import { MODULES_IN_DATABASE } from '../../utils/standing'
import type { DiscountCodeRow } from '../discounts.service'

/**
 * The rules about a pick of modules that real payments (./stripe.ts) and test-mode payments (./simulated.ts) share,
 * so the two can never refuse different things or say them differently.
 */

/**
 * Whether modules can be bought here and now: the database knows them, and either they are released to customers
 * or this is not the live website (see MODULE_PLANS_RELEASED). Until then a request for modules is refused like a
 * request from a page that is out of date, so nobody can buy them early with a request made by hand.
 */
export const modulesBuyable = (): boolean => MODULES_IN_DATABASE && (MODULE_PLANS_RELEASED || process.env.VERCEL_ENV !== 'production')

/** Why a pick cannot be bought, said to the customer. */
export function refusePick(problem: PickProblem): never {
  // One whole sentence each, so every one of them is found for the translations.
  if (problem === 'empty') throw createError({ statusCode: 400, message: 'Please pick SEO & GEO Scan, AI Content, or both.' })
  if (problem === 'social-needs-content') throw createError({ statusCode: 400, message: 'Social Publish comes with AI Content. Please add AI Content first.' })
  throw createError({ statusCode: 400, message: 'That plan is not on sale yet.' })
}

/**
 * A discount code on module prices only ever lowers the first payment (decided by the owner): a code made for
 * several months or for every payment is refused, with the reason.
 */
export function firstPaymentCodeOnly(code: DiscountCodeRow | null): void {
  if (code && code.duration !== 'once') throw createError({ statusCode: 409, message: 'This code cannot be used with these plans.' })
}

/** Said when a change is asked for that the account's kind of plan does not have (a page that was open since before a switch). */
export const wrongKindOfPlan = () => createError({ statusCode: 409, message: 'That change is not available for your plan. Please reload the page and try again.' })

/** Said when one of the plans sold before the modules is asked for: they are closed to new sign-ups. */
export const plansHaveChanged = () => createError({ statusCode: 400, message: 'Our plans have changed. Please reload the page and pick your plans again.' })

/** Extra credits are sold with the plans from before the modules only. A module that is used up is moved up a size. */
export const noCreditsWithModules = () => createError({ statusCode: 409, message: 'Extra credits are not sold with your plan. Move up a size to get more.' })

/** The modules an account holds, when it is sold in modules. Null on one of the old plans. */
export const heldPick = (row: EntitlementRow | null | undefined): ModulePick | null => (isModuleAccount(row) ? pickOf(entitlementsOf(row)) : null)

/** What an account is charged each time, in full, in cents: for its modules, or for its plan. */
export function fullChargeCents(row: EntitlementRow & { billing_cycle?: unknown }): number {
  const cycle: BillingCycle = row.billing_cycle === 'yearly' ? 'yearly' : 'monthly'
  const pick = heldPick(row)
  return (pick ? pickChargeAmount(pick, cycle) : chargeAmount(isPlanId(row.plan) ? row.plan : 'starter', cycle)) * 100
}
