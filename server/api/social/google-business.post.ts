import { connectGoogleBusiness, requireSocial, socialPublishAllowed } from '../../services/social/accounts.service'

// Uses the business the website chose in the Local tab for Google Business Profile updates.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  await requirePlan(event, ws)
  await requireSocial(event, ws)
  if (!(await socialPublishAllowed('google_business', ws.accountId, event))) throw createError({ statusCode: 404, message: 'This network cannot be connected yet.' })
  const { domain } = await validateBody(event, socialDomainSchema)
  await connectGoogleBusiness(event, ws, domain)
  return { ok: true }
})
