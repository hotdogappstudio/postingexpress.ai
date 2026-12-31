import { phrase } from './phrases'
import type { PlanId } from './plans'

/** Third-party pages AI assistants cite, grouped by the kind of outreach that fits them. */
export type AiPrSourceType = 'directory' | 'listicle' | 'community' | 'editorial'
export type AiPrActionType = 'directory_kit' | 'pitch_email' | 'community_reply' | 'mini_study'
export type AiPrStatus = 'open' | 'drafted' | 'sent' | 'listed' | 'dismissed'
export type AiPrSendMethod = 'mailto_copy' | 'manual_post'

export const AI_PR_SOURCE_TYPES: readonly AiPrSourceType[] = ['directory', 'listicle', 'community', 'editorial']
export const AI_PR_STATUSES: readonly AiPrStatus[] = ['open', 'drafted', 'sent', 'listed', 'dismissed']
/**
 * Whether customers can open the AI PR tab. Off: the tab stays "Coming soon" and cannot be pressed, except on
 * the testing account the owner tries new tabs on (server/utils/earlyTabs.ts).
 */
export const AI_PR_LIVE: boolean = false

/**
 * Monthly numbers for the AI PR tab. `null` means the plan has no cap.
 * Explore / Growth / Accelerate, as decided for this first release.
 */
export interface AiPrLimits {
  gaps: number | null
  directoryKits: number | null
  drafts: number
  tracked: number
}
export const AI_PR_LIMITS: Record<PlanId, AiPrLimits> = {
  starter: { gaps: 15, directoryKits: 5, drafts: 5, tracked: 10 },
  growth: { gaps: 50, directoryKits: 20, drafts: 25, tracked: 50 },
  agency: { gaps: null, directoryKits: null, drafts: 100, tracked: 250 }
}
export const aiPrLimits = (plan: PlanId): AiPrLimits => AI_PR_LIMITS[plan]

export const AI_PR_SOURCE_LABEL: Record<AiPrSourceType, string> = {
  directory: phrase('Directories'),
  listicle: phrase('Listicles'),
  community: phrase('Communities'),
  editorial: phrase('Editorial')
}
export const AI_PR_STATUS_LABEL: Record<AiPrStatus, string> = {
  open: phrase('Open'),
  drafted: phrase('Draft ready'),
  sent: phrase('Sent'),
  listed: phrase('Listed'),
  dismissed: phrase('Dismissed')
}

const SKIP_HOSTS = [
  'chatgpt.com', 'chat.openai.com', 'openai.com', 'gemini.google.com', 'bard.google.com',
  'perplexity.ai', 'claude.ai', 'anthropic.com', 'deepseek.com', 'x.ai', 'grok.x.ai',
  'copilot.microsoft.com', 'bing.com', 'google.com', 'google.co.jp', 'google.com.hk',
  'youtube.com', 'youtu.be', 'webcache.googleusercontent.com'
]

const DIRECTORY_HINTS = [
  'directory', 'directories', 'yellowpages', 'yellow-pages', 'yp.com', 'yelp.', 'tripadvisor.',
  'foursquare.', 'hotfrog.', 'brownbook.', 'cylex.', 'cybo.', 'tuugo.', 'opendi.',
  'clutch.co', 'g2.com', 'capterra.', 'getapp.', 'softwareadvice.', 'goodfirms.',
  'crunchbase.', 'producthunt.', 'alternativeto.', 'saashub.', 'sourceforge.',
  'kompass.', 'europages.', 'thomasnet.', 'manta.', 'bbb.org', 'chamberofcommerce.',
  'hotpepper.', 'tabelog.', 'gnavi.', 'retty.me', 'gurunavi.', 'dianping.', 'openrice.',
  'chope.', 'hungrygowhere.', 'burpple.', 'zomato.', 'wongnai.', 'pergikuliner.',
  'add-listing', 'addlisting', 'submit-listing', 'get-listed', 'list-your-business'
]
const COMMUNITY_HINTS = [
  'reddit.com', 'redd.it', 'quora.com', 'stackoverflow.com', 'stackexchange.com',
  'discourse.', 'forum.', 'forums.', 'community.', 'groups.google.',
  'facebook.com/groups', 'ptt.cc', 'dcard.tw', 'lihkg.com', 'discuss.com.hk',
  '5ch.net', '2ch.', 'girlschannel.', 'pantip.com', 'lowyat.net', 'kaskus.',
  'hardwarezone.com.sg', 'pinoyexchange.', 'voz.vn', 'webtretho.', 'clien.net'
]
const LISTICLE_HINTS = [
  '/best-', '/top-', '/top/', 'best-of', 'top-10', 'top10', 'top-5', 'top5',
  '/vs-', '-vs-', 'comparison', 'alternatives', 'roundup', 'ranked'
]
const EDITORIAL_HINTS = [
  'news', 'blog', 'magazine', 'medium.com', 'substack.com', 'wordpress.com',
  'nytimes.', 'bbc.', 'cnn.', 'reuters.', 'forbes.', 'techcrunch.',
  'scmp.com', 'nikkei.', 'japantimes.', 'straitstimes.', 'bangkokpost.',
  'inquirer.', 'thestar.', 'kompas.', 'vnexpress.', 'udn.com', 'ettoday.'
]

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
const SKIP_EMAIL = /^(noreply|no-reply|donotreply|do-not-reply|mailer-daemon|postmaster|webmaster@example|privacy@|abuse@)/i
const SKIP_EMAIL_HOST = /(example\.(com|org)|sentry\.io|wixpress\.com|schema\.org|godaddy\.com|cloudflare\.com)$/i

