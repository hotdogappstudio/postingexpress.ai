import { requirePlanUse } from '../../services/cover.service'
import { requireSocial } from '../../services/social/accounts.service'
import { setSocialAutopilot } from '../../services/social/posts.service'

// The website's switch: Autopilot writes and schedules posts each time it publishes an article.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'autopilot.toggle')
  await requirePlan(event, ws)
  await requireSocial(event, ws)
  const { domain, on } = await validateBody(event, socialAutopilotSchema)
  // Switching it on is Social Publish's work: a seat in it, and a website it works on. Switching it off is always open.
  if (on) await requirePlanUse(event, ws.accountId, 'social', { domain })
  return { autopilot: await setSocialAutopilot(event, ws, domain, on) }
})
