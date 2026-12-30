import { z } from 'zod'
import { removeSite } from '../../services/sites.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'sites.remove')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Website not found.' })
  const domain = await removeSite(event, ws.accountId, id.data)
  await logActivity(event, ws, 'site.remove', `Removed ${domain}`)
  setResponseStatus(event, 204)
  return null
})