export function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase() } catch { return '' }
}

/** The customer's own website, including its subdomains. */
export function isOwnHost(host: string, ownDomain: string): boolean {
  const mine = ownDomain.replace(/^www\./, '').toLowerCase()
  const h = host.replace(/^www\./, '').toLowerCase()
  return !!mine && (h === mine || h.endsWith(`.${mine}`))
}

export function shouldSkipCitation(url: string, ownDomain: string): boolean {
  let parsed: URL
  try { parsed = new URL(url) } catch { return true }
  if (!['http:', 'https:'].includes(parsed.protocol)) return true
  const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
  if (!host || isOwnHost(host, ownDomain)) return true
  return SKIP_HOSTS.some(skip => host === skip || host.endsWith(`.${skip}`))
}

/** Longer than any real page address. The database keeps one row per address and cannot index a very long one. */
const CITATION_URL_MAX = 2000

/** One address per page: drop the hash, keep the query, lowercase the host. */
export function normalizeCitationUrl(url: string): string | null {
  try {
    const u = new URL(url)
    if (!['http:', 'https:'].includes(u.protocol)) return null
    u.hash = ''
    u.hostname = u.hostname.toLowerCase()
    if (u.pathname !== '/' && u.pathname.endsWith('/')) u.pathname = u.pathname.slice(0, -1)
    const clean = u.toString()
    return clean.length > CITATION_URL_MAX ? null : clean
  } catch {
    return null
  }
}

/**
 * What the database answers when a table, a column or a function is simply not there: Postgres (42P01, 42703,
 * 42883) and the layer in front of it (PGRST202, PGRST204, PGRST205). For AI PR that means its migrations were not
 * applied, which is a different thing from a fault.
 */
const NOT_IN_DATABASE: readonly string[] = ['42P01', '42703', '42883', 'PGRST202', 'PGRST204', 'PGRST205']
export const aiPrNotInDatabase = (error: { code?: string | null } | null | undefined): boolean =>
  !!error?.code && NOT_IN_DATABASE.includes(error.code)

export type ClassifyGuess = AiPrSourceType | 'ambiguous'

/** URL clues first. `ambiguous` means a short AI read may help. */
export function classifyCitationUrl(url: string): ClassifyGuess {
  const raw = url.toLowerCase()
  const host = hostOf(url)
  const path = (() => { try { return new URL(url).pathname.toLowerCase() } catch { return '' } })()
  const hay = `${host}${path} ${raw}`
  const hit = (hints: readonly string[]) => hints.some(h => hay.includes(h))
  const directory = hit(DIRECTORY_HINTS)
  const community = hit(COMMUNITY_HINTS)
  const listicle = hit(LISTICLE_HINTS)
  const editorial = hit(EDITORIAL_HINTS)
  const n = [directory, community, listicle, editorial].filter(Boolean).length
  if (n === 1) {
    if (directory) return 'directory'
    if (community) return 'community'
    if (listicle) return 'listicle'
    return 'editorial'
  }
  if (n > 1) {
    if (community) return 'community'
    if (directory) return 'directory'
    if (listicle) return 'listicle'
  }
  if (/\.(gov|edu)(\.|$)/.test(host)) return 'editorial'
  return 'ambiguous'
}

export const actionForSource = (type: AiPrSourceType): AiPrActionType =>
  type === 'directory' ? 'directory_kit' : type === 'community' ? 'community_reply' : type === 'listicle' ? 'pitch_email' : 'mini_study'

export const sendMethodFor = (type: AiPrSourceType): AiPrSendMethod =>
  type === 'community' || type === 'directory' ? 'manual_post' : 'mailto_copy'

const EASE: Record<AiPrSourceType, number> = { directory: 30, community: 22, listicle: 18, editorial: 12 }

