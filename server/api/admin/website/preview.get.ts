import { sitePagePreview } from '../../../services/admin/website'

// What one public page shows with the draft of its text in place: for the Preview button in Website → Pages → Text.
// Only a logged-in member of staff gets an answer, and the answer is never kept by a cache (see requireStaff).
export default defineEventHandler(async (event): Promise<SitePageSaved> => {
  await requireStaff(event, 'website.view')
  const path = cleanPagePath(String(getQuery(event).path ?? ''))
  if (!isEditablePage(path)) throw createError({ statusCode: 404, message: 'This page has no preview.' })
  return sitePagePreview(event, path)
})
