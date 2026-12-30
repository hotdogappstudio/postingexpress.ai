import type { PublishNetworkId } from '../../../shared/utils/socialNetworks'
import { disconnectSocial, requireSocial } from '../../services/social/accounts.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.disconnect')
  await requireSocial(event, ws)
  const { domain, network } = await validateBody(event, socialNetworkSchema)
  await disconnectSocial(event, ws, domain, network as PublishNetworkId)
  return { ok: true }
})
