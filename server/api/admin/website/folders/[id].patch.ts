import { renameSiteFolder, siteFolderRenameSchema } from '../../../../services/admin/website'

export default defineEventHandler(async (event): Promise<SiteMediaFolder> => {
  const staff = await requireStaff(event, 'website.manage')
  return renameSiteFolder(event, staff, adminRouteId(event), await validateBody(event, siteFolderRenameSchema))
})
