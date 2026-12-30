import { listMetaPages, requireSocial } from '../../services/social/accounts.service'

// The Facebook Pages to choose from, after approving with a Facebook account that manages several.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  await requireSocial(event, ws)
  const { domain } = validateQuery(event, socialDomainSchema)
  return { pages: await listMetaPages(event, ws, domain) }
})
