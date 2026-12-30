import { z } from 'zod'
import { getAccount, getMe } from '../../services/account.service'
import { saveCancelFeedback } from '../../services/insights.service'
import { useBilling } from '../../services/billing'

// `reason` and `comment` are the optional answer to "why are you canceling?". Leaving them out never blocks the cancellation.
const schema = z.object({
  cancel: z.boolean(),
  reason: z.enum(CANCEL_REASON_IDS).optional(),
  comment: z.string().trim().max(1000, { error: 'Please keep your comment under 1000 characters.' }).optional()
})

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'billing.cancel')
  const { cancel, reason, comment } = await validateBody(event, schema)
  // Read before the change, so the answer is saved with the plan they were on.
  const before = cancel && reason ? await getAccount(event, ws) : null
  await useBilling().setCancel(ws.accountId, cancel)
  if (before && reason) await saveCancelFeedback(event, ws.accountId, before, reason, comment ?? '')
  await logActivity(event, ws, cancel ? 'plan.cancel' : 'plan.resume', cancel ? 'Canceled the plan at the end of the period' : 'Kept the plan')
  return getMe(event, ws.user)
})
