import { z } from 'zod'
import { fulfilCheckoutSession } from '../../services/billing/fulfil'
import { siteUrl } from '../../services/email.service'

/**
 * Sends one Meta Conversions API event for a finished Stripe Checkout. Called once from the thank-you page
 * (alongside the browser Pixel). event_id is the Stripe session id on both sides so Meta keeps a single event.
 * Safe to call twice: Meta dedupes by event_id against the Pixel; we still avoid putting this on the polled
 * checkout-status route, which would hit Meta on every retry.
 */
const bodySchema = z.object({
  session_id: z.string().trim().regex(/^cs_[A-Za-z0-9_]+$/, { error: 'This payment link is not valid.' })
})

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  rateLimit(event, 'billing-meta', 20, 10 * 60_000)
  const { session_id } = await validateBody(event, bodySchema)
  // A payment made with Stripe's test key (a rehearsal) is not a sale: Meta is told nothing.
  if (session_id.startsWith('cs_test_')) return { ok: true as const, eventId: session_id }
  let result
  try {
    result = await fulfilCheckoutSession(session_id)
  } catch (err) {
    if ((err as { statusCode?: number }).statusCode) throw err
    throw createError({ statusCode: 404, message: 'We could not find this payment.' })
  }
  if (result.accountId !== ws.accountId) throw createError({ statusCode: 404, message: 'We could not find this payment.' })
  if (result.summary.status !== 'paid') throw createError({ statusCode: 409, message: 'This payment is not confirmed yet.' })

  const { eventName, customData } = metaCustomDataForCheckout(result.summary)
  await sendMetaConversion(event, {
    eventName,
    eventId: session_id,
    eventSourceUrl: `${siteUrl(event)}/payment/success?session_id=${encodeURIComponent(session_id)}`,
    email: ws.user.email,
    externalId: ws.accountId,
    customData
  })
  return { ok: true as const, eventId: session_id }
})
