import { z } from 'zod'
import { fulfilCheckoutSession } from '../../services/billing/fulfil'
import { openReadingFor } from '../../services/content/reading'
import { ensureSite } from '../../services/sites.service'

// Where Stripe sends people back to after paying. It checks the payment with Stripe and applies it (starts the plan or adds
// the credits) if the webhook has not done so yet, so the thank-you page is right even when the webhook is a few seconds late.
const querySchema = z.object({ session_id: z.string().trim().regex(/^cs_[A-Za-z0-9_]+$/, { error: 'This payment link is not valid.' }) })

export default defineEventHandler(async (event): Promise<CheckoutSummary> => {
  const ws = await requireMember(event)
  rateLimit(event, 'billing-status', 30, 10 * 60_000)
  const { session_id } = validateQuery(event, querySchema)
  let result
  try {
    result = await fulfilCheckoutSession(session_id)
  } catch (err) {
    if ((err as { statusCode?: number }).statusCode) throw err
    console.error('[stripe] checkout-status', (err as Error).message)
    throw createError({ statusCode: 404, message: 'We could not find this payment.' })
  }
  // Someone else's payment: show nothing.
  if (result.accountId !== ws.accountId) throw createError({ statusCode: 404, message: 'We could not find this payment.' })

  const { summary } = result
  // The visitor already told us their website before signing up, so it is ready on the dashboard.
  if (summary.status === 'paid' && summary.domain) await ensureSite(event, ws.accountId, summary.domain).catch(() => {})
  // An account that took AI Content without SEO & GEO Scan never runs a full scan: its website is read instead, and
  // that first reading starts here, behind this answer, so it is under way while the thank-you page is read. It starts
  // nothing for a website that works from full scans or is being read already, and records its cost as every reading
  // does (see runContentReading). It never stops this answer: the dashboard and the hourly round start it too.
  if (SEO_FEATURES_LIVE && summary.status === 'paid' && summary.domain) await openReadingFor(event, ws, summary.domain).catch(err => console.warn('[billing] first content reading not started:', (err as Error).message))
  return summary
})
