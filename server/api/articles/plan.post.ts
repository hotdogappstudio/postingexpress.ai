import { planNow } from '../../services/articles.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  await accountLimit(ws.accountId, 'article-plan', 10)
  const { domain, keywords, from } = await validateBody(event, planArticlesSchema)
  const added = await planNow(event, ws, domain, keywords, from)
  if (added) await logActivity(event, ws, 'article.plan', `Planned ${added} article${added === 1 ? '' : 's'} for ${domain}`)
  return { added }
})
