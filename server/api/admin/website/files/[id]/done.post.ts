import { finishSiteUpload, siteUploadDoneSchema } from '../../../../../services/admin/website'

// The browser has sent the file to storage. The server checks that it arrived, and the file shows up in the library.
export default defineEventHandler(async (event): Promise<SiteMediaFile> => {
  const staff = await requireStaff(event, 'website.manage')
  return finishSiteUpload(event, staff, adminRouteId(event), await validateBody(event, siteUploadDoneSchema))
})
