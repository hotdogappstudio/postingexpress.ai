import { z } from 'zod'
import { updateTopic } from '../../../services/articles.service'

// Change the topic (and keyword) of an article that isn't written yet.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Article not found.' })
  const input = await validateBody(event, updateTopicSchema)
  return updateTopic(event, ws, id.data, input)
})
