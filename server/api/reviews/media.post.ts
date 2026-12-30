import { reviewFilesSchema, reviewTickets } from '../../services/reviews'

// One-time upload addresses for the files of the logged-in customer's review: a profile picture, up to four photos
// (each with its small copy) or one video (with its still picture). The browser sends the files straight to storage;
// they are looked at when the review is saved (see reviews.ts), and only then can they appear anywhere.
export default defineEventHandler(async (event): Promise<{ tickets: ReviewTicket[] }> => {
  const ws = await requireMember(event)
  rateLimit(event, 'review-files', 30, 10 * 60_000)
  await accountLimit(ws.user.id, 'review-files', 30)
  const { files } = await validateBody(event, reviewFilesSchema)
  return { tickets: await reviewTickets(event, ws.user.id, files) }
})
