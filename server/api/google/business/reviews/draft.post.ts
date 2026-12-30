import { draftReviewReply } from '../../../../services/business.service'

// An AI draft of a reply to one Google review. Nothing is posted: the owner reads it, changes it and approves it.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'local.reply')
  rateLimit(event, 'review-draft', 40, 60 * 60_000)
  await accountLimit(ws.accountId, 'review-draft', 40)
  const { domain, reviewId } = await validateBody(event, reviewDraftSchema)
  return draftReviewReply(event, ws, domain, reviewId)
})
