import { listStaff } from '../../../services/admin/staff'

export default defineEventHandler(async (event): Promise<AdminStaffMember[]> => {
  await requireStaff(event, 'staff.manage')
  return listStaff(event)
})
