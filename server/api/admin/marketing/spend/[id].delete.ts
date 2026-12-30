import { deleteSpend } from '../../../../services/admin/marketing'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'marketing.manage')
  await deleteSpend(event, staff, adminRouteId(event))
  return { ok: true }
})
