import { adminExtendTrial, adminTrialSchema } from '../../../../services/admin/actions'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'subscriptions.manage')
  const until = await adminExtendTrial(event, staff, adminRouteId(event), await validateBody(event, adminTrialSchema))
  return { ok: true, until }
})
