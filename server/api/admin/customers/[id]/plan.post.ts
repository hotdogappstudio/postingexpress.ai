import { adminChangePlan, adminPlanSchema } from '../../../../services/admin/actions'

// `change` says what was done: the plan started now, it waits for the renewal, or a waiting change was dropped.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'subscriptions.manage')
  const change = await adminChangePlan(event, staff, adminRouteId(event), await validateBody(event, adminPlanSchema))
  return { ok: true, change }
})
