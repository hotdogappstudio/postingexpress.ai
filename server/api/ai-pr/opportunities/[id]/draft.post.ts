import { requireAiPr } from '../../../../services/aiPr/access'
import { prepareOutreach } from '../../../../services/aiPr/draft'

// "Prepare outreach": look up a public contact on the cited page, then write a localized draft from Brand DNA.
// Nothing is sent from PostingExpress.ai. The customer copies the draft and sends or posts it themselves.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'pr.send')
  rateLimit(event, 'ai-pr-draft', 12, 60 * 60_000)
  await accountLimit(ws.accountId, 'ai-pr-draft', 12)
  await requirePlan(event, ws)
  await requireAiPr(event, ws)
  const id = getRouterParam(event, 'id') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 404, message: 'Opportunity not found.' })
  return prepareOutreach(event, ws, id)
})
