import type { SupabaseClient } from '@supabase/supabase-js'
import { entitlementsOf, isModuleAccount, isPaidPlan, isTrialPlan, type BillingModel, type EntitlementRow, type Entitlements } from '../../shared/utils/entitlements'
import type { Access, PlanStatus } from '../../shared/utils/plans'
import { accessFor, type SubscriptionRow } from './access'

/**
 * Where an account stands right now: what it may use (its modules and their sizes, see
 * shared/utils/entitlements.ts) and whether it is paying or in a running free trial.
 *
 * Every place on the server that asks "what may this account do?" gets its answer here, from the account's
 * `subscriptions` row. The places still read the row themselves, each with the client it already had (the person's
 * own in a request, the service client in a background job), but they select the same columns and none of them
 * works the answer out by itself.
 */

/**
 * Whether the database has the columns of the module plans (the migration of 9 February 2027, applied on
 * 29 December 2026 with the owner's go-ahead). Local and live share one database. Nothing may ask for a column
 * that does not exist (the whole question fails), which is why this switch was off until that day. It stays as the
 * one place to look when a database is set up from nothing. Whether customers can buy modules is another switch:
 * MODULE_PLANS_RELEASED in shared/utils/modules.ts.
 */
export const MODULES_IN_DATABASE: boolean = true
/**
 * Whether the database has what the switch offer needs (the migration of 12 February 2027: the column
 * `subscriptions.switch_notice_at` and the table `plan_switches`, applied on 29 December 2026 with the owner's
 * go-ahead). Local and live share one database. While it is false nobody can switch, the notice email cannot be
 * sent, and the switch page says the offer opens soon. It stays as the one place to look when a database is set up
 * from nothing. Whether customers can switch is another switch: MODULE_PLANS_RELEASED in shared/utils/modules.ts
 * (on the live website the offer is closed until then).
 */
export const SWITCH_IN_DATABASE: boolean = true
/**
 * Whether the database has the table of the plan survey (`plan_surveys`, the migration of 13 February 2027, applied
 * on 29 December 2026 with the owner's go-ahead). Local and live share one database. While it is false the survey
 * works for the visitor all the same (the suggestion is worked out in the browser), nothing is kept, and the admin's
 * Plan survey tab says why it is empty. It stays as the one place to look when a database is set up from nothing.
 */
export const SURVEY_IN_DATABASE: boolean = true
/**
 * Whether the database has the column that remembers the newest follow-up email of the switch offer
 * (`subscriptions.switch_reminded_at`, the migration of 15 February 2027, applied on 29 December 2026 with the
 * owner's go-ahead). Local and live share one database. While it is false no follow-up is sent: without the column
 * nothing could say which one an account has already had, and a customer would be written to twice. It stays as the
 * one place to look when a database is set up from nothing. Whether follow-ups really go out is another switch:
 * MODULE_PLANS_RELEASED in shared/utils/modules.ts (nobody has had the notice before the release).
 */
export const SWITCH_REMINDERS_IN_DATABASE: boolean = true
/**
 * Whether the database has the column that remembers the early announcement of the new plans
 * (`subscriptions.switch_announced_at`, the migration of 16 February 2027, applied on 30 December 2026 with the
 * owner's go-ahead). Local and live share one database. While it is false no announcement is sent: without the
 * column nothing could say who has already had it, and people would be written to twice. It stays as the one place
 * to look when a database is set up from nothing. When the announcement goes out is in shared/utils/planSwitch.ts
 * (planMailDue).
 */
export const SWITCH_ANNOUNCEMENT_IN_DATABASE: boolean = true
/**
 * Whether the database has the columns that remember when a website was last taken off a plan
 * (`subscriptions.scan_sites_changed_at` and `content_sites_changed_at`, the migration of 14 February 2027, applied
 * on 29 December 2026 with the owner's go-ahead). Local and live share one database. While it is false the server
 * never reads or writes them: the customer chooses the websites each plan works on all the same, and taking a
 * website off a plan is not limited to once a month (see coverChange in shared/utils/planCover.ts). It stays as the
 * one place to look when a database is set up from nothing.
 */
