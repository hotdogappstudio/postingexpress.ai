import { WIDGET_SCRIPT, loadEmbed } from '../../../services/embed.service'

// The script a website pastes into a page to show its embedded articles.
export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, 'token') ?? ''
  if (!(await loadEmbed(token, 1))) throw createError({ statusCode: 404, message: 'Embed not found.' })
  setResponseHeaders(event, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*' })
  return WIDGET_SCRIPT
})
