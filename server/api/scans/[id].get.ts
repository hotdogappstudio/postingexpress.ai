import { z } from 'zod'
import { getScan } from '../../services/scans.service'

export default defineEventHandler(async (event) => {
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Scan not found.' })
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return getScan(event, id.data, getQuery(event).detail === '1')
})
