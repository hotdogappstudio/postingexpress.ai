import { loadEmbed } from '../../../services/embed.service'

// Public JSON feed of the articles a website switched on for its embed.
export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, 'token') ?? ''
  const limit = Math.min(50, Math.max(1, Number(getQuery(event).limit) || 50))
  const embed = await loadEmbed(token, limit)
  if (!embed) throw createError({ statusCode: 404, message: 'Feed not found.' })
  setResponseHeaders(event, { 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*' })
  return { domain: embed.domain, articles: embed.articles }
})
