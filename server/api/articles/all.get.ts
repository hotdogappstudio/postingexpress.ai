import { listAllArticles } from '../../services/articles.service'

// Every article of a website, oldest to newest, for the article index.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain } = validateQuery(event, allArticlesQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return { articles: await listAllArticles(event, ws, domain) }
})
