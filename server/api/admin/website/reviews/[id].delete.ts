import { deleteAdminReview } from '../../../../services/admin/reviews'

// Deletes a review for good, with its profile picture, photos and video.
export default defineEventHandler(async (event): Promise<{ ok: true }> => {
  const staff = await requireStaff(event, 'website.manage')
  return deleteAdminReview(event, staff, adminRouteId(event))
})
