import { disconnectGoogle } from '../../services/google.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.disconnect')
  await disconnectGoogle(event, ws.accountId)
  await logActivity(event, ws, 'integration.disconnect', 'Disconnected Google Search Console')
  setResponseStatus(event, 204)
  return null
})
