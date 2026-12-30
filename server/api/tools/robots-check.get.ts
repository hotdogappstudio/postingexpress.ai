import { z } from 'zod'
import { analyzeRobots } from '../../../shared/utils/robotsCheck'
import { cleanDomain } from '../../../shared/utils/domain'
import { safeFetch } from '../../utils/safe-fetch'

const query = z.object({ domain: z.string().max(300).transform(cleanDomain).pipe(z.string().min(1, { error: 'Please enter a website address like yourshop.com' })) })

// Public free tool. It only downloads the visitor's own robots.txt (and checks whether an llms.txt exists), so it uses no AI
// model and no paid service. Rate limited, and the fetcher refuses private network addresses.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'robots-check', 12, 10 * 60_000)
  const { domain } = validateQuery(event, query)
  await ipLimit(event, 'robots-check', 40, 60 * 60_000)

  const get = async (path: string) => {
    for (const scheme of ['https', 'http']) {
      try {
        return await safeFetch(`${scheme}://${domain}${path}`, { timeoutMs: 8000, maxBytes: 500_000 })
      } catch (err) {
        if (scheme === 'http') throw err
      }
    }
    throw new Error('unreachable')
  }

  let robots
  try {
    robots = await get('/robots.txt')
  } catch (err) {
    throw createError({ statusCode: 422, message: `We could not reach ${domain}. ${(err as Error).message}` })
  }

  const looksLikeText = !/^\s*<(!doctype|html)/i.test(robots.body)
  const found = robots.status >= 200 && robots.status < 300 && looksLikeText
  // 4xx (no file) means "no restrictions". 5xx means the file exists but could not be read, which crawlers treat cautiously.
  const unreadable = robots.status >= 500

  const llms = await get('/llms.txt').then(r => r.status === 200 && !/^\s*<(!doctype|html)/i.test(r.body)).catch(() => false)

  // The reason under each crawler is written in the visitor's language.
  const result = analyzeRobots(found ? robots.body : '', sayFor(event))
  return {
    domain,
    robotsStatus: robots.status,
    found,
    unreadable,
    llmsTxt: llms,
    sitemaps: result.sitemaps,
    verdicts: result.verdicts,
    raw: found ? robots.body.slice(0, 6000) : ''
  }
})
