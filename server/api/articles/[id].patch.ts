import { z } from 'zod'
import { updateArticle } from '../../services/articles.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Article not found.' })
  const input = await validateBody(event, updateArticleSchema)
  return updateArticle(event, ws, id.data, input)
})
