import { siteUploadSchema, startSiteUpload } from '../../../../services/admin/website'

// Starts an upload: the file gets its name, and the browser gets one-time addresses to send it straight to storage.
export default defineEventHandler(async (event): Promise<SiteUploadTicket> => {
  const staff = await requireStaff(event, 'website.manage')
  return startSiteUpload(event, staff, await validateBody(event, siteUploadSchema))
})
