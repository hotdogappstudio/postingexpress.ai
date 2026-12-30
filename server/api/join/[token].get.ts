import { inviteInfo } from '../../services/team.service'

// Public: what the invited person sees before choosing a password.
export default defineEventHandler(async (event): Promise<InviteInfo> => {
  rateLimit(event, 'join', 30, 10 * 60_000)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return inviteInfo(event, String(getRouterParam(event, 'token') ?? ''))
})
