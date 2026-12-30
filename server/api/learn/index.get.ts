import { publishedEditorCards } from '../../services/editor/articles'

// The Learn guides that were published from the admin area (Editor articles). The guides in content/learn are read
// by the pages themselves; the Learn hub shows both together.
// "?lang=jp" gives each guide's title and summary in that language, where its translation is current.
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'public, max-age=0, s-maxage=60')
  return publishedEditorCards(event, getQuery(event).lang)
})
