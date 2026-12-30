import { adminReviewOrderSchema, orderAdminReviews } from '../../../../services/admin/reviews'

// Saves the order of the reviews on the Reviews page: the first id is shown first.
export default defineEventHandler(async (event): Promise<{ ok: true }> => {
  const staff = await requireStaff(event, 'website.manage')
  const { ids } = await validateBody(event, adminReviewOrderSchema)
  return orderAdminReviews(event, staff, ids)
})
