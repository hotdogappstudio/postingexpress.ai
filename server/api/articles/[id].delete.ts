import { z } from 'zod'
import { deleteArticle } from '../../services/articles.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Article not found.' })
  await deleteArticle(event, ws, id.data)
  setResponseStatus(event, 204)
  return null
})
