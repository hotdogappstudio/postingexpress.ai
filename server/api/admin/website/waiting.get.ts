import { countWaitingReviews } from '../../../services/admin/reviews'
import { countSiteWaiting } from '../../../services/admin/website'

// The work that waits in Website: the numbers on its Files, Pages and Reviews tabs, and (added up) next to
// "Website" in the admin menu.
export default defineEventHandler(async (event): Promise<AdminWebsiteWaiting> => {
  await requireStaff(event, 'website.view')
  const [site, reviews] = await Promise.all([countSiteWaiting(event), countWaitingReviews(event)])
  return { ...site, reviews }
})
