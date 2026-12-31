import { languageLinks, pageAddress, previewLocale } from '~~/shared/utils/languageLinks'

interface SeoText { title: string; description: string }

interface SeoPageOptions {
  /** Path on our own site, e.g. "/learn/what-is-seo". Used for the canonical link and og:url, and to find the page's text. */
  path: string
  /**
   * Leave both out for the pages listed in shared/utils/sitePages.ts: their title and description are written there.
   * Pages that are not in the list (a Learn guide) pass their own.
   */
  title?: string
  description?: string
  /**
   * Share-card picture (Open Graph / Twitter). A path on this site ("/og.jpg") or a full URL. Left out, every public
   * page uses /og.jpg so messaging apps and social feeds show a branded preview instead of a blank card.
   */
  image?: string
  /** What the page fills into its text: `{ guides: 14 }` turns "{guides} free guides" into "14 free guides". */
  values?: Record<string, string | number>
  type?: 'website' | 'article'
  /**
   * Full structured-data objects (schema.org). Each becomes its own JSON-LD script. As a function it is given the
   * title and description the page ends up with, for structured data that repeats them.
   */
  jsonLd?: Record<string, unknown>[] | ((seo: SeoText) => Record<string, unknown>[])
  published?: string
  updated?: string
  noindex?: boolean
  /**
   * The page's content exists in English only (a Learn guide that has no translation yet). Opened at another
   * language's address (/jp/learn/what-is-seo) it is the English guide inside a translated frame, so search engines
   * are told that the English address is the real one, and the title and description stay English like the guide.
   */
  englishOnly?: boolean
  /**
   * For a page that is not in the list of public pages but can be read in every language that is switched on (a Learn
   * guide with its translations): search engines are told about each language's address, as for the listed pages.
   */
  everyLanguage?: boolean
}

const DEFAULT_SHARE_IMAGE = '/og.jpg'

