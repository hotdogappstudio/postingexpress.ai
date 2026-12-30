import { resendStaffLink } from '../../../../services/admin/staff'

// Emails a staff member the link to choose their password again.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'staff.manage')
  await resendStaffLink(event, staff, adminRouteId(event))
  return { ok: true }
})
