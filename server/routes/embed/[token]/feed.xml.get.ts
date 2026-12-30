import { buildFeed, loadEmbed } from '../../../services/embed.service'

// Public RSS feed of the articles a website switched on for its embed.
export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, 'token') ?? ''
  const embed = await loadEmbed(token)
  if (!embed) throw createError({ statusCode: 404, message: 'Feed not found.' })
  setResponseHeaders(event, { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*' })
  return buildFeed(event, token, embed.domain, embed.articles)
})
