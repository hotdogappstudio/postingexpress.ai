import { updateStaff, updateStaffSchema } from '../../../services/admin/staff'

export default defineEventHandler(async (event): Promise<AdminStaffMember> => {
  const staff = await requireStaff(event, 'staff.manage')
  return updateStaff(event, staff, adminRouteId(event), await validateBody(event, updateStaffSchema))
})
