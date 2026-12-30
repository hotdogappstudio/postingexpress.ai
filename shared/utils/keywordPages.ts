/**
 * The page a keyword idea is meant for.
 *
 * The written keyword plan of a full scan names a page for every keyword: one of the website's own pages, or a page
 * the plan suggests making (see the keyword part of server/services/scan/analyze.ts). The dashboard showed both as
 * "use on /page", so an owner went looking for pages that were never there: on our own website three of the six
 * pages on the first screen did not exist (December 2026). These two tell them apart.
 *
 * Plain logic with no database in it, so it can be tested on its own (scripts/test-insights.mjs).
 */
import { phrase } from './phrases'

/**
 * The kind of search a keyword is, as the keyword plan names it, in words a page can translate: show it with
 * `tx(KEYWORD_INTENT_LABEL[k.intent] ?? k.intent)`.
 */
export const KEYWORD_INTENT_LABEL: Record<string, string> = {
  informational: phrase('informational'),
  commercial: phrase('commercial'),
  transactional: phrase('transactional'),
  navigational: phrase('navigational'),
  local: phrase('local')
}

/**
 * The path of a page's address, written one way, so "/Pricing/" and "https://shop.com/pricing?ref=1" are the same
 * page. Null for text that is not an address ("a new page about delivery").
 */
export function pagePathKey(address: string | null | undefined): string | null {
  // The address is the first word: the plan sometimes adds a note after it, "/ (homepage)".
  const text = (address ?? '').trim().split(/\s/)[0] ?? ''
  let path: string
  if (/^https?:\/\//i.test(text)) {
    try { path = new URL(text).pathname } catch { return null }
  } else if (text.startsWith('/')) {
    path = text.split(/[?#]/)[0]!
  } else {
    return null
  }
  try { path = decodeURI(path) } catch { /* Not valid escaping: compared as it is written. */ }
  return path.toLowerCase().replace(/\/+$/, '') || '/'
}

/**
 * True when `landingPage` is an address and no page the scan knows has it. `knownPages` are the addresses of the
 * pages the scan read and of the pages it found ranking on Google.
 * False when there is nothing to hold it against, so "new page" is never said on a guess.
 */
export function isPageToMake(landingPage: string | null | undefined, knownPages: (string | null | undefined)[]): boolean {
  const wanted = pagePathKey(landingPage)
  if (!wanted) return false
  const known = new Set(knownPages.map(pagePathKey).filter(path => path != null))
  return known.size > 0 && !known.has(wanted)
}
