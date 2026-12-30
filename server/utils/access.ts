import type { H3Event } from 'h3'

// Renewals run hourly, so a plan that reached its period end in the last couple of hours
// is still being renewed rather than lapsed.
const RENEWAL_WINDOW_MS = 2 * 3600_000

export interface SubscriptionRow {
  plan: string | null
  status: PlanStatus | null
  current_period_end: string | null
  grace_until: string | null
}

export function accessFor(sub: SubscriptionRow | null, now = Date.now()): { access: Access; graceEndsAt: string | null } {
  const status = sub?.status ?? 'free'
  const periodEnd = sub?.current_period_end ? new Date(sub.current_period_end).getTime() : 0
  const graceEnd = sub?.grace_until ? new Date(sub.grace_until).getTime() : 0

  if ((status === 'trialing' || status === 'active') && periodEnd + RENEWAL_WINDOW_MS > now) return { access: 'full', graceEndsAt: null }
  if (status === 'past_due' && graceEnd > now) return { access: 'grace', graceEndsAt: sub!.grace_until }
  if (status === 'free') return { access: 'free', graceEndsAt: null }
  return { access: 'expired', graceEndsAt: null }
}

/** Whether an account may use its dashboard: a running trial or paid plan (or one in its grace period), or an unlimited account. */
export function planAllowsDashboard(sub: SubscriptionRow | null, unlimited: boolean, now = Date.now()): boolean {
  return unlimited || hasFullAccess(accessFor(sub, now).access)
}

/**
 * The server's half of the rule that nobody reaches the dashboard without a 7-day free trial or a paid plan (the
 * browser's half is middleware/auth.ts). Called by everything that sets a website up: adding it, connecting Google
 * or a blog, its location and brief. Read fresh with the service client, and fails closed.
 */
export async function requirePlan(event: H3Event, ws: { accountId: string }): Promise<void> {
  const { data, error } = await useAdminSupabase(event).from('subscriptions')
    .select('plan, status, current_period_end, grace_until').eq('user_id', ws.accountId).maybeSingle()
  if (error) dbError(error, 'load subscription')
  if (planAllowsDashboard(data as SubscriptionRow | null, await isUnlimitedAccount(ws.accountId, event))) return
  throw createError({ statusCode: 402, message: 'Start your 7-day free trial to use your dashboard.' })
}
