import type { SupabaseClient } from '@supabase/supabase-js'
import { sizeOr, type BillingModel } from '../../../shared/utils/entitlements'
import { STANDING_COLUMNS, standingOf } from '../../utils/standing'
import { creditBalances } from '../credits.service'

/**
 * Whether a scan may call an AI model, and whether the account has actually paid.
 *
 * A running free trial may call AI: its one full scan asks the assistants and writes the full report, and its one
 * quick refresh writes the same short summary as a paid quick refresh. The report stays locked until they pay.
 * An ended plan may not. Read fresh from the subscription with the service client, so it cannot be talked around
 * by the browser and also holds for background jobs. Fails closed: if the subscription cannot be read, the answer is no.
 *
 * `paid` is separate from `allowed`. A trial may use AI on its scans, but other trial jobs (a website reading, a
 * review reply) are still recorded as trial cost, not as a paid plan.
 *
 * `plan` is the size of SEO & GEO Scan the account holds right now, which decides how big the scan's AI check is (see
 * AI_SCAN_LIMITS). It fails closed too: when it cannot be read, or the account does not hold the module, the scan
 * is the smallest size and may not call an AI model.
 */
export async function scanAiRule(accountId: string | null | undefined): Promise<{ allowed: boolean; paid: boolean; plan: PlanId }> {
  const none = { allowed: false, paid: false, plan: 'starter' as PlanId }
  if (!accountId) return none
  const { data, error } = await useAdminSupabase().from('subscriptions').select(STANDING_COLUMNS).eq('user_id', accountId).maybeSingle()
  if (error || !data) return none
  const s = standingOf(data)
  return { allowed: (s.paid || s.trial) && s.scan !== null, paid: s.paid, plan: sizeOr(s.scan) }
}

/** True only after the account has paid. Trial jobs that are not scans use this to record trial cost. */
export const scanMayUseAi = async (accountId: string | null | undefined): Promise<boolean> => (await scanAiRule(accountId)).paid

/** A failed scan only uses up an allowance if it already spent real money. */
const COUNTS_AS_USED = `or(status.neq.failed,cost_usd.gte.${FAILED_SCAN_COUNTS_AT})`

/**
 * What the account has used of its scan allowance. Counted from the `scans` table, so it cannot drift: the same
 * rows that record each scan's cost decide what is left.
 * Scans paid for with an extra credit (`paid_with = 'credit'`) are not counted: they came out of the wallet, so
 * they must not use up (or later block) the plan's own allowance.
 *
 * While trialing the account gets the trial allowance (1 full scan and 1 quick refresh) for the whole trial, and
 * those scans are counted from `paid_with = 'trial'`. A paid plan counts `paid_with = 'plan'` over the last 30 days,
 * so the scans run during the trial do not use up the paid allowance.
 *
 * A scan we gave back (`given_back_at`, set by scripts/give-scan-back.mjs when a fault of ours spoiled its report) is
 * not counted either. While the account's newest full scan is such a one, `givenBack` names its website, so the
 * dashboard can say sorry and offer the scan again. It is empty again as soon as a new full scan is started.
 *
 * `db` is the person's own client in a request, or the service client in background jobs (Autopilot).
 * `account.modules.scan` is the size of SEO & GEO Scan the account holds: the allowance follows it, and an account
 * that does not hold the module may not scan. A caller that has no modules to hand over (it read the row itself)
 * names that size as `plan`.
 *
 * Extra credits: any paid account spends the ones it holds (`canSpendCredits`). Only an account on one of the plans
 * sold before the modules can buy more (`canBuyCredits`): a module that is used up is moved up a size instead.
 */
export async function scanUsage(db: SupabaseClient, accountId: string, account: Pick<Account, 'access' | 'status'> & { plan?: PlanId | null; modules?: Pick<Account['modules'], 'scan'>; billingModel?: BillingModel }): Promise<ScanUsage> {
  const size = account.modules ? account.modules.scan : account.plan ?? null
  if (!hasFullAccess(account.access) || !size) return { allowed: false, prescan: false, main: null, lite: null, resetsAt: null, credits: noCredits(), canBuyCredits: false, canSpendCredits: false, givenBack: null }

  const prescan = account.status === 'trialing'
  const limits = prescan
    ? { full: TRIAL_QUOTA.full, lite: TRIAL_QUOTA.lite }
    : await isUnlimitedAccount(accountId)
      ? { full: UNLIMITED, lite: UNLIMITED }
      : { full: SCAN_QUOTAS[size].full, lite: SCAN_QUOTAS[size].lite }

  const since = new Date(Date.now() - QUOTA_WINDOW_DAYS * 86400_000).toISOString()
  let query = db.from('scans').select('level, created_at')
    .eq('user_id', accountId).in('level', ['full', 'lite']).or(COUNTS_AS_USED).is('given_back_at', null)
    .order('created_at', { ascending: true })
  // Trial scans stay on the trial purse for the whole trial. Paid scans use the rolling 30-day window.
  // 'plan' is included while trialing so a scan saved before trial scans had their own purse still counts.
  query = prescan ? query.in('paid_with', ['trial', 'plan']) : query.eq('paid_with', 'plan').gte('created_at', since)
  // The newest full scan that did not fail, whatever paid for it: is it one we gave back?
  const newestFull = db.from('scans').select('domain, given_back_at')
    .eq('user_id', accountId).eq('level', 'full').neq('status', 'failed')
    .order('created_at', { ascending: false }).limit(1)
  const [{ data, error }, credits, newest] = await Promise.all([query, creditBalances(db, accountId), newestFull])
  if (error) dbError(error, 'count scans')
  if (newest.error) dbError(newest.error, 'read the newest full scan')
  const givenBack = newest.data[0]?.given_back_at ? newest.data[0].domain as string : null

  const used = (level: string) => data.filter(s => s.level === level)
  const fullUsed = used('full')
  const liteUsed = used('lite')
  const main = { level: 'full' as const, used: fullUsed.length, limit: limits.full }
  const lite = { used: liteUsed.length, limit: limits.lite }

  // The oldest scan in a used-up allowance is the first to age out of the 30-day window. A trial allowance does not start again.
  const frees = (list: { created_at: string }[], limit: number) =>
    list.length >= limit && list[0] ? new Date(new Date(list[0].created_at).getTime() + QUOTA_WINDOW_DAYS * 86400_000).toISOString() : null
  const resetsAt = prescan ? null : [frees(fullUsed, limits.full), frees(liteUsed, limits.lite)].filter(Boolean).sort()[0] ?? null

  const canSpendCredits = canUseCredits(account.status, account.access)
  return { allowed: true, prescan, main, lite, resetsAt, credits, canBuyCredits: canSpendCredits && account.billingModel !== 'modules', canSpendCredits, givenBack }
}
