import { getArticleRoom } from '../../services/articles.service'

// For the "Add to calendar" step in the keyword picker: the coming months and how many more articles this website
// takes in each, so the step can show the days the picked keywords will go on before anything is added.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain, from } = validateQuery(event, articleRoomQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return getArticleRoom(event, ws, domain, from)
})