/** Turn a site path or full URL into the absolute address Open Graph and Twitter need. */
const shareImageUrl = (site: string, image?: string) => {
  const src = image || DEFAULT_SHARE_IMAGE
  if (/^https?:\/\//i.test(src)) return src
  return `${site}${src.startsWith('/') ? src : `/${src}`}`
}

/** JSON-LD goes inside a <script>, so "<" is escaped to stop text like "</script>" from ending it early. */
const safeJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c')

export function useSiteUrl() {
  return String(useRuntimeConfig().public.siteUrl || 'https://www.postingexpress.ai').replace(/\/$/, '')
}

/**
 * What staff saved for the public pages in the admin area (Website → Pages), by the address the page was opened at.
 * "/pricing" holds the page as asked for in English; "/zh-tw/pricing" holds the same page as asked for in Traditional
 * Chinese, which comes with the translations of what staff wrote. So one language's answer is never used for another.
 * Filled for the page being opened by the `site-content` route middleware, before the page is drawn.
 */
export const useSitePages = () => useState<Record<string, SitePageSaved>>('site-pages', () => ({}))

/** The language named by the address being shown: "zh-tw" at /zh-tw/pricing, English at /pricing and on private pages. */
export function useAddressLanguage() {
  const route = useRoute()
  return computed<UiLanguageCode>(() => languageOfPath(route.path) ?? UI_LANGUAGE_DEFAULT)
}

/** What staff saved for one public page, as asked for in the language of the address being shown. `path` is the page's English address ("/pricing"). */
export function useSitePageSaved(path: string) {
  const pages = useSitePages()
  const language = useAddressLanguage()
  return computed<SitePageSaved | undefined>(() => pages.value[pathInLanguage(cleanPagePath(path), language.value)])
}

/**
 * One piece of a public page (a line of its text, its title or its description) in the reader's language.
 * `english` is what is published now: what staff saved, or else the original written in the site's code.
 *   - What staff wrote is translated when they publish it; those translations arrive with the page (`saved.translations`).
 *   - Everything else is in the website's own translation files, like the rest of the website's text (tx).
 *   - With no translation in either place the English is shown, so nothing is ever blank.
 * In English this gives back exactly what it was given.
 */
export function pageTextInLanguage(english: string, saved?: SitePageSaved): string {
  const own = saved?.translations
  const found = own && Object.hasOwn(own, english) ? own[english] : undefined
  return typeof found === 'string' && found ? found : tx(english)
}

/**
 * The same as pageTextInLanguage, for text that is also asked for after the page has been drawn: a page's title and
 * description are read when its <head> is put together, which on the server is a moment when the reader's language
 * can no longer be looked up (everything would come out in English). So on the server the texts that will be asked
 * for (`known`) are looked up straight away, while the page is being set up, and remembered. In the browser the
 * language can always be looked up, so nothing is remembered there.
 */
export function usePageTextInLanguage(saved: Ref<SitePageSaved | undefined>, known: () => string[]) {
  if (import.meta.client) return (english: string) => pageTextInLanguage(english, saved.value)
  const ready = new Map(known().map(english => [english, pageTextInLanguage(english, saved.value)]))
  return (english: string) => ready.get(english) ?? pageTextInLanguage(english, saved.value)
}

/**
 * Title, description, canonical, Open Graph, Twitter card and structured data for one public page, and the links
 * that tell search engines about the page in the other languages (see shared/utils/languageLinks.ts).
 * The text staff saved in the admin area wins over the text in the code. Returns the title and description in use.
 */
export function useSeoPage(opts: SeoPageOptions) {
  const site = useSiteUrl()
  const addressLanguage = useAddressLanguage()
  // The language search engines are told this page is in: the one its address names.
  const language = computed<UiLanguageCode>(() => (opts.englishOnly ? UI_LANGUAGE_DEFAULT : addressLanguage.value))
  // The page's own address in that language: https://www.postingexpress.ai/zh-tw/pricing.
  const url = computed(() => pageAddress(site, opts.path, language.value))
  const saved = useSitePageSaved(opts.path)
  const original = sitePage(opts.path)
  const say = usePageTextInLanguage(saved, () => [saved.value?.title ?? original?.title ?? '', saved.value?.description ?? original?.description ?? ''])

  const seo = computed<SeoText>(() => {
    // Staff's wording first, then the page's own (a Learn guide), then the one in the list of public pages. Staff's
    // and the list's are shown in the reader's language; what the page hands over itself is shown as it is.
    const pick = (kind: 'title' | 'description') => {
      const fromStaff = saved.value?.[kind]
      const english = fromStaff ?? opts[kind] ?? original?.[kind] ?? ''
      // A translated guide hands over its own translated title. Staff's English wording replaces it only when it came
      // with a translation of its own; without one the guide's translated title is better than an English one.
      const staffUntranslated = fromStaff !== undefined && opts[kind] !== undefined && language.value !== UI_LANGUAGE_DEFAULT && !Object.hasOwn(saved.value?.translations ?? {}, fromStaff)
      if (staffUntranslated && !opts.englishOnly) return fillPageText(opts[kind]!, opts.values)
      const asItIs = opts.englishOnly || (fromStaff === undefined && opts[kind] !== undefined)
      return fillPageText(asItIs ? english : say(english), opts.values)
    }
    return { title: pick('title'), description: pick('description') }
  })
  const title = () => seo.value.title || undefined
  const description = () => seo.value.description || undefined

  // The page in every language that is switched on, for search engines. Pages from the list of public pages have
  // language versions, and so does a translated Learn guide; a page says so only when it may be listed itself. Empty while English is the only
  // language switched on.
  const versions = computed(() => ((original || opts.everyLanguage) && !opts.englishOnly && !opts.noindex && isLiveUiLanguage(language.value) ? languageLinks(site, original?.path ?? opts.path) : []))

  const image = () => shareImageUrl(site, opts.image)

  useSeoMeta({
    title,
    description,
    ogTitle: title,
    ogDescription: description,
    ogUrl: () => url.value,
    ogImage: image,
    // The language of the page for link previews ("zh_TW"). English pages do not say it, as before.
    ogLocale: () => previewLocale(language.value),
    ogType: opts.type ?? 'website',
    ogSiteName: 'PostingExpress.ai',
    twitterCard: 'summary_large_image',
    twitterTitle: title,
    twitterDescription: description,
    twitterImage: image,
    articlePublishedTime: opts.published,
    articleModifiedTime: opts.updated,
    robots: opts.noindex ? 'noindex, nofollow' : undefined
  })

  useHead(() => ({
    link: [{ rel: 'canonical', href: url.value }, ...versions.value.map(v => ({ rel: 'alternate' as const, hreflang: v.hreflang, href: v.href }))],
    script: (typeof opts.jsonLd === 'function' ? opts.jsonLd(seo.value) : opts.jsonLd ?? []).map(data => ({ type: 'application/ld+json', innerHTML: safeJson(data) }))
  }))

  return seo
}

export const breadcrumbLd = (site: string, crumbs: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${site}${c.path}` }))
})

export const faqLd = (faq: { q: string; a: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))
})
