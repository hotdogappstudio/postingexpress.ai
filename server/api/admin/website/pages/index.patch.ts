import { saveSitePage, sitePageSchema } from '../../../../services/admin/website'

// Saves the title and description of one public page. The page's address is in the body, because it has slashes in it.
export default defineEventHandler(async (event): Promise<SitePageRow> => {
  const staff = await requireStaff(event, 'website.manage')
  return saveSitePage(event, staff, await validateBody(event, sitePageSchema))
})
