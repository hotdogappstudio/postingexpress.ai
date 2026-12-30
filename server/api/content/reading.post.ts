import { retryReading } from '../../services/content/reading'

// "Try again" after the first content reading of a website failed (see server/services/content/reading.ts).
// Answers with where the reading stands now; null for a website that works from its full scans.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  await requirePlan(event, ws)
  // It spends AI money, so it is counted per account as well as per network.
  rateLimit(event, 'content-reading', 10, 60 * 60_000)
  await accountLimit(ws.accountId, 'content-reading', 10)
  const { domain } = await validateBody(event, connectionQuerySchema)
  return { reading: await retryReading(event, ws, domain) }
})
