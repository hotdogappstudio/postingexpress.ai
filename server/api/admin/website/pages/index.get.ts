import { listSitePages } from '../../../../services/admin/website'

// Every public page with the title and description it shows now, and the ones written in the site's code.
export default defineEventHandler(async (event): Promise<SitePageRow[]> => {
  await requireStaff(event, 'website.view')
  return listSitePages(event)
})
