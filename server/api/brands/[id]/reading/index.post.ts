import { startReading } from '../../../../services/brandReading.service'

/** Starts reading the brand's website. The answer comes at once; the page then asks how far it is. */
export default defineEventHandler(async (event) => {
  const { ws, id } = await requireBrandEditor(event)
  rateLimit(event, 'brand-reading', 10, 10 * 60_000)
  const { name, website } = await startReading(event, ws, id)
  await logActivity(event, ws, 'brand.read', `${website} for ${name}`)
  setResponseStatus(event, 202)
  return { started: true }
})
