import { largestSize } from '../../../shared/utils/entitlements'
import { pickName, pickShrinks } from '../../../shared/utils/modules'
import { getAccount, getMe } from '../../services/account.service'
import { useBilling } from '../../services/billing'
import { emailOnboardingIfDue } from '../../services/billing/fulfil'
import { assertFitsPlan } from '../../services/team.service'

// "Change my plans" for an account that is sold in modules: add a module or move one up a size (starts at once,
// charged for the days left), remove a module (at the renewal), or move between monthly and yearly. Asking for what
// the account holds drops a change that was waiting. See changeModules in server/services/billing.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'billing.plan')
  rateLimit(event, 'billing', 10, 10 * 60_000)
  const { modules, cycle } = await validateBody(event, changeModulesSchema)
  const before = await getAccount(event, ws)
  // A smaller size is set by staff, after the customer has taken websites and people off the module (see the admin
  // area). During the free trial nothing was paid yet, so any size can be picked.
  if (before.billingModel === 'modules' && before.status !== 'trialing' && pickShrinks({ scan: before.modules.scan, content: before.modules.content, social: before.modules.social !== null }, modules)) {
    throw createError({ statusCode: 409, message: 'To move to a smaller size, please write to support@postingexpress.ai. We will set it to start at your next renewal.' })
  }
  // The account can have as many websites and people as its largest module allows.
  if (modules.scan || modules.content) await assertFitsPlan(event, ws.accountId, largestSize([modules.scan, modules.content]))
  const change = await useBilling().changeModules(ws.accountId, modules, cycle)
  const name = pickName(modules)
  if (change === 'renewal') await logActivity(event, ws, 'plan.change_later', `Set the plans to change to ${name} at the next renewal`)
  else if (change === 'kept') await logActivity(event, ws, 'plan.keep', `Kept ${name}: the change that was waiting for the renewal was dropped`)
  else await logActivity(event, ws, 'plan.change', `Changed the plans to ${name}, billed ${cycle}`)
  // Moved up to the Accelerate size: the onboarding specialist's introduction goes out, once per account.
  if (change === 'now') await emailOnboardingIfDue(ws.accountId).catch(err => console.error('[billing] onboarding email failed:', (err as Error).message))
  return getMe(event, ws.user)
})
