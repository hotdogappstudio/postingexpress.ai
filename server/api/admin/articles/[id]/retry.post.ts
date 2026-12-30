import { adminRetryArticle } from '../../../../services/admin/actions'

// Writes a failed article again. The writing itself carries on in the background.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'articles.manage')
  await adminRetryArticle(event, staff, adminRouteId(event))
  return { ok: true }
})
