import { getMeOrReject } from '../../services/account.service'
import { acceptInvite } from '../../services/team.service'

// Public: creates the login for an invited person, joins the account and signs them in.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'join', 10, 10 * 60_000)
  const input = await validateBody(event, joinSchema)
  await ipLimit(event, 'join', 20, 60 * 60_000)
  deleteCookie(event, SESSION_ONLY_COOKIE, { path: '/' })
  const user = await acceptInvite(event, String(getRouterParam(event, 'token') ?? ''), input)
  event.context.user = user
  return getMeOrReject(event, user)
})
