import { getSettings } from '../../services/account.service'

export default defineEventHandler(async (event): Promise<AccountSettings> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return getSettings(event, ws)
})
