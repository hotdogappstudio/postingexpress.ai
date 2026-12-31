import { removeReview, reviewOf } from '../../services/reviews'

// Deletes the logged-in customer's own review, with its profile picture, photos and video. It leaves the website at once.
export default defineEventHandler(async (event): Promise<{ ok: true }> => {
  const ws = await requireMember(event)
  rateLimit(event, 'review-save', 20, 10 * 60_000)
  const row = await reviewOf(event, ws.user.id)
  if (row) {
    await removeReview(event, row)
    await logActivity(event, ws, 'review.delete', 'Deleted their review of PostingExpress.ai')
  }
  return { ok: true }
})
