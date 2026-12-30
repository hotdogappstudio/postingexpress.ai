import { saveBrief } from '../../services/contentSetup.service'
import { requirePlanUse } from '../../services/cover.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  await requirePlan(event, ws)
  const input = await validateBody(event, contentBriefSchema)
  // Brand DNA is AI Content's: on an account sold in modules the person needs a seat in it, and the plan has to
  // work on this website.
  await requirePlanUse(event, ws.accountId, 'content', { domain: input.domain })
  return saveBrief(event, ws, input)
})
