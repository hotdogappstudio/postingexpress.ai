import { postReviewReply } from '../../../../services/business.service'

// Posts the reply the owner approved to Google. This is the only thing the Local tab ever changes on Google.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'local.reply')
  rateLimit(event, 'review-reply', 60, 60 * 60_000)
  const { domain, reviewId, comment } = await validateBody(event, reviewReplySchema)
  return postReviewReply(event, ws, domain, reviewId, comment)
})
