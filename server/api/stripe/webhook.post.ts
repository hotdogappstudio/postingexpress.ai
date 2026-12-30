import type Stripe from 'stripe'
import { fulfilCheckoutSession, handleChargeRefunded, handleDispute, handleInvoiceFailed, handleInvoicePaid, syncSubscription } from '../../services/billing/fulfil'

// Stripe calls this address when something happens to a payment. Nobody is logged in here, so the request is trusted only
// when its signature matches NUXT_STRIPE_WEBHOOK_SECRET. The raw body is needed for that check, so it is read untouched.
export default defineEventHandler(async (event) => {
  const { webhookSecret } = useRuntimeConfig(event).stripe
  const signature = getRequestHeader(event, 'stripe-signature')
  if (!webhookSecret) throw createError({ statusCode: 503, message: 'Stripe webhook is not set up.' })
  if (!signature) throw createError({ statusCode: 400, message: 'Missing signature.' })

  let stripeEvent: Stripe.Event
  try {
    const raw = await readRawBody(event, false)
    stripeEvent = useStripe().webhooks.constructEvent(raw ?? '', signature, webhookSecret)
  } catch (err) {
    console.error('[stripe] webhook signature check failed:', (err as Error).message)
    logSecurity(event, 'stripe_webhook_forged', { detail: { reason: (err as Error).message } })
    throw createError({ statusCode: 400, message: 'Invalid signature.' })
  }
  debugLog('stripe', `webhook ${stripeEvent.type} ${stripeEvent.id}`)

  // Stripe sends an event more than once when we answer slowly or with an error. The first attempt claims its id.
  const db = useAdminSupabase(event)
  const { error: claimError } = await db.from('stripe_events').insert({ id: stripeEvent.id, type: stripeEvent.type })
  if (claimError) {
    if (claimError.code === '23505') return { received: true, duplicate: true }
    dbError(claimError, 'claim stripe event')
  }

  try {
    const obj = stripeEvent.data.object
    switch (stripeEvent.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        await fulfilCheckoutSession((obj as Stripe.Checkout.Session).id)
        break
      case 'invoice.paid':
        await handleInvoicePaid(`webhook ${stripeEvent.id}`, obj as Stripe.Invoice)
        break
      case 'invoice.payment_failed':
        await handleInvoiceFailed(obj as Stripe.Invoice)
        break
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await syncSubscription((obj as Stripe.Subscription).id)
        break
      case 'charge.refunded':
        await handleChargeRefunded(obj as Stripe.Charge)
        break
      case 'charge.dispute.created':
        await handleDispute(obj as Stripe.Dispute, 'created')
        break
      case 'charge.dispute.closed':
        await handleDispute(obj as Stripe.Dispute, 'closed')
        break
    }
  } catch (err) {
    // Let the next attempt run again: forget that this one was claimed and answer with an error so Stripe retries.
    console.error(`[stripe] webhook ${stripeEvent.type} failed:`, (err as Error).message)
    await db.from('stripe_events').delete().eq('id', stripeEvent.id)
    throw createError({ statusCode: 500, message: 'Could not process the event.' })
  }
  return { received: true }
})
