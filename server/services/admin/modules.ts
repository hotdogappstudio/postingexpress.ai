import type { H3Event } from 'h3'
import { modulesHeld, readModuleGroups, type ModuleAccountRow, type ModuleGroup } from '../../../shared/utils/moduleStats'
import { comingPick, pickName } from '../../../shared/utils/modules'
import { MOMENTUM_AHEAD_DAYS, TRIAL_ENDING_DAYS } from '../../../shared/utils/subscriptionStats'
import { MODULES_IN_DATABASE, MODULE_BILLING_COLUMNS } from '../../utils/standing'

/**
 * What the admin area reads about accounts sold in modules (see shared/utils/moduleStats.ts for the rules).
 * An account on a plan sold before the modules never shows up in anything here.
 */

/**
 * The module accounts as the database counted them (admin_module_stats, in the `module_stats` migration). Until
 * that migration is on the database the function does not exist: the answer is then nobody, and every admin figure
 * stays what it was before (a module account is counted by the list price of its largest size).
 */
export async function moduleGroups(event: H3Event | undefined): Promise<ModuleGroup[]> {
  if (!MODULES_IN_DATABASE) return []
  const { data, error } = await useAdminSupabase(event).rpc('admin_module_stats', { p_ahead_days: MOMENTUM_AHEAD_DAYS, p_soon_days: TRIAL_ENDING_DAYS })
  if (error) {
    // PGRST202: the database has no such function (yet). Anything else is a real fault.
    if (error.code === 'PGRST202') return []
    throw new Error(`admin_module_stats: ${error.message}`)
  }
  return readModuleGroups(data)
}

/** The `subscriptions` columns that say what a module account holds, pays, and has waiting for its renewal. */
export const MODULE_ACCOUNT_COLUMNS = `plan, status, billing_cycle, cancel_at_period_end, pending_from${MODULE_BILLING_COLUMNS}` as const

/**
 * The module accounts among the accounts given, by account id. The admin lists come from Postgres functions that do
 * not know the module columns, so they are read here for the rows a page shows.
 */
export async function moduleRowsOf(event: H3Event | undefined, ids: readonly string[]): Promise<Map<string, ModuleAccountRow>> {
  const out = new Map<string, ModuleAccountRow>()
  if (!MODULES_IN_DATABASE || !ids.length) return out
  const unique = [...new Set(ids)]
  // A long list (an export) is asked for in pieces: the ids travel in the address of the request.
  for (let i = 0; i < unique.length; i += 150) {
    const { data, error } = await useAdminSupabase(event).from('subscriptions')
      .select(`user_id, ${MODULE_ACCOUNT_COLUMNS}`).in('user_id', unique.slice(i, i + 150)).eq('billing_model', 'modules')
    if (error) throw new Error(`load module accounts: ${error.message}`)
    for (const row of (data ?? []) as unknown as (ModuleAccountRow & { user_id: string })[]) out.set(row.user_id, row)
  }
  return out
}

/** What a module account holds, by name, and what it will hold from its renewal (null: nothing is waiting). */
export function moduleNames(row: ModuleAccountRow | null | undefined): { modules: string | null; pendingModules: string | null } {
  const pick = modulesHeld(row)
  if (!pick) return { modules: null, pendingModules: null }
  const coming = comingPick(row)
  return { modules: pickName(pick), pendingModules: coming ? pickName(coming) : null }
}
