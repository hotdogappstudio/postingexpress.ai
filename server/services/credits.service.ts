import type { SupabaseClient } from '@supabase/supabase-js'
import { recordHealth } from './health.service'
import { QUEUE_GIVE_UP_MS } from './scan/time'

/**
 * The wallet of extra credits (see CREDITS in plans.ts). Balances are only changed by the Postgres functions
 * `grant_credits`, `spend_credit` and `refund_credit`, which lock the wallet row, so concurrent requests cannot
 * spend one credit twice, and a refund can only happen once per scan or article. (A fourth, `grant_reward_credit`,
 * adds the one thank-you credit for a customer review: see giveReviewReward in reviews.ts.)
 *
 * `db` is the person's own client in a request (Row Level Security lets owners and team members read the
 * balance) or the service client in background jobs. Changes always use the service client.
 */

/** What the account holds right now. */
export async function creditBalances(db: SupabaseClient, accountId: string): Promise<CreditBalances> {
  const { data, error } = await db.from('credit_balances').select('kind, balance').eq('user_id', accountId)
  if (error) dbError(error, 'load credits')
  const out = noCredits()
  for (const row of data) if (isCreditKind(row.kind)) out[row.kind] = row.balance
  return out
}

/** Takes one credit for `ref` (a scan or article id). False when there is none left, so nothing may start. */
export async function spendCredit(accountId: string, kind: CreditKind, ref: string): Promise<boolean> {
  const { data, error } = await useAdminSupabase().rpc('spend_credit', { p_user: accountId, p_kind: kind, p_ref: ref })
  if (error) dbError(error, 'spend credit')
  return data === true
}

/** Gives the credit for `ref` back. Safe to call more than once: it only ever refunds a spent credit once. */
export async function refundCredit(accountId: string, kind: CreditKind, ref: string): Promise<boolean> {
  const { data, error } = await useAdminSupabase().rpc('refund_credit', { p_user: accountId, p_kind: kind, p_ref: ref })
  if (error) dbError(error, 'refund credit')
  return data === true
}

/** What a customer is told when buying more would fill the wallet past its limit: a whole sentence for each kind of credit. */
const WALLET_FULL: Record<CreditKind, string> = {
  scan_full: phrase('You can hold at most {max} full scans at a time. Use some first, then buy more.'),
  article: phrase('You can hold at most {max} AI articles at a time. Use some first, then buy more.')
}
export const walletFullError = (kind: CreditKind) => sayError(409, WALLET_FULL[kind], { max: CREDITS[kind].max })

/** Adds bought credits. Returns the new balance, or null when it would go over the most one account may hold. */
export async function grantCredits(accountId: string, kind: CreditKind, qty: number, amountCents: number): Promise<number | null> {
  const { data, error } = await useAdminSupabase().rpc('grant_credits', {
    p_user: accountId, p_kind: kind, p_qty: qty, p_max: CREDITS[kind].max, p_amount_cents: amountCents
  })
  if (error) dbError(error, 'grant credits')
  return typeof data === 'number' && data >= 0 ? data : null
}

/**
 * Adds credits for a paid Stripe Checkout session. `ref` is the session id, so the same payment is only ever credited once
 * even though both the webhook and the thank-you page try. `already` means it was credited before; `over` means the wallet
 * was too full (the customer paid, so support has to sort it out: see fulfil.ts).
 */
export async function grantPaidCredits(accountId: string, kind: CreditKind, qty: number, amountCents: number, ref: string): Promise<{ result: 'granted' | 'already' | 'over'; balance: number | null }> {
  const { data, error } = await useAdminSupabase().rpc('grant_credits', {
    p_user: accountId, p_kind: kind, p_qty: qty, p_max: CREDITS[kind].max, p_amount_cents: amountCents, p_ref: ref
  })
  if (error) dbError(error, 'grant paid credits')
  if (data === -2) return { result: 'already', balance: null }
  if (data === -1 || typeof data !== 'number') return { result: 'over', balance: null }
  return { result: 'granted', balance: data }
}

/** Takes credits back after a full refund. Returns how many were taken (some may already be spent). */
export async function reverseCredits(accountId: string, kind: CreditKind, qty: number, ref: string): Promise<number> {
  const { data, error } = await useAdminSupabase().rpc('reverse_credits', { p_user: accountId, p_kind: kind, p_qty: qty, p_ref: ref })
  if (error) dbError(error, 'reverse credits')
  return typeof data === 'number' ? data : 0
}

/**
 * Hourly safety net: a scan whose server died mid-way stays "running" forever unless somebody opens it (which is when
 * it would be marked as failed). Stop those here, whoever paid for them, so a credit comes back, the scan stops
 * showing as running, and staff see it in the health log even if the customer never looked again.
 * Returns how many were stopped.
 */
export async function releaseStuckScans(): Promise<number> {
  const db = useAdminSupabase()
  const cutoff = new Date(Date.now() - 20 * 60_000).toISOString()
  const { data, error } = await db.from('scans').select('id, status, stage, progress, created_at, started_at, queued_at').in('status', ['queued', 'running']).lt('created_at', cutoff)
  if (error) { console.warn('[scans] stuck scans', error.message); return 0 }
  let released = 0
  for (const scan of data) {
    // Waiting in line for a place (see scan/queue.ts) is not stuck, until it has waited far too long.
    const waiting = scan.status === 'queued' && scan.queued_at && !scan.started_at
    if (waiting && Date.now() - new Date(scan.created_at).getTime() < QUEUE_GIVE_UP_MS) continue
    // Given a place by the line: its 20 minutes count from then.
    if (scan.started_at && Date.now() - new Date(scan.started_at).getTime() < 20 * 60_000) continue
    // Only if it is still unfinished: a scan that ended in the meantime keeps its result.
    const { data: stopped } = await db.from('scans').update({ status: 'failed', error: 'This scan took too long and was stopped. Please run it again.' })
      .eq('id', scan.id).in('status', ['queued', 'running']).select('id')
    if (!stopped?.length) continue
    released++
    await recordHealth(scan.id, { cause: 'timeout', error: stuckScanText(scan) })
    await refundScanCreditIfCheap(scan.id)
  }
  return released
}

/** What the health log says about a scan that never finished. No error was ever caught, so this is all there is. */
export function stuckScanText(scan: { status: string; stage: string | null; progress: number | null; created_at: string; started_at: string | null }): string {
  const minutes = Math.round((Date.now() - new Date(scan.started_at ?? scan.created_at).getTime()) / 60_000)
  return scan.status === 'queued' || !scan.started_at
    ? `Never started: still waiting ${minutes} minutes after it was asked for. The server was stopped or restarted before the scan began.`
    : `Still running ${minutes} minutes after it started, at "${scan.stage ?? 'unknown step'}" (${scan.progress ?? 0}%). No error was caught, so the server stopped half-way: its time limit, or a restart.`
}

/**
 * A scan that failed without spending real money does not count as used, so a credit paid for it comes back.
 * This is the same rule the plan's allowance uses (see COUNTS_AS_USED in scan/quota.ts).
 */
export async function refundScanCreditIfCheap(scanId: string): Promise<void> {
  const db = useAdminSupabase()
  const { data } = await db.from('scans').select('user_id, status, paid_with, cost_usd').eq('id', scanId).maybeSingle()
  if (!data || data.paid_with !== 'credit' || data.status !== 'failed' || Number(data.cost_usd) >= FAILED_SCAN_COUNTS_AT) return
  await refundCredit(data.user_id, 'scan_full', scanId).catch(err => console.error('[credits] refund', (err as Error).message))
}