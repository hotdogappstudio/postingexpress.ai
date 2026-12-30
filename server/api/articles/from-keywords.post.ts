import { addFromKeywords } from '../../services/articles.service'

// "Add to calendar" from the keyword picker: one topic per picked keyword, on the days of the schedule chosen in its
// step. `remember` also keeps that schedule for the website.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  rateLimit(event, 'article-from-keywords', 20, 60 * 60_000)
  await accountLimit(ws.accountId, 'article-from-keywords', 20)
  const { domain, keywords, schedule, from, remember } = await validateBody(event, keywordArticlesSchema)
  const { articles, remembered } = await addFromKeywords(event, ws, domain, keywords, { schedule, from, remember })
  await logActivity(event, ws, 'article.plan', `Added ${articles.length} article${articles.length === 1 ? '' : 's'} from keywords for ${domain}, ${scheduleText(schedule)}${remembered ? ' (kept as the website\'s schedule)' : ''}`)
  setResponseStatus(event, 201)
  return { added: articles.length, articles, remembered }
})
