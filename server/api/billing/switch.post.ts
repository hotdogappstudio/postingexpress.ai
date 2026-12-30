import { largestSize } from '../../../shared/utils/entitlements'
import { getMe } from '../../services/account.service'
import { emailOnboardingIfDue } from '../../services/billing/fulfil'
import { switchToModules } from '../../services/billing/switch'
import { assertFitsPlan } from '../../services/team.service'

// "Switch and pay": moves an account from one of the plans sold before the modules to the modules it picked, on the
// terms it ticked. The new plans are charged first, then the unused part of the old payment is refunded (see
// switchToModules in server/services/billing/switch.ts). A switch cannot be undone.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'billing.plan')
  rateLimit(event, 'billing', 10, 10 * 60_000)
  const { modules, cycle, termsVersion, chargeCents, refundCents } = await validateBody(event, planSwitchSchema)
  // The account can have as many websites and people as its largest module allows: checked before any money moves.
  if (modules.scan || modules.content) await assertFitsPlan(event, ws.accountId, largestSize([modules.scan, modules.content]))
  const result = await switchToModules(event, ws, { modules, cycle, termsVersion, chargeCents, refundCents })
  // The Accelerate size comes with the onboarding specialist: his introduction goes out once per account.
  await emailOnboardingIfDue(ws.accountId).catch(err => console.error('[billing] onboarding email failed:', (err as Error).message))
  return { result, me: await getMe(event, ws.user) }
})
