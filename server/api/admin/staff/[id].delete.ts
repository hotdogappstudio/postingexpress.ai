import { removeStaff } from '../../../services/admin/staff'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'staff.manage')
  await removeStaff(event, staff, adminRouteId(event))
  return { ok: true }
})
