import { z } from 'zod'
import { moveArticle } from '../../../services/articles.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Article not found.' })
  const { plannedFor } = await validateBody(event, moveArticleSchema)
  return moveArticle(event, ws, id.data, plannedFor)
})
