import { buildPostPage, loadEmbed } from '../../../../services/embed.service'

// One embedded article as a plain page, for feed links and iframes.
export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, 'token') ?? ''
  const slug = getRouterParam(event, 'slug') ?? ''
  const embed = await loadEmbed(token)
  const article = embed?.articles.find(a => a.slug === slug)
  if (!embed || !article) throw createError({ statusCode: 404, message: 'Article not found.' })
  setResponseHeaders(event, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' })
  return buildPostPage(article, embed.domain)
})
