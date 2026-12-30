import { formatUsd } from '../../../shared/utils/displayCurrency'
import { useBilling } from '../../services/billing'
import { createCreditCheckout } from '../../services/billing/stripe'
import { creditBalances } from '../../services/credits.service'

// Buys a pack of extra scan or article credits. One-off: it does not change the monthly plan.
// With Stripe on, this returns the address of Stripe's payment page; the credits are added once the payment succeeds.
export default defineEventHandler(async (event): Promise<{ credits: CreditBalances } | { url: string }> => {
  const ws = await requireMember(event, 'billing.credits')
  rateLimit(event, 'billing', 10, 10 * 60_000)
  const { kind, qty } = await validateBody(event, buyCreditsSchema)
  if (stripeEnabled()) return { url: await createCreditCheckout(event, ws, kind, qty) }
  const { price } = await useBilling().buyCredits(ws.accountId, kind, qty)
  await logActivity(event, ws, 'credits.buy', `Bought ${creditName(kind, qty)} for ${formatUsd(price)}`)
  return { credits: await creditBalances(useServerSupabase(event), ws.accountId) }
})
