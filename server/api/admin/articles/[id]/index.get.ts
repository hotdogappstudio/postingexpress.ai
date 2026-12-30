import { getArticleDetail } from '../../../../services/admin/reports'

export default defineEventHandler(async (event): Promise<AdminArticleDetail> => {
  await requireStaff(event, 'articles.view')
  return getArticleDetail(event, adminRouteId(event))
})
