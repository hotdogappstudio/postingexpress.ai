import { addStaff, addStaffSchema } from '../../../services/admin/staff'

export default defineEventHandler(async (event): Promise<AdminStaffAdded> => {
  const staff = await requireStaff(event, 'staff.manage')
  return addStaff(event, staff, await validateBody(event, addStaffSchema))
})
