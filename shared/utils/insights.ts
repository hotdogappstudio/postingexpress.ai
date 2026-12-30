// Small facts saved for the admin's future Analysis tab: why a plan was canceled and how a customer found us.
// (What kind of business a website is lives in siteCategories.ts.)
import { countryName, MAIN_MARKETS } from './countries'
import { clickTag } from './marketing'
import { phrase } from './phrases'

// ---------- Why a plan was canceled ----------

/** The choices on "Cancel plan". Answering is optional. */
export const CANCEL_REASONS = [
  { id: 'too_expensive', label: phrase('It costs too much') },
  { id: 'no_results', label: phrase('I am not seeing results') },
  { id: 'missing_feature', label: phrase('It is missing something I need') },
  { id: 'other_tool', label: phrase('I moved to another tool') },
  { id: 'short_term', label: phrase('I only needed it for a short time') },
  { id: 'too_hard', label: phrase('It is too hard to use') },
  { id: 'closing', label: phrase('My business is closing or changing') },
  { id: 'other', label: phrase('Something else') }
] as const

export type CancelReasonId = (typeof CANCEL_REASONS)[number]['id']
export const CANCEL_REASON_IDS = CANCEL_REASONS.map(r => r.id) as [CancelReasonId, ...CancelReasonId[]]
export const cancelReasonLabel = (id: string | null | undefined) => (id ? CANCEL_REASONS.find(r => r.id === id)?.label ?? id : '')

// ---------- How a customer found us ----------

/** What the first visit remembered, as kept in the `sx_src` cookie until the visitor signs up. */
export interface FirstVisit { source: string; medium: string; campaign: string; referrer: string; landing: string; at: string }

const clip = (v: unknown, max = 100) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/**
 * Reads a first visit from the link's campaign tags, the page the visitor came from and the page they landed on.
 * A visit from our own website, or from an address we cannot read, counts as no referrer.
 */
export function firstVisit(input: { query: Record<string, unknown>; referrer?: string | null; path: string; host?: string | null; now?: Date }): FirstVisit {
  let referrer = ''
  try {
    const from = input.referrer ? new URL(input.referrer).hostname.replace(/^www\./, '').toLowerCase() : ''
    const own = (input.host ?? '').split(':')[0]!.replace(/^www\./, '').toLowerCase()
    if (from && from !== own) referrer = from.slice(0, 100)
  } catch { /* not a web address */ }
  const one = (v: unknown) => clip(Array.isArray(v) ? v[0] : v).toLowerCase()
  // An ad click without campaign tags still says which platform it is from (gclid is Google Ads, and so on), so it is
  // filed as if it had been tagged. Tags a marketer wrote always come first.
  const click = clickTag(input.query, referrer)
  return {
    source: one(input.query.utm_source) || click?.source || '', medium: one(input.query.utm_medium) || click?.medium || '',
    campaign: one(input.query.utm_campaign),
    referrer, landing: clip(input.path.split('?')[0], 200) || '/', at: (input.now ?? new Date()).toISOString()
  }
}

/** A cookie value back into a first visit. Null for anything we did not write ourselves. */
export function parseFirstVisit(raw: string | null | undefined): FirstVisit | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<FirstVisit>
    const at = new Date(clip(v.at, 40))
    if (Number.isNaN(at.getTime())) return null
    return { source: clip(v.source), medium: clip(v.medium), campaign: clip(v.campaign), referrer: clip(v.referrer), landing: clip(v.landing, 200) || '/', at: at.toISOString() }
  } catch {
    return null
  }
}

/** One short line for staff: `google / cpc (spring-sale)`, `from facebook.com`, or `Direct`. */
export function sourceText(v: { source?: string | null; medium?: string | null; campaign?: string | null; referrer?: string | null } | null | undefined): string {
  if (!v) return ''
  if (v.source) return `${v.source}${v.medium ? ` / ${v.medium}` : ''}${v.campaign ? ` (${v.campaign})` : ''}`
  if (v.referrer) return `from ${v.referrer}`
  return 'Direct (typed the address or used a bookmark)'
}

// ---------- Visits to the website ----------

/** A visit ends after this long without a new request. The same rule as Google Analytics and Shopify. */
export const VISIT_GAP_MS = 30 * 60_000
/** A running visit's cookie is only written again once it is this old, so most requests leave it alone. */
const VISIT_KEEP_MS = 5 * 60_000