/** 0–100: how often AI cites the page, how easy it is to get listed, and the domain's rank. */
export function priorityScore(input: { citationCount: number; sourceType: AiPrSourceType; domainRank: number | null }): number {
  const citations = Math.min(40, Math.max(0, input.citationCount) * 8)
  const ease = EASE[input.sourceType]
  const rank = input.domainRank == null ? 10 : Math.min(30, Math.max(0, input.domainRank) / 3.4)
  return Math.max(0, Math.min(100, Math.round(citations + ease + rank)))
}

export function citationPageText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<meta\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, '\'')
    .replace(/\s+/g, ' ')
    .trim()
}

const escapeRe = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Whole host or phrase, not a hit inside a longer word or a script/meta tag. */
function mentionedAs(text: string, phrase: string): boolean {
  if (!phrase) return false
  if (/[a-z0-9]/i.test(phrase)) {
    return new RegExp(`(?:^|[^a-z0-9-])${escapeRe(phrase)}(?:$|[^a-z0-9-])`, 'i').test(text)
  }
  return text.includes(phrase)
}

export function pageMentionsBrand(html: string, brand: string, domain: string): boolean {
  const text = citationPageText(html).toLowerCase()
  const host = domain.replace(/^www\./, '').toLowerCase()
  if (host && mentionedAs(text, host)) return true
  const name = brand.trim().toLowerCase()
  if (name.length >= 2 && mentionedAs(text, name)) return true
  const short = host.split('.')[0] ?? ''
  return short.length >= 4 && mentionedAs(text, short)
}

