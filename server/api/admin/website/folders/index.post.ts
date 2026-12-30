import { addSiteFolder, siteFolderSchema } from '../../../../services/admin/website'

export default defineEventHandler(async (event): Promise<SiteMediaFolder> => {
  const staff = await requireStaff(event, 'website.manage')
  return addSiteFolder(event, staff, await validateBody(event, siteFolderSchema))
})
