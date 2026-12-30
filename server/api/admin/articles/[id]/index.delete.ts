import { adminDeleteArticle } from '../../../../services/admin/actions'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'articles.manage')
  await adminDeleteArticle(event, staff, adminRouteId(event))
  return { ok: true }
})
