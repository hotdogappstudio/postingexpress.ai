import type { H3Event } from 'h3'

/**
 * Public marketing pages that belong in the sitemap and llms.txt. Private app pages are deliberately not listed.
 * Built from the one list of public pages (shared/utils/sitePages.ts): `title` is the page's short name and
 * `description` its one-line summary, which is what llms.txt shows. The switched-off SEO pages are left out.
 */
export const PUBLIC_PAGES: { path: string; title: string; description: string; priority: number }[] =
  SITE_PAGES.filter(p => !seoPageClosed(p.path)).map(p => ({ path: p.path, title: p.name, description: p.summary, priority: p.priority }))

export function publicSiteUrl(event: H3Event) {
  return String(useRuntimeConfig(event).public.siteUrl || 'https://www.postingexpress.ai').replace(/\/$/, '')
}
