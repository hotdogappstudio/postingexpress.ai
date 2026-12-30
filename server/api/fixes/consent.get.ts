import { hasCodeConsent } from '../../services/fixes.service'

// Whether the person asking has agreed to the warning above this website's code fixes (Level 2 of the report).
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain } = validateQuery(event, fixStatusQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return hasCodeConsent(event, ws, domain)
})
