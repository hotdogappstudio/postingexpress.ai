import Stripe from 'stripe'

let client: Stripe | undefined

/** The Stripe client. Only the server ever holds the secret key; card details are entered on Stripe's own page. */
export function useStripe(): Stripe {
  if (client) return client
  const { secretKey } = useRuntimeConfig().stripe
  if (!secretKey) {
    throw createError({ statusCode: 503, message: 'Card payments are not set up yet: the Stripe key is missing.' })
  }
  client = new Stripe(secretKey, { maxNetworkRetries: 2, timeout: 20_000 })
  return client
}

/** True when real payments are switched on (NUXT_BILLING_PROVIDER=stripe). */
export const stripeEnabled = () => useRuntimeConfig().billingProvider === 'stripe'

/** False when the Stripe key is a test key (sk_test_... or rk_test_...): its payments, payouts and fees are not real money. */
export const stripeLivemode = () => !useRuntimeConfig().stripe.secretKey.includes('_test_')

/**
 * Stripe's message for a refused card is safe and helpful to show; anything else gets a generic message.
 * The sentence is read from `raw`: the error's own `message` starts with Stripe's request number
 * ("[req_W41A…] Your card was declined."), which is for the log, not for the customer.
 */
export function stripeError(err: unknown, fallback = phrase('We could not complete the payment. Please try again.')): never {
  const e = err as { type?: string; message?: string; raw?: { message?: string } }
  console.error('[stripe]', e.type, e.message)
  if (e.type === 'StripeCardError') {
    const said = (e.raw?.message ?? e.message ?? '').replace(/^\[req_\w+\]\s*/, '').trim()
    throw createError({ statusCode: 402, message: said || 'Your card was declined. Please try another card.' })
  }
  throw createError({ statusCode: 502, message: fallback })
}
