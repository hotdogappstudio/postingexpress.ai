import { publishSiteText, siteTextPublishSchema } from '../../../../services/admin/website'

// Puts a page's visible text on the website. Visitors see it within about a minute.
export default defineEventHandler(async (event): Promise<SitePageText> => {
  const staff = await requireStaff(event, 'website.manage')
  return publishSiteText(event, staff, await validateBody(event, siteTextPublishSchema))
})
