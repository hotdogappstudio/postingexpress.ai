import { adminSuspend, adminSuspendSchema } from '../../../../services/admin/actions'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'customers.suspend')
  await adminSuspend(event, staff, adminRouteId(event), await validateBody(event, adminSuspendSchema))
  return { ok: true }
})
