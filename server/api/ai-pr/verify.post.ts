import { requireAiPr } from '../../services/aiPr/access'
import { verifySiteSent } from '../../services/aiPr/verify'
import { siteForAiPr } from '../../services/aiPr/quota'

// Check this website's sent opportunities now: is the brand on the page, and is there a backlink?
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'pr.send')
  rateLimit(event, 'ai-pr-verify', 6, 60 * 60_000)
  await accountLimit(ws.accountId, 'ai-pr-verify', 6)
  await requirePlan(event, ws)
  await requireAiPr(event, ws)
  const { domain } = await validateBody(event, socialDomainSchema)
  const site = await siteForAiPr(event, ws, domain)
  return verifySiteSent(site.id)
})
