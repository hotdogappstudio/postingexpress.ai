import { adminReviewPatchSchema, patchAdminReview } from '../../../../services/admin/reviews'

// Approves or hides a review, ticks it for the home page, or changes its English translation.
export default defineEventHandler(async (event): Promise<AdminReview> => {
  const staff = await requireStaff(event, 'website.manage')
  return patchAdminReview(event, staff, adminRouteId(event), await validateBody(event, adminReviewPatchSchema))
})