// Search engines, link previews, uptime checks and scripts. They keep no cookies, so each page they open would count.
const ROBOT = /bot|crawl|spider|slurp|preview|scan|monitor|uptime|headless|lighthouse|pagespeed|gtmetrix|pingdom|curl|wget|python|java\/|okhttp|axios|node-fetch|undici|go-http|libwww|httpclient|scrapy|facebookexternalhit|whatsapp|telegram|embedly|feed|validator|checker/i
/** True for a browser name that is not a person's browser (or is missing). */
export const isRobotAgent = (userAgent: string | null | undefined) => !userAgent || userAgent.length < 20 || ROBOT.test(userAgent)

/**
 * What to do about visits on one request. `last` is the visit cookie: when this browser was last noted.
 *  - 'count': a new visit begins (a person opened a page, and was not here in the last 30 minutes)
 *  - 'keep':  the visit that is running goes on, so its cookie is written again
 *  - 'skip':  nothing to do
 * The staff admin area is not part of the website's traffic, and neither are robots or pages a browser loads ahead
 * of time without showing them.
 */
export function visitStep(i: {
  page: boolean; method: string; path: string; last: string | null | undefined; now: number
  userAgent?: string | null; accept?: string | null; fetchDest?: string | null; purpose?: string | null
}): 'count' | 'keep' | 'skip' {
  const age = i.now - Number(i.last || NaN)
  if (age >= 0 && age < VISIT_GAP_MS) return age >= VISIT_KEEP_MS ? 'keep' : 'skip'
  if (!i.page || i.method !== 'GET') return 'skip'
  const path = i.path.split('?')[0]!
  if (path === '/admin' || path.startsWith('/admin/') || path.startsWith('/admin-login')) return 'skip'
  if (!(i.accept ?? '').includes('text/html')) return 'skip'
  if (i.fetchDest && i.fetchDest !== 'document') return 'skip'
  if (/prefetch|prerender/i.test(i.purpose ?? '')) return 'skip'
  return isRobotAgent(i.userAgent) ? 'skip' : 'count'
}

// ---------- Customers by country ----------

/** One line from the database: accounts of one country, split by whether the customer chose it or we estimated it. */
export interface CountryCount { country: string; confirmed: boolean; accounts: number; paying: number; newAccounts: number }
export interface CountryRow { code: string; name: string; accounts: number; paying: number; newAccounts: number; confirmed: number }
export interface CountryBox {
  /** The 11 main markets, always all of them and always in the same order, even at zero. */
  main: CountryRow[]
  /** Every other country that has at least one account, biggest first. */
  other: CountryRow[]
  /** Accounts whose country nobody has told us and we could not estimate. */
  unknown: CountryRow
  total: number
  /** Accounts whose country the customer chose themselves. */
  confirmed: number
  /** Accounts placed by where they signed up from. */
  estimated: number
}

/** Turns the database's counts into the "Customers by country" box. Each account is counted exactly once. */
export function countryBox(counts: CountryCount[]): CountryBox {
  const rows = new Map<string, CountryRow>()
  const row = (code: string) => {
    let r = rows.get(code)
    if (!r) rows.set(code, r = { code, name: code ? countryName(code) : 'Not known yet', accounts: 0, paying: 0, newAccounts: 0, confirmed: 0 })
    return r
  }
  for (const code of MAIN_MARKETS) row(code)
  for (const c of counts) {
    const r = row(c.country)
    r.accounts += c.accounts
    r.paying += c.paying
    r.newAccounts += c.newAccounts
    if (c.confirmed && c.country) r.confirmed += c.accounts
  }
  const unknown = row('')
  const all = [...rows.values()].filter(r => r.code)
  const main = MAIN_MARKETS.map(code => rows.get(code)!)
  const other = all.filter(r => !(MAIN_MARKETS as readonly string[]).includes(r.code) && r.accounts > 0)
    .sort((a, b) => b.accounts - a.accounts || a.name.localeCompare(b.name, 'en'))
  const placed = all.reduce((n, r) => n + r.accounts, 0)
  const confirmed = all.reduce((n, r) => n + r.confirmed, 0)
  return { main, other, unknown, total: placed + unknown.accounts, confirmed, estimated: placed - confirmed }
}

/** Sums rows into one, for the "Other countries" line. */
export function sumCountryRows(rows: CountryRow[], name: string): CountryRow {
  return rows.reduce((t, r) => ({ ...t, accounts: t.accounts + r.accounts, paying: t.paying + r.paying, newAccounts: t.newAccounts + r.newAccounts, confirmed: t.confirmed + r.confirmed }),
    { code: 'other', name, accounts: 0, paying: 0, newAccounts: 0, confirmed: 0 })
}
