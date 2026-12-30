import { z } from 'zod'
import { getArticle, requireArticleChangeOf } from '../../../services/articles.service'
import { setEmbedPublish } from '../../../services/embed.service'

// Switch one article on or off for the website's public embed.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Article not found.' })
  const { enabled } = await validateBody(event, embedPublishSchema)
  // Showing an article in the embed publishes it: on an account sold in modules that needs AI Content on the
  // article's website. Taking it off is never refused.
  if (enabled) await requireArticleChangeOf(event, ws, id.data)
  await setEmbedPublish(event, ws, id.data, enabled)
  await logActivity(event, ws, 'article.embed', `${enabled ? 'Published' : 'Removed'} an article ${enabled ? 'to' : 'from'} the embed`)
  return getArticle(event, ws, id.data)
})
