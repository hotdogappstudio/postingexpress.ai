import { z } from 'zod'
import { publishNow } from '../../../services/articles.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Article not found.' })
  const article = await publishNow(event, ws, id.data)
  await logActivity(event, ws, 'article.publish', `Published "${article.title ?? article.topic}"`)
  return article
})
