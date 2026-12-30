/**
 * Ranks pages on a site that could host an internal link to a target URL, based on whether they already talk
 * about the target keyword. Pure rules (no AI): used by the free Internal link tools.
 */
import { hasKeyword } from './articleScore'

export type InternalLinkMatch = 'title' | 'heading' | 'description' | 'content'

export interface InternalLinkPageInput {
  url: string
  path: string
  title: string | null
  metaDescription: string | null
  headings: { level: number; text: string }[]
  text: string
  words: number
  status: number
  internalLinks: { href: string; text: string }[]
}

export interface InternalLinkCandidate {
  url: string
  path: string
  title: string | null
  score: number
  matches: InternalLinkMatch[]
  alreadyLinks: boolean
  words: number
  suggestedAnchor: string
}

/** Strip scheme, www, trailing slash and hash so two addresses for the same page compare equal. */
export function pageKey(url: string): string {
  try {
    const u = new URL(url.includes('://') ? url : `https://${url}`)
    const host = u.hostname.replace(/^www\./i, '').toLowerCase()
    const path = (u.pathname.replace(/\/+$/, '') || '/') + u.search
    return `${host}${path.toLowerCase()}`
  } catch {
    return url.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')
  }
}

function scorePage(page: InternalLinkPageInput, keyword: string, targetKey: string): InternalLinkCandidate | null {
  if (page.status >= 400) return null
  if (pageKey(page.url) === targetKey) return null

  const matches: InternalLinkMatch[] = []
  let score = 0
  const title = page.title ?? ''
  const meta = page.metaDescription ?? ''

  if (hasKeyword(title, keyword)) {
    matches.push('title')
    score += 40
  }
  if (page.headings.some(h => hasKeyword(h.text, keyword))) {
    matches.push('heading')
    score += 30
  }
  if (hasKeyword(meta, keyword)) {
    matches.push('description')
    score += 15
  }
  if (hasKeyword(page.text, keyword)) {
    matches.push('content')
    score += 15
  }

  if (!matches.length) return null

  if (page.words >= 300) score += 5
  if (page.words >= 600) score += 5

  const alreadyLinks = page.internalLinks.some(l => pageKey(l.href) === targetKey)
  if (!alreadyLinks) score += 5

  return {
    url: page.url,
    path: page.path,
    title: page.title,
    score,
    matches,
    alreadyLinks,
    words: page.words,
    suggestedAnchor: keyword.trim()
  }
}

/** Best pages on the crawl that mention the keyword and could link to the target. Highest score first. */
export function findInternalLinkCandidates(
  pages: InternalLinkPageInput[],
  keyword: string,
  targetUrl: string
): InternalLinkCandidate[] {
  const kw = keyword.trim()
  if (!kw) return []
  const targetKey = pageKey(targetUrl)
  return pages
    .map(p => scorePage(p, kw, targetKey))
    .filter((c): c is InternalLinkCandidate => !!c)
    .sort((a, b) => b.score - a.score || Number(a.alreadyLinks) - Number(b.alreadyLinks) || a.path.localeCompare(b.path))
}
