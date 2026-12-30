import { z } from 'zod'
import { quickSpeed } from '../../services/scan/quick'

const query = z.object({ home: z.string().max(400).transform(homeAddress).pipe(z.string().min(1, { error: 'Please enter a website address like yourshop.com' })) })

// One test per homepage every half hour, per server instance: a reload, or a second visitor checking the same
// website, gets the answer Google already gave. A test still running is shared too, not started twice.
const KEEP_MS = 30 * 60_000
const recent = new Map<string, { at: number; speed: Promise<QuickSpeed | null> }>()

// Public and free: Google's speed test of the homepage a visitor just checked (/scan). It answers in about ten
// seconds for a light homepage and is given up after a minute. No AI model and no paid service: Google PageSpeed Insights costs nothing, but it has a daily allowance that
// the scans of paying customers share, so this is limited per visitor and, in the database, per network.
// `speed` is null when Google could not test the page in time: the page then says the scan measures it.
export default defineEventHandler(async (event): Promise<{ speed: QuickSpeed | null }> => {
  rateLimit(event, 'quick-speed', 6, 10 * 60_000)
  const { home } = validateQuery(event, query)
  setResponseHeader(event, 'Cache-Control', 'private, max-age=1800')

  const now = Date.now()
  const kept = recent.get(home)
  if (kept && now - kept.at < KEEP_MS) return { speed: await kept.speed }

  await ipLimit(event, 'quick-speed', 12, 60 * 60_000)
  if (recent.size >= 300) for (const [key, value] of recent) if (now - value.at >= KEEP_MS || recent.size >= 300) recent.delete(key)
  const speed = quickSpeed(home).catch(() => null)
  recent.set(home, { at: now, speed })
  const result = await speed
  // A test Google could not finish is asked for again next time, not remembered for half an hour.
  if (!result && recent.get(home)?.speed === speed) recent.delete(home)
  return { speed: result }
})
