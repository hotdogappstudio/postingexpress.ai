import { searchRows } from '../../services/google.service'

// Traffic & Rivals: the long list behind a tile (what people searched, the pages seen most on Google, the pages seen
// most in Google's AI answers), for the period the page shows.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const query = await validateQuery(event, trafficRowsQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return searchRows(event, ws.accountId, query.domain, query.by, periodOf(query))
})
