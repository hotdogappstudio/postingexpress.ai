import { hasSocialPhoto } from '../../services/avatar.service'
import { reviewOf, reviewRewardGiven, reviewsBase, toMyReview } from '../../services/reviews'

// The logged-in customer's own review (Write a review), whether we have the picture of the account they log in with
// to offer as their profile picture, and whether their account can still get the thank-you credit for a review.
export default defineEventHandler(async (event): Promise<MyReviewAnswer> => {
  const ws = await requireMember(event)
  const [row, socialPhoto, given] = await Promise.all([
    reviewOf(event, ws.user.id),
    hasSocialPhoto(event, ws.user).catch(() => false),
    reviewRewardGiven(event, ws.accountId)
  ])
  return { review: row ? toMyReview(row, reviewsBase(event)) : null, socialPhoto, reward: given ? 'given' : 'open' }
})
