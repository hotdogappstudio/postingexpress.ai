import { z } from 'zod'
import { cleanDomain } from '../../../shared/utils/domain'
import { findInternalLinkCandidates } from '../../../shared/utils/internalLinkFind'
import { crawlSite } from '../../services/scan/crawl'

const body = z.object({
  keyword: z.string().trim().min(1, { error: 'Please enter a target keyword.' }).max(120, { error: 'Please keep the keyword under 120 characters.' }),
  url: z.string().trim().min(1, { error: 'Please enter the target page URL.' }).max(500, { error: 'Please keep the URL under 500 characters.' })
})

function parseTarget(raw: string): { host: string; targetUrl: string } {
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  let parsed: URL
  try {
    parsed = new URL(withScheme)
  } catch {
    throw createError({ statusCode: 422, message: 'Please enter a full page address like https://yourshop.com/blog/guide.' })
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw createError({ statusCode: 422, message: 'Please enter a full page address like https://yourshop.com/blog/guide.' })
  }
  parsed.hash = ''
  const host = cleanDomain(parsed.hostname)
  if (!host) {
    throw createError({ statusCode: 422, message: 'Please enter a full page address like https://yourshop.com/blog/guide.' })
  }
  return { host, targetUrl: parsed.toString() }
}

// Public free tool. Crawls the visitor's own site (same host as the target URL) and ranks pages that mention the
// keyword — no AI model and no paid service. Rate limited; the crawl uses safeFetch (public hosts only).
export default defineEventHandler(async (event) => {
  rateLimit(event, 'internal-link-find', 6, 10 * 60_000)
  const { keyword, url } = await validateBody(event, body)
  const { host, targetUrl } = parseTarget(url)
  await ipLimit(event, 'internal-link-find', 20, 60 * 60_000)

  let crawl
  try {
    crawl = await crawlSite(host, { maxPages: 20, maxLinkChecks: 0 })
  } catch (err) {
    throw createError({ statusCode: 422, message: `We could not reach ${host}. ${(err as Error).message}` })
  }

  const candidates = findInternalLinkCandidates(crawl.pages, keyword, targetUrl)

  return {
    keyword: keyword.trim(),
    targetUrl,
    host: crawl.host,
    pagesChecked: crawl.pages.length,
    candidates
  }
})
