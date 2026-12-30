import { fillSiteCategories } from '../../../services/insights.service'

// The one-off fill-in: gives websites that were scanned before categories existed a category, a batch at a time.
// Each website is one small AI call (recorded under Internal), so only a super admin may start it.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'staff.manage')
  if (staff.role !== 'super_admin') throw createError({ statusCode: 403, message: 'Only a super admin can do this.' })
  rateLimit(event, 'admin-category-fill', 12, 10 * 60_000)
  const result = await fillSiteCategories(20)
  await logAdmin(event, staff, 'insights.categories', null, result)
  return result
})
