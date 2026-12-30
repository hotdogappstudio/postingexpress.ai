import { listContentKeywords } from '../../services/contentKeywords.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain } = validateQuery(event, keywordsQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return listContentKeywords(event, ws, domain)
})
