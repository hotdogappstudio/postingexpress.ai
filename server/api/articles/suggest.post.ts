import { suggestTopics } from '../../services/articles.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  rateLimit(event, 'article-suggest', 20, 60 * 60_000)
  await accountLimit(ws.accountId, 'article-suggest', 20)
  const { domain, keywords } = await validateBody(event, planArticlesSchema)
  return { topics: await suggestTopics(event, ws, domain, keywords) }
})
