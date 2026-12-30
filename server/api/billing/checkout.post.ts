import { createPlanCheckout } from '../../services/billing/stripe'
import { linkPlanSurvey } from '../../services/planSurvey.service'

// Starts a plan on Stripe's own secure page (7-day free trial the first time). Returns the page's address to go to.
export default defineEventHandler(async (event): Promise<{ url: string }> => {
  if (!stripeEnabled()) throw createError({ statusCode: 400, message: 'Card payments are in test mode right now.' })
  const ws = await requireMember(event, 'billing.plan')
  rateLimit(event, 'billing', 10, 10 * 60_000)
  const input = await validateBody(event, checkoutSchema)
  const url = await createPlanCheckout(event, ws, input)
  // The plan survey this visitor finished before ("Help me choose my plan") belongs to the account from here on: what the
  // account takes is written next to it when Stripe confirms the plan (syncSubscription). It never stops the payment.
  if (input.modules) await linkPlanSurvey(ws.accountId, input.surveyId)
  return { url }
})
