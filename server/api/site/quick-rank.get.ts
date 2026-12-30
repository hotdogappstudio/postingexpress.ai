import { z } from 'zod'
import { quickRank } from '../../services/scan/quick'

const query = z.object({
  domain: z.string().max(300).transform(cleanDomain).pipe(z.string().min(1, { error: 'Please enter a website address like yourshop.com' })),
  lang: z.string().max(24).optional().transform(v => (v?.trim() ? v.trim().slice(0, 24) : undefined))
})

// One lookup per domain every half hour, per server instance: a reload, or a second visitor checking the same
// website, gets the answer already worked out (and DataForSEO and the AI pick are not billed again). A lookup still
// running is shared too.
const KEEP_MS = 30 * 60_000
const recent = new Map<string, { at: number; ranks: Promise<QuickRank[]> }>()

/**
 * Public: the free homepage check's Google positions (/scan). Up to three keywords about what the business sells,
 * with where the website ranks for each: one DataForSEO Labs call and one small AI pick (see quickRank). Cost is
 * recorded under the feature `quick_rank`. Rate limited. `ranks` is empty when the site ranks for nothing we can
 * measure or the provider failed: the page then shows the badge without a position.
 */
export default defineEventHandler(async (event): Promise<{ ranks: QuickRank[] }> => {
  rateLimit(event, 'quick-rank', 6, 10 * 60_000)
  const { domain, lang } = validateQuery(event, query)
  setResponseHeader(event, 'Cache-Control', 'private, max-age=1800')

  const key = `${domain}|${lang ?? ''}`
  const now = Date.now()
  const kept = recent.get(key)
  if (kept && now - kept.at < KEEP_MS) return { ranks: await kept.ranks }

  await ipLimit(event, 'quick-rank', 12, 60 * 60_000)
  if (recent.size >= 300) for (const [k, value] of recent) if (now - value.at >= KEEP_MS || recent.size >= 300) recent.delete(k)
  const ranks = quickRank(domain, lang).catch((): QuickRank[] => [])
  recent.set(key, { at: now, ranks })
  // An empty answer is kept for the half hour as well, whether nothing ranks or the lookup failed (quickRank gives
  // an empty list for both), so a website that ranks for nothing is not paid for again on every reload.
  return { ranks: await ranks }
})
