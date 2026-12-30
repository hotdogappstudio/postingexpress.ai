import { z } from 'zod'
import { getArticle } from '../../services/articles.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Article not found.' })
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return getArticle(event, ws, id.data)
})
