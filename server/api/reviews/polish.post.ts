import { polishReview, reviewPolishSchema } from '../../services/reviewPolish'

// "Polish my words": tidies the wording of the review a logged-in customer is writing, and hands it back to the form.
// No review is saved. It calls an AI model, so it is limited: per network here, and per account in polishReview
// (three presses a day, a minute apart: see REVIEW_POLISH).
export default defineEventHandler(async (event): Promise<ReviewPolishAnswer> => {
  const ws = await requireMember(event)
  rateLimit(event, 'review-polish', 10, 10 * 60_000)
  const { text } = await validateBody(event, reviewPolishSchema)
  return polishReview(ws, text)
})
