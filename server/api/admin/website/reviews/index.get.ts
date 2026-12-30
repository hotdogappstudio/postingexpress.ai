import { listAdminReviews } from '../../../../services/admin/reviews'

// Every customer review: waiting, on the website and hidden.
export default defineEventHandler(async (event): Promise<{ reviews: AdminReview[] }> => {
  await requireStaff(event, 'website.view')
  return listAdminReviews(event)
})
