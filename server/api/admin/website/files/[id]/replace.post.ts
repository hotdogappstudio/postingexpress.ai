import { siteReplaceSchema, startSiteReplace } from '../../../../../services/admin/website'

// Starts replacing a file with a new version: same name and address, new content.
export default defineEventHandler(async (event): Promise<SiteUploadTicket> => {
  await requireStaff(event, 'website.manage')
  return startSiteReplace(event, adminRouteId(event), await validateBody(event, siteReplaceSchema))
})
