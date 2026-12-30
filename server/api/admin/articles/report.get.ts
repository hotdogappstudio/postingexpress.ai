import { adminRangeQuery, getArticleReport } from '../../../services/admin/reports'

// How article writing is going: the pipeline right now, and what was written, failed and spent in a period.
export default defineEventHandler(async (event): Promise<AdminArticles> => {
  await requireStaff(event, 'articles.view')
  return getArticleReport(event, validateQuery(event, adminRangeQuery))
})
