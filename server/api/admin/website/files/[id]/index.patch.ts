import { saveSiteMedia, siteMediaSaveSchema } from '../../../../../services/admin/website'

// Changes a file's name, alt text or folder.
export default defineEventHandler(async (event): Promise<SiteMediaFile> => {
  const staff = await requireStaff(event, 'website.manage')
  return saveSiteMedia(event, staff, adminRouteId(event), await validateBody(event, siteMediaSaveSchema))
})
