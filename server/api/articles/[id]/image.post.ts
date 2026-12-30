import { z } from 'zod'
import { regenerateCover } from '../../../services/articles.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Article not found.' })
  rateLimit(event, 'article-image', 10, 60 * 60_000)
  await accountLimit(ws.accountId, 'article-image', 20)
  return regenerateCover(event, ws, id.data)
})
