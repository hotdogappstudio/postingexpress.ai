import { addAdminReview, adminReviewAddSchema } from '../../../../services/admin/reviews'

// Staff type in a review that a customer sent another way. It must belong to a customer who has an account.
export default defineEventHandler(async (event): Promise<AdminReview> => {
  const staff = await requireStaff(event, 'website.manage')
  return addAdminReview(event, staff, await validateBody(event, adminReviewAddSchema))
})
