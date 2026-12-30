import { listSiteMedia } from '../../../../services/admin/website'

// Every file and folder in the website's library.
export default defineEventHandler(async (event): Promise<SiteMediaLibrary> => {
  await requireStaff(event, 'website.view')
  return listSiteMedia(event)
})
