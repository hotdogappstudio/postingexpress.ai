import { publishedEditorArticle } from '../../services/editor/articles'

// One Learn guide that was published from the admin area, in the shape the Learn page shows.
// "?lang=jp" gives it in that language when its translation is current, and in English otherwise.
export default defineEventHandler(async (event) => {
  const guide = await publishedEditorArticle(event, getRouterParam(event, 'slug') ?? '', getQuery(event).lang)
  if (!guide) throw createError({ statusCode: 404, message: 'Article not found.' })
  setResponseHeader(event, 'Cache-Control', 'public, max-age=0, s-maxage=60')
  return guide
})
