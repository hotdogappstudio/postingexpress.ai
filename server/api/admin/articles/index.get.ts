import { adminArticlesQuery, listArticles } from '../../../services/admin/reports'

// Generated articles across every customer, newest first.
export default defineEventHandler(async (event): Promise<AdminPage<AdminArticleRow>> => {
  await requireStaff(event, 'articles.view')
  return listArticles(event, validateQuery(event, adminArticlesQuery))
})
