import { requireSocial } from '../../services/social/accounts.service'
import { getSocialState } from '../../services/social/posts.service'

// Everything the Social tab shows for one website: its posts, the accounts it is connected to, and the written
// articles posts can be made from.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  await requirePlan(event, ws)
  await requireSocial(event, ws)
  const { domain } = validateQuery(event, socialDomainSchema)
  return getSocialState(event, ws, domain)
})
