import { chooseMetaPage, requireSocial } from '../../services/social/accounts.service'

// Sets the Facebook Page posts go to (and the Instagram account linked to it).
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  await requirePlan(event, ws)
  await requireSocial(event, ws)
  const { domain, pageId } = await validateBody(event, socialMetaPageSchema)
  await chooseMetaPage(event, ws, domain, pageId)
  return { ok: true }
})
