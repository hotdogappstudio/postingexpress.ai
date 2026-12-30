import { requireAiPr } from '../../services/aiPr/access'
import { getAiPrState } from '../../services/aiPr/state'

// Everything the AI PR tab shows for one website: citation gaps, drafts and mention checks.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  await requirePlan(event, ws)
  await requireAiPr(event, ws)
  const { domain } = validateQuery(event, socialDomainSchema)
  return getAiPrState(event, ws, domain)
})
