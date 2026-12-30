import { deleteSiteFolder } from '../../../../services/admin/website'

// Only an empty folder can be deleted.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'website.manage')
  await deleteSiteFolder(event, staff, adminRouteId(event))
  return { ok: true }
})
