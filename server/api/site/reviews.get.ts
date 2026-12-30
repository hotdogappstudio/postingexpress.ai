import { siteReviews } from '../../services/reviews'

// The published customer reviews, for the public pages. `where=home`: only the ones staff ticked for the home page,
// without their photos and video. Anything else: all of them, in staff's order, for the Reviews page.
// Never an error: a page must still open when the reviews cannot be read, and then simply shows none.
export default defineEventHandler(async (event): Promise<SiteReviews> => {
  const where = getQuery(event).where === 'home' ? 'home' : 'page'
  return siteReviews(event, where).catch(() => ({ summary: { count: 0, average: 0, faces: [] }, reviews: [] }))
})
