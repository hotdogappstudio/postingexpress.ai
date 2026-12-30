import { deleteSiteMedia } from '../../../../../services/admin/website'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'website.manage')
  await deleteSiteMedia(event, staff, adminRouteId(event))
  return { ok: true }
})
