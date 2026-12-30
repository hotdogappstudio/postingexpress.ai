import { getArticleMonth } from '../../services/articles.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain, month } = validateQuery(event, articleMonthQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return getArticleMonth(event, ws, domain, month)
})
