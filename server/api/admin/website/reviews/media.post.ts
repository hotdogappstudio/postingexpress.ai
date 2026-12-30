import { adminReviewFilesSchema, adminReviewTickets } from '../../../../services/admin/reviews'

// One-time upload addresses for files staff add to a customer's review (a profile picture, photos or a video).
// They are made smaller in the browser and looked at when the review is saved, exactly like a customer's own.
export default defineEventHandler(async (event): Promise<{ tickets: ReviewTicket[] }> => {
  await requireStaff(event, 'website.manage')
  return adminReviewTickets(event, await validateBody(event, adminReviewFilesSchema))
})
