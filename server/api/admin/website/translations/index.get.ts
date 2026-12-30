import { getSiteTranslations } from '../../../../services/admin/siteTranslate'

// The translations of one public page for the admin form: how many boxes wait or need a look in every language, and
// with a language (?path=/pricing&lang=zh-tw) what visitors read in it for each English text of the page.
// The page's address is in the query, because it has slashes in it.
export default defineEventHandler(async (event): Promise<SitePageTranslations> => {
  await requireStaff(event, 'website.view')
  const query = getQuery(event)
  return getSiteTranslations(event, String(query.path ?? ''), String(query.lang ?? ''))
})
