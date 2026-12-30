import { saveArticleShare } from '../../services/articles.service'

// The "Plan my month" step: how many of the plan's monthly articles this website gets, and the days they go on.
// "Plan my month" and Autopilot both follow it from then on.
export default defineEventHandler(async (event): Promise<ArticleShare> => {
  const ws = await requireMember(event, 'content.publish')
  const input = await validateBody(event, articleShareSchema)
  const share = await saveArticleShare(event, ws, input)
  await logActivity(event, ws, 'article.share', `${input.domain}: ${input.articles} article${input.articles === 1 ? '' : 's'} a month, ${scheduleText(input.schedule)}`)
  return share
})