const ANSWER_MD_URL = /\[[^\]]*]\((https?:\/\/[^)\s]+)\)/gi
const ANSWER_BARE_URL = /https?:\/\/[^\s<>"'）)\]]+/gi

/** Third-party https links in an AI answer, used when cited_urls was left empty. */
export function urlsFromAnswer(text: string): string[] {
  if (!text) return []
  const found = new Set<string>()
  for (const match of text.matchAll(ANSWER_MD_URL)) found.add(match[1]!)
  for (const match of text.matchAll(ANSWER_BARE_URL)) found.add(match[0]!.replace(/[.,;:!?]+$/, ''))
  return [...found]
}

export function languageFromPage(html: string, url: string, fallback = 'English'): string {
  const lang = html.match(/<html[^>]*\slang=["']?([a-zA-Z-]+)/i)?.[1]?.toLowerCase() ?? ''
  if (lang.startsWith('ja')) return 'Japanese'
  if (lang.startsWith('ko')) return 'Korean'
  if (lang.startsWith('th')) return 'Thai'
  if (lang.startsWith('vi')) return 'Vietnamese'
  if (lang.startsWith('id')) return 'Indonesian'
  if (lang.startsWith('ms')) return 'Malay'
  if (lang.startsWith('tl') || lang.startsWith('fil')) return 'Filipino'
  if (lang.startsWith('zh-cn') || lang.startsWith('zh-hans') || lang === 'zh') {
    const host = hostOf(url)
    if (host.endsWith('.tw') || host.endsWith('.hk') || host.endsWith('.mo')) return 'Traditional Chinese'
    return lang.startsWith('zh-cn') || lang.startsWith('zh-hans') ? 'Simplified Chinese' : 'Traditional Chinese'
  }
  if (lang.startsWith('zh-tw') || lang.startsWith('zh-hant') || lang.startsWith('zh-hk')) return 'Traditional Chinese'
  if (lang.startsWith('en')) return 'English'
  const host = hostOf(url)
  if (host.endsWith('.jp')) return 'Japanese'
  if (host.endsWith('.kr')) return 'Korean'
  if (host.endsWith('.th')) return 'Thai'
  if (host.endsWith('.vn')) return 'Vietnamese'
  if (host.endsWith('.id')) return 'Indonesian'
  if (host.endsWith('.my')) return 'Malay'
  if (host.endsWith('.ph')) return 'Filipino'
  if (host.endsWith('.tw') || host.endsWith('.hk')) return 'Traditional Chinese'
  if (host.endsWith('.cn')) return 'Simplified Chinese'
  return fallback
}

export interface ExtractedContact {
  name: string | null
  email: string | null
  submissionUrl: string | null
}

export function extractContacts(html: string, pageUrl: string): ExtractedContact {
  const emails = [...html.matchAll(EMAIL_RE)].map(m => m[0]!.toLowerCase())
    .filter(e => !SKIP_EMAIL.test(e) && !SKIP_EMAIL_HOST.test(e.split('@')[1] ?? ''))
  const mailto = [...html.matchAll(/mailto:([^"'?\s>]+)/gi)].map(m => decodeURIComponent(m[1]!).toLowerCase())
    .filter(e => e.includes('@') && !SKIP_EMAIL.test(e))
  const email = mailto[0] ?? emails[0] ?? null
  const name = html.match(/<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)/i)?.[1]
    ?? html.match(/<meta[^>]+property=["']article:author["'][^>]+content=["']([^"']+)/i)?.[1]
    ?? html.match(/rel=["']author["'][^>]*>([^<]{2,80})</i)?.[1]
    ?? null
  let submissionUrl: string | null = null
  const hrefs = [...html.matchAll(/href=["']([^"']+)["']/gi)].map(m => m[1]!)
  for (const href of hrefs) {
    if (!/submit|add-?listing|get-?listed|list-your|write-for-us|guest-post|contribute|contact/i.test(href)) continue
    try {
      const abs = new URL(href, pageUrl)
      if (['http:', 'https:'].includes(abs.protocol)) { submissionUrl = abs.toString(); break }
    } catch { /* skip a broken href */ }
  }
  return { name: name?.trim() || null, email, submissionUrl }
}

export interface BacklinkFind { hasBacklink: boolean; linkRel: string | null }

/** A link from this page to the customer's website, and whether it is dofollow. */
export function findBacklink(html: string, ownDomain: string): BacklinkFind {
  const mine = ownDomain.replace(/^www\./, '').toLowerCase()
  const tags = html.match(/<a\b[^>]*>/gi) ?? []
  let found: BacklinkFind = { hasBacklink: false, linkRel: null }
  for (const tag of tags) {
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1]
    if (!href) continue
    let host = ''
    try { host = new URL(href, `https://${mine}`).hostname.replace(/^www\./, '').toLowerCase() } catch { continue }
    if (!isOwnHost(host, mine) && host !== mine) continue
    const rel = (tag.match(/\brel=["']([^"']+)["']/i)?.[1] ?? '').toLowerCase()
    const nofollow = /\b(nofollow|ugc|sponsored)\b/.test(rel)
    found = { hasBacklink: true, linkRel: nofollow ? (rel.includes('sponsored') ? 'sponsored' : rel.includes('ugc') ? 'ugc' : 'nofollow') : 'dofollow' }
    if (!nofollow) return found
  }
  return found
}

export function mailtoHref(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export interface BrandBits {
  brand: string
  domain: string
  summary: string
  offerings: string
  audience: string
  differentiator: string
  voice: string
  area: string
}

export function fallbackDraft(action: AiPrActionType, bits: BrandBits, language: string): { subject: string; body: string } {
  const offer = bits.offerings || bits.summary || bits.brand
  if (action === 'directory_kit') {
    return {
      subject: `${bits.brand} — directory profile`,
      body: [
        `Business name: ${bits.brand}`,
        `Website: https://${bits.domain}`,
        bits.area ? `Service area: ${bits.area}` : '',
        `Short description: ${bits.summary || offer}`,
        `Categories: ${offer}`,
        bits.audience ? `Who it is for: ${bits.audience}` : '',
        '',
        'FAQ',
        `Q: What does ${bits.brand} offer?`,
        `A: ${bits.summary || offer}`,
        bits.differentiator ? `Q: What makes ${bits.brand} different?\nA: ${bits.differentiator}` : '',
        '',
        `(Written for a ${language} listing. Paste and edit before you submit.)`
      ].filter(Boolean).join('\n')
    }
  }
  if (action === 'community_reply') {
    return {
      subject: '',
      body: [
        `If it helps: ${bits.summary || `${bits.brand} works on ${offer}`}.`,
        bits.differentiator ? bits.differentiator : '',
        bits.area ? `They serve ${bits.area}.` : '',
        `More on their site: https://${bits.domain}`,
        '',
        `(A helpful reply in ${language}. Edit it so it answers the thread, and post it yourself.)`
      ].filter(Boolean).join('\n')
    }
  }
  const pitch = action === 'mini_study'
    ? `${bits.brand} can share a short, sourced note from their work with ${bits.audience || 'local customers'}: ${bits.differentiator || bits.summary || offer}.`
    : `${bits.brand} (${bits.domain}) ${bits.differentiator || bits.summary || `offers ${offer}`}.`
  return {
    subject: `A source for your piece: ${bits.brand}`,
    body: [
      `Hello,`,
      '',
      `I read your page and thought ${bits.brand} might be a useful addition. ${pitch}`,
      bits.area ? `They work with customers in ${bits.area}.` : '',
      `Website: https://${bits.domain}`,
      '',
      `Happy to send a short fact sheet if that helps.`,
      '',
      `(About 120 words, in ${language}. Edit before you send. PostingExpress.ai does not send this for you.)`
    ].filter(Boolean).join('\n')
  }
}

export const monthStartUtc = (now = new Date()) => `${now.toISOString().slice(0, 7)}-01T00:00:00.000Z`
