import { z } from 'zod'
import { getMe } from '../../../services/account.service'
import { setSiteCover } from '../../../services/cover.service'

// A tick box on Plan & billing: puts one website on a plan (SEO & GEO Scan or AI Content) or takes it off, on an
// account sold in modules. A plan works on as many websites as its own size. Ticking is always allowed while the
// plan has room; taking a covered website off is allowed once in each allowance month for each plan (see
// setSiteCover). Open to whoever may change the plan. Answers the whole account, so every page shows the new choice.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'billing.plan')
  rateLimit(event, 'site-cover', 60, 10 * 60_000)
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Website not found.' })
  const { plan, covered } = await validateBody(event, siteCoverSchema)
  await setSiteCover(event, ws, id.data, plan, covered)
  return getMe(event, ws.user)
})
