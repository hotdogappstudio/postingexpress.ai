import { z } from 'zod'
import { fillAccountCountry } from '../../../services/account.service'
import { saveSiteLocation } from '../../../services/contentSetup.service'
import { listSites } from '../../../services/sites.service'

// Changes where a website's business is and where it serves customers. Every later scan of the website uses it.
// Open to whoever may add websites or run scans: both are asked this question (when adding, or before a scan).
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  if (!ws.can('sites.add') && !ws.can('sites.scan')) {
    throw createError({ statusCode: 403, message: 'You do not have permission to do this. Ask the account owner to allow it.' })
  }
  await requirePlan(event, ws)
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  const site = id.success ? (await listSites(event, ws.accountId)).find(s => s.id === id.data) : undefined
  if (!site) throw createError({ statusCode: 404, message: 'Website not found.' })
  const place = await validateBody(event, siteLocationSchema)
  const info = await saveSiteLocation(useAdminSupabase(event), ws.accountId, site.id, place)
  await fillAccountCountry(ws.accountId, place.country)
  await logActivity(event, ws, 'site.location', `Set the location of ${site.domain} to ${info.location}${info.serviceArea !== info.location ? `, serving ${info.serviceArea}` : ''}`)
  return info
})
