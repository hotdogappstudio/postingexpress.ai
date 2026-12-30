import { editAdminReview } from '../../../../services/admin/reviews'
import { reviewInputSchema } from '../../../../services/reviews'

// Changes a review: name, job title, profile picture, photos and video. The stars and words of a review the
// customer typed themselves stay as the customer wrote them.
export default defineEventHandler(async (event): Promise<AdminReview> => {
  const staff = await requireStaff(event, 'website.manage')
  return editAdminReview(event, staff, adminRouteId(event), await validateBody(event, reviewInputSchema))
})
