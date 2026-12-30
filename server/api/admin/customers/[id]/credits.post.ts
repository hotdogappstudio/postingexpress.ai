import { adminAdjustCredits, adminCreditsSchema } from '../../../../services/admin/actions'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'credits.adjust')
  const balance = await adminAdjustCredits(event, staff, adminRouteId(event), await validateBody(event, adminCreditsSchema))
  return { ok: true, balance }
})
