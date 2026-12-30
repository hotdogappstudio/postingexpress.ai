import { adminCancel, adminCancelSchema } from '../../../../services/admin/actions'

// Cancel at the period end, cancel right now, or keep a plan that was set to cancel.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'subscriptions.manage')
  await adminCancel(event, staff, adminRouteId(event), await validateBody(event, adminCancelSchema))
  return { ok: true }
})
