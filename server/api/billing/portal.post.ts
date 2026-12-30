import { createPortalSession } from '../../services/billing/stripe'

// Stripe's page where the customer updates their card (and sees their invoices). Returns its address.
export default defineEventHandler(async (event): Promise<{ url: string }> => {
  if (!stripeEnabled()) throw createError({ statusCode: 400, message: 'Card payments are in test mode right now.' })
  const ws = await requireMember(event, 'billing.payment')
  rateLimit(event, 'billing', 10, 10 * 60_000)
  return { url: await createPortalSession(event, ws) }
})
