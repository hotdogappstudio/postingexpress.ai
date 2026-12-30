import { googleStatus } from '../../services/google.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return googleStatus(event, ws.accountId)
})
