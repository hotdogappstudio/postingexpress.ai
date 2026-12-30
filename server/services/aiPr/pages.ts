import { parse } from 'node-html-parser'
import { extractContacts, citationPageText, languageFromPage, pageMentionsBrand, findBacklink, type ExtractedContact } from '../../../shared/utils/aiPr'
import { safeFetch } from '../../utils/safe-fetch'

const PAGE_TIMEOUT_MS = 8_000
const PAGE_MAX_BYTES = 800_000

export interface FetchedPage {
  url: string
  status: number
  html: string
  text: string
}

/** GET a public page. Null when it cannot be read: private host, timeout, or not HTML. */
export async function fetchPublicPage(url: string): Promise<FetchedPage | null> {
  try {
    const res = await safeFetch(url, { timeoutMs: PAGE_TIMEOUT_MS, maxBytes: PAGE_MAX_BYTES })
    const type = res.headers.get('content-type') ?? ''
    if (res.status >= 400) return { url: res.url, status: res.status, html: res.body, text: citationPageText(res.body) }
    if (type && !/html|xml|text\/plain/i.test(type) && res.body && !res.body.includes('<')) {
      return { url: res.url, status: res.status, html: '', text: '' }
    }
    return { url: res.url, status: res.status, html: res.body, text: citationPageText(res.body) }
  } catch (err) {
    console.warn('[ai-pr] fetch', url, (err as Error).message)
    return null
  }
}

export function inspectPage(page: FetchedPage, brand: string, domain: string, fallbackLanguage: string) {
  return {
    brandPresent: page.html ? pageMentionsBrand(page.html, brand, domain) : false,
    language: page.html ? languageFromPage(page.html, page.url, fallbackLanguage) : fallbackLanguage,
    contacts: page.html ? extractContacts(page.html, page.url) : { name: null, email: null, submissionUrl: null } as ExtractedContact,
    backlink: page.html ? findBacklink(page.html, domain) : { hasBacklink: false, linkRel: null }
  }
}

/** Contact, about and submit pages, when the cited page itself has no public email. */
export async function fetchContactPages(pageUrl: string): Promise<FetchedPage[]> {
  let origin = ''
  try { origin = new URL(pageUrl).origin } catch { return [] }
  const paths = ['/contact', '/contact-us', '/about', '/about-us', '/submit', '/write-for-us']
  const pages: FetchedPage[] = []
  for (const path of paths) {
    const got = await fetchPublicPage(`${origin}${path}`)
    if (got?.html) pages.push(got)
    if (pages.length >= 2) break
  }
  return pages
}

export function firstContact(pages: FetchedPage[]): ExtractedContact {
  const merged: ExtractedContact = { name: null, email: null, submissionUrl: null }
  for (const page of pages) {
    const c = extractContacts(page.html, page.url)
    merged.name ??= c.name
    merged.email ??= c.email
    merged.submissionUrl ??= c.submissionUrl
    if (merged.email && merged.submissionUrl) break
  }
  return merged
}

/** Visible text of the page, shortened for the draft prompt. */
export function pageExcerpt(html: string, max = 2500): string {
  try {
    const root = parse(html)
    root.querySelectorAll('script,style,noscript,svg').forEach(n => n.remove())
    return citationPageText(root.toString()).slice(0, max)
  } catch {
    return citationPageText(html).slice(0, max)
  }
}
