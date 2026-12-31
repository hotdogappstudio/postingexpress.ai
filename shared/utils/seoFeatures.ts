import { pathWithoutLanguage } from './uiLanguages'

/**
 * The one switch for the parts copied from SEOExpress.ai that a social media product does not need: website scans,
 * Google rankings, AI Visibility, traffic, articles, blog publishing, AI PR, SEO guides and SEO tools.
 *
 * Off: nobody can see or open them (menu, public website, sitemap, a typed address), their server addresses answer
 * "not found", and their timed jobs do nothing, so they cost nothing and send no email. Nothing is deleted: the code
 * and the tables stay until the owner decides at the end of the project. The full list, with what happens to each
 * part, is docs/SEO_LEFTOVERS.md.
 *
 * New code never depends on a part listed here.
 */
export const SEO_FEATURES_LIVE: boolean = false

/** Closed pages. Everything under the address is closed too (/app/content closes /app/content/<id>). */
export const SEO_PAGES = [
  // Customer dashboard.
  '/app/seo', '/app/ai-visibility', '/app/traffic', '/app/local', '/app/content', '/app/pr', '/app/reports', '/app/report', '/app/apps',
  // Not SEO, but it only turns articles into posts. Channels and campaigns take its place (docs/ROADMAP.md, steps 5 to 8).
  '/app/social',
  // Public website. /integrations comes back with the first social network, /learn with the first guide about posting.
  '/results', '/research', '/tools', '/learn', '/integrations', '/changelog', '/dashboard',
  // The SEO website check. "Get started" is /start now. /scan stays open by its address: it holds the only sign-up with a
  // plan until the new one is built, and nothing on the website links to it.
  '/free-check'
] as const

/** Closed below the address only: /customer-stories (the reviews) stays, the SEO studies under it do not. */
export const SEO_SUBPAGES = ['/customer-stories'] as const

/** Closed server addresses, with everything under them. */
export const SEO_API = [
  '/api/scans', '/api/articles', '/api/ai-pr', '/api/content', '/api/content-setup', '/api/connections', '/api/embed', '/api/fixes',
  '/api/google', '/api/learn', '/api/tools', '/api/social', '/embed'
] as const

/** Under a closed address, but still needed: Plan & billing counts what the old plans include. Read only, no cost. */
export const SEO_API_OPEN = ['/api/scans/usage', '/api/articles/usage'] as const

/** Closed timed jobs, by their name in /api/cron/<job>. */
export const SEO_JOBS = ['autopilot-run', 'reports-send', 'scan-queue', 'scan-lead-remind', 'content-read', 'blogs-keep-alive', 'ai-pr-verify'] as const

const clean = (path: string) => path.split(/[?#]/)[0]!.replace(/\/{2,}/g, '/').replace(/\/$/, '').toLowerCase() || '/'
const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`)

/** Whether a page is switched off. Takes any way of writing it: "/jp/results", "/results/", "/learn?level=beginner". */
export function seoPageClosed(path: string, live = SEO_FEATURES_LIVE): boolean {
  if (live) return false
  const page = clean(pathWithoutLanguage(clean(path)))
  return SEO_PAGES.some(p => under(page, p)) || SEO_SUBPAGES.some(p => page !== p && under(page, p))
}

/** Whether a server address is switched off. */
export function seoApiClosed(path: string, live = SEO_FEATURES_LIVE): boolean {
  if (live) return false
  const address = clean(path)
  return SEO_API.some(p => under(address, p)) && !(SEO_API_OPEN as readonly string[]).includes(address)
}

/** Whether a timed job is switched off. */
export const seoJobClosed = (job: string, live = SEO_FEATURES_LIVE): boolean => !live && (SEO_JOBS as readonly string[]).includes(job)
