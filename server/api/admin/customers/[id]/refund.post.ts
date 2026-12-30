import { adminRefund, adminRefundSchema } from '../../../../services/admin/actions'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'refunds.issue')
  const input = await validateBody(event, adminRefundSchema)
  // Ending the plan together with the refund needs the same permission as the Cancel plan button.
  if (input.cancelPlan) await requireStaff(event, 'subscriptions.manage')
  return { ok: true, ...await adminRefund(event, staff, adminRouteId(event), input) }
})