export const COVER_IN_DATABASE: boolean = true
/**
 * Whether the data of an account whose plan ended 90 days ago is really removed (the Cancellation Policy: "kept for
 * 90 days in case you come back, then deleted"; the rules are in shared/utils/dataRemoval.ts, the code in
 * server/services/dataRemoval.service.ts). A removal cannot be undone, and local and live share one database.
 * While it is false, removeAccountData and a real run of runDataRemoval stop at their first line and remove
 * nothing: only the list works (the admin's Subscriptions → Data removal, and a trial run of the job
 * account:dataRemove). No warning email goes out either: the email that tells a customer 14 days before their data
 * is removed is sent by the same run, behind this switch. Set it to true only when the owner has read that list and said yes, in plain words. It is
 * not the only thing between this code and a customer's data: the job is in no timer (neither vercel.json nor
 * server/api/cron/[task].get.ts names it), and no button anywhere starts it.
 */
export const DATA_REMOVAL_ON: boolean = false
/**
 * The column of `subscriptions` that says when the notice about the new plans went out, to add to a list of columns
 * (empty until it exists). To the type checker it is always there, like the module columns below.
 */
export const SWITCH_NOTICE_COLUMN = (SWITCH_IN_DATABASE ? ', switch_notice_at' : '') as ', switch_notice_at'
/** The column that says when the newest follow-up of the switch offer went out (empty until it exists). */
export const SWITCH_REMINDED_COLUMN = (SWITCH_REMINDERS_IN_DATABASE ? ', switch_reminded_at' : '') as ', switch_reminded_at'
/**
 * The columns of `subscriptions` that say when a covered website was last taken off each plan, to add to a list of
 * columns (empty until they exist: see COVER_IN_DATABASE). To the type checker they are always there.
 */
export const COVER_CHANGED_COLUMNS = (COVER_IN_DATABASE ? ', scan_sites_changed_at, content_sites_changed_at' : '') as ', scan_sites_changed_at, content_sites_changed_at'
const HELD = ', billing_model, scan_size, content_size, social_held' as const
const HELD_AND_BILLED = `${HELD}, pending_modules, monthly_price_cents` as const
/**
 * The module columns of `subscriptions`, to add to a list of columns (empty until they exist). To the type checker
 * they are always there, so the code that reads them is checked today; until the database has them a row simply
 * comes back without them, which reads as "one of the old plans".
 */
export const MODULE_COLUMNS = (MODULES_IN_DATABASE ? HELD : '') as typeof HELD
/** The same with the change that waits for the renewal and the price paid. */
export const MODULE_BILLING_COLUMNS = (MODULES_IN_DATABASE ? HELD_AND_BILLED : '') as typeof HELD_AND_BILLED
/** Leaves the module columns out of a row that is about to be written, until they exist. */
export const moduleValues = <T extends Record<string, unknown>>(values: T): Partial<T> => (MODULES_IN_DATABASE ? values : {})

/** The columns of `subscriptions` the answer is made from. */
export const STANDING_COLUMNS = `plan, status, current_period_end, grace_until${MODULE_COLUMNS}` as const

export interface Standing extends Entitlements {
  /** Sold as one plan (the plans from before the modules) or in modules. */
  billingModel: BillingModel
  status: PlanStatus
  access: Access
  graceEndsAt: string | null
  /** A running paid plan, or one in its days of grace after a failed payment. */
  paid: boolean
  /** A running free trial. */
  trial: boolean
}

/** The standing written on a `subscriptions` row. No row, or a row that says nothing: no plan, and the smallest size. */
export function standingOf(row: Partial<SubscriptionRow> | null | undefined, now = Date.now()): Standing {
  const status = (row?.status ?? 'free') as PlanStatus
  const { access, graceEndsAt } = accessFor((row ?? null) as SubscriptionRow | null, now)
  return { ...entitlementsOf(row), billingModel: isModuleAccount(row as EntitlementRow | null | undefined) ? 'modules' : 'plan', status, access, graceEndsAt, paid: isPaidPlan(status, access), trial: isTrialPlan(status, access) }
}

/**
 * Reads the account's standing with the client handed over. `error` is what the database said when the row could
 * not be read: the caller decides what that means (most refuse; a few fall back to "no plan").
 */
export async function readStanding(db: SupabaseClient, accountId: string): Promise<{ standing: Standing; error: { message: string } | null }> {
  const { data, error } = await db.from('subscriptions').select(STANDING_COLUMNS).eq('user_id', accountId).maybeSingle()
  return { standing: standingOf(error ? null : data as SubscriptionRow | null), error }
}
