import { customerReviewSchema, reviewsBase, saveReview, toMyReview } from '../../services/reviews'

// Saves the logged-in customer's review: a new one, or their existing one with what they changed. One per person.
// A new review, and any change to one that was on the website, waits for staff before it is shown.
export default defineEventHandler(async (event): Promise<MyReview> => {
  const ws = await requireMember(event)
  rateLimit(event, 'review-save', 20, 10 * 60_000)
  await accountLimit(ws.user.id, 'review-save', 20)
  const input = await validateBody(event, customerReviewSchema)
  const row = await saveReview(event, { userId: ws.user.id, accountId: ws.accountId }, input)
  await logActivity(event, ws, 'review.save', `Sent a review of PostingExpress.ai (${row.rating} ${row.rating === 1 ? 'star' : 'stars'})`)
  return toMyReview(row, reviewsBase(event))
})
