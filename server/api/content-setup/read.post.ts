import { rereadWebsite } from '../../services/contentSetup.service'
import { requirePlanUse } from '../../services/cover.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  await requirePlan(event, ws)
  rateLimit(event, 'content-read', 10, 60 * 60_000)
  await accountLimit(ws.accountId, 'content-read', 10)
  const { domain } = await validateBody(event, planArticlesSchema)
  // Brand DNA is AI Content's: on an account sold in modules the person needs a seat in it, and the plan has to
  // work on this website.
  await requirePlanUse(event, ws.accountId, 'content', { domain })
  return rereadWebsite(event, ws, domain)
})
