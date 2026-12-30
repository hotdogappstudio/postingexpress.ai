import { deleteRemark } from '../../../../../services/admin/remarks'

// Deletes a staff remark: its writer or a super admin only (checked in the service).
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'customers.view')
  await deleteRemark(event, staff, adminRouteId(event), adminRouteId(event, 'remarkId'))
  return { ok: true }
})
