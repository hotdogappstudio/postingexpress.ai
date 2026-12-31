/**
 * How search engines are told that a public page exists in several languages.
 *
 * A page that is live in more than one language says so in two places, and both are built here from the one list of
 * languages (shared/utils/uiLanguages.ts):
 *   - in the page itself: one link per language ("this page in Japanese is at /jp/pricing"), see useSeoPage;
 *   - in the sitemap: every language's address is listed, each with the same links, see server/routes/sitemap.xml.get.ts.
 *
 * Only languages that are switched on ('live') are ever named. While English is the only one, nothing is added
 * anywhere: the pages and the sitemap are exactly as they were before the website had languages.
 *
 * Everything here is plain logic with no database in it, so it can be tested on its own (scripts/test-i18n.mjs).
 */
import { UI_LANGUAGE_DEFAULT, liveUiLanguages, pathInLanguage, uiLanguage, type UiLanguage, type UiLanguageCode } from './uiLanguages'

/** What is needed of a language here: its code in the address and its name for search engines. */
type LinkLanguage = Pick<UiLanguage, 'code' | 'tag'>

/** The full address of a public page in a language: "https://www.postingexpress.ai/jp/pricing". The home page has no slash at the end. */
export function pageAddress(site: string, path: string, code: UiLanguageCode = UI_LANGUAGE_DEFAULT): string {
  const local = pathInLanguage(path, code)
  return `${site}${local === '/' ? '' : local}`
}

/** One language version of a page: the language as search engines name it ("zh-TW") and the full address. */
export interface LanguageLink { hreflang: string, href: string }

/**
 * The language versions of a public page, for search engines: one per language that is switched on, and
 * "x-default" (the one to show a reader of any other language), which is the English page.
 * Empty while only one language is switched on: there is nothing to tell.
 */
export function languageLinks(site: string, path: string, languages: readonly LinkLanguage[] = liveUiLanguages()): LanguageLink[] {
  if (languages.length < 2) return []
  return [
    ...languages.map(l => ({ hreflang: l.tag, href: pageAddress(site, path, l.code) })),
    { hreflang: 'x-default', href: pageAddress(site, path, UI_LANGUAGE_DEFAULT) }
  ]
}

/** The country added to a language that is written without one, because link previews want both: "ja" is "ja_JP". */
const PREVIEW_COUNTRY: Record<string, string> = { ja: 'JP', ko: 'KR', th: 'TH', ms: 'MY', vi: 'VN', id: 'ID', tl: 'PH' }

/**
 * The page's language as link previews (Facebook, LINE, WhatsApp) name it: "zh_TW", "ja_JP". Nothing for English:
 * the English pages never said it, and a preview without it is taken as English.
 */
export function previewLocale(code: unknown): string | undefined {
  const language = uiLanguage(code)
  if (!language || language.code === UI_LANGUAGE_DEFAULT) return undefined
  const [lang, place] = language.tag.split('-')
  const country = place ?? PREVIEW_COUNTRY[lang!]
  return country ? `${lang}_${country}` : lang
}

// ---------- The sitemap ----------

export interface SitemapEntry {
  /** The page's address on our site, without a language: "/pricing". */
  path: string
  /** How important the page is, 0 to 1. */
  priority: number
  /** The day the page last changed. Left out when it is not known: a wrong date is worse than none. */
  lastmod?: string
  /** A Learn guide that is translated: it is listed once per language, like a public page. */
  everyLanguage?: boolean
}

const xmlText = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&apos;' })[c]!)

/**
 * The sitemap as text.
 * `pages` are the public pages: each is listed once per language that is switched on, and every one of those
 * entries names all the language versions, so a search engine that reads any of them knows the others.
 * `guides` are the Learn guides. A translated one (`everyLanguage`) is listed like a public page; one that exists in
 * English only is listed once, with no language versions.
 * With English as the only language switched on, the result is exactly the sitemap from before there were languages.
 */
export function sitemapXml(site: string, pages: readonly SitemapEntry[], guides: readonly SitemapEntry[], languages: readonly LinkLanguage[] = liveUiLanguages()): string {
  const several = languages.length > 1
  const url = (loc: string, entry: SitemapEntry, links: LanguageLink[] = []) =>
    `  <url><loc>${xmlText(loc)}</loc>${entry.lastmod ? `<lastmod>${entry.lastmod}</lastmod>` : ''}<priority>${entry.priority}</priority>${links
      .map(l => `<xhtml:link rel="alternate" hreflang="${xmlText(l.hreflang)}" href="${xmlText(l.href)}"/>`).join('')}</url>`

  const lines = [
    ...pages.flatMap((p) => {
      const links = languageLinks(site, p.path, languages)
      return languages.map(l => url(pageAddress(site, p.path, l.code), p, links))
    }),
    ...guides.flatMap((g) => {
      if (!several || !g.everyLanguage) return [url(`${site}${g.path}`, g)]
      const links = languageLinks(site, g.path, languages)
      return languages.map(l => url(pageAddress(site, g.path, l.code), g, links))
    })
  ]
  // The extra name space is what allows the language links; it is only declared when there are some.
  const open = `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${several ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ''}>`
  return `<?xml version="1.0" encoding="UTF-8"?>\n${open}\n${lines.join('\n')}\n</urlset>\n`
}
