import { z } from 'zod'
import { setPostedByHand } from '../../../services/articles.service'

// The owner pasted the article on their own website (or took it back): switch it between Scheduled and Published.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Article not found.' })
  const { posted } = await validateBody(event, postedByHandSchema)
  const article = await setPostedByHand(event, ws, id.data, posted)
  await logActivity(event, ws, 'article.posted', `Marked an article as ${posted ? 'published' : 'not yet published'}`)
  return article
})
