import { z } from 'zod'
import { setSitePlatform } from '../../../services/sites.service'

// Says which tool a website is built with, so its report, fix pack and PDF show that tool's steps. Asked only of a
// website the scan could not place, and changed with the small "Change" link beside the steps.
// Open to whoever may tick fixes: the steps are theirs to follow.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'fixes.mark')
  await requirePlan(event, ws)
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Website not found.' })
  const { platform } = await validateBody(event, sitePlatformSchema)
  const site = await setSitePlatform(event, ws.accountId, id.data, platform)
  const name = platform ? GUIDE_PLATFORMS.find(p => p.id === platform)!.label : ''
  await logActivity(event, ws, 'site.platform', name ? `${site.domain}: steps are shown for ${name}` : `${site.domain}: steps follow the platform the scan found`)
  return site
})
