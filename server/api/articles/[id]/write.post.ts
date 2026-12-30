import { z } from 'zod'
import { getArticle, startWriting } from '../../../services/articles.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Article not found.' })
  await getArticle(event, ws, id.data)
  await startWriting(event, ws.accountId, id.data)
  return getArticle(event, ws, id.data)
})
