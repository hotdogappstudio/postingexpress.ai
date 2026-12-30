import { getSetup } from '../../services/contentSetup.service'
import { openReadingFor } from '../../services/content/reading'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain } = validateQuery(event, connectionQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  // `reading`: where the website's content reading stands, for a website AI Content works on without SEO & GEO
  // Scan (null for every other). Opening Brand DNA is one of the moments its first reading is started.
  const [setup, reading] = await Promise.all([getSetup(event, ws, domain), openReadingFor(event, ws, domain)])
  return { ...setup, reading }
})
