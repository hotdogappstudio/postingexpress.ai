import { getMe } from '../../services/account.service'
import { useBilling } from '../../services/billing'
import { emailOnboardingIfDue } from '../../services/billing/fulfil'
import { assertFitsPlan } from '../../services/team.service'

// Moves a running plan to another plan or billing cycle. A smaller plan on the same cycle waits for the renewal, and
// asking for the plan the account is on drops a change that was waiting (see planChangeWaits in shared/utils/plans.ts).
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'billing.plan')
  rateLimit(event, 'billing', 10, 10 * 60_000)
  const { plan, cycle } = await validateBody(event, changePlanSchema)
  await assertFitsPlan(event, ws.accountId, plan)
  const change = await useBilling().changePlan(ws.accountId, plan, cycle)
  const name = PLANS[plan].name
  if (change === 'renewal') await logActivity(event, ws, 'plan.change_later', `Set the plan to change to ${name} at the next renewal`)
  else if (change === 'kept') await logActivity(event, ws, 'plan.keep', `Kept the ${name} plan: the change that was waiting for the renewal was dropped`)
  else await logActivity(event, ws, 'plan.change', `Changed the plan to ${name}, billed ${cycle}`)
  // Moved up to a plan with an onboarding specialist: his introduction goes out, once per account. With Stripe it has
  // already gone out by now (fulfil.ts), and this does nothing. It never stops the change of plan.
  if (change === 'now') await emailOnboardingIfDue(ws.accountId).catch(err => console.error('[billing] onboarding email failed:', (err as Error).message))
  return getMe(event, ws.user)
})
