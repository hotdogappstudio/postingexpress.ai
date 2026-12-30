import { z } from 'zod'
import { quickCheck } from '../../services/scan/quick'

const query = z.object({ domain: z.string().max(300).transform(cleanDomain).pipe(z.string().min(1, { error: 'Please enter a website address like yourshop.com' })) })

// What was read in the last ten minutes, so a reload (or coming back from a Google login) does not download the
// website again. Per server instance, and small: it only spares the visitor's website and our limits.
const KEEP_MS = 10 * 60_000
const recent = new Map<string, { at: number; facts: QuickFacts | null }>()

// Public and free downloads: the homepage check a visitor sees before signing up (/scan). It only downloads a few
// small files from the website they typed (see server/services/scan/quick.ts), so it uses no AI model. Google
// position is a separate paid lookup (/api/site/quick-rank). Rate limited, and the fetcher refuses private network
// addresses. `facts` is null when the website could not be read in time: the page then shows the check list without
// results.
export default defineEventHandler(async (event): Promise<{ domain: string; facts: QuickFacts | null }> => {
  rateLimit(event, 'quick-check', 10, 10 * 60_000)
  const { domain } = validateQuery(event, query)
  setResponseHeader(event, 'Cache-Control', 'private, max-age=600')

  const now = Date.now()
  const kept = recent.get(domain)
  if (kept && now - kept.at < KEEP_MS) return { domain, facts: kept.facts }

  await ipLimit(event, 'quick-check', 30, 60 * 60_000)
  const facts = await quickCheck(domain)
  if (recent.size >= 500) for (const [key, value] of recent) if (now - value.at >= KEEP_MS || recent.size >= 500) recent.delete(key)
  recent.set(domain, { at: now, facts })
  return { domain, facts }
})
