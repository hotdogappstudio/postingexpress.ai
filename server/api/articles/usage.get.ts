import { getArticleUsage } from '../../services/articles.service'

// The account's AI article balance for Plan & billing. Anyone on the account may see it.
export default defineEventHandler(async (event): Promise<ArticleUsage> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return getArticleUsage(event, ws)
})
