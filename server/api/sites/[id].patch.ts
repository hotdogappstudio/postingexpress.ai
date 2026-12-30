import { z } from 'zod'
import { updateSite } from '../../services/sites.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'autopilot.toggle')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Website not found.' })
  const patch = await validateBody(event, updateSiteSchema)
  const site = await updateSite(event, ws.accountId, id.data, patch)
  const changes = [
    patch.autopilot !== undefined ? `Autopilot ${patch.autopilot ? 'on' : 'paused'}` : '',
    patch.autoPublish !== undefined ? (patch.autoPublish ? 'articles publish by themselves' : 'articles wait for approval') : ''
  ].filter(Boolean).join(', ')
  await logActivity(event, ws, 'site.autopilot', `${site.domain}: ${changes}`)
  return site
})
