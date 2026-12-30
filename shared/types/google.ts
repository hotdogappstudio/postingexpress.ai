/** Real Google search numbers for one website, from Google Search Console. */
export interface SearchTraffic {
  /** The Search Console property we read, e.g. "sc-domain:example.com". */
  property: string
  range: { start: string; end: string }
  /** Visits from Google (clicks) and how often the site was shown, for the range. */
  totals: { clicks: number; impressions: number; ctr: number; position: number }
  /** The same length of time right before the range, to show the change. Null when Google no longer keeps those days. */
  previous: { clicks: number; impressions: number } | null
  daily: { date: string; clicks: number; impressions: number }[]
  queries: { query: string; clicks: number; impressions: number; position: number }[]
  pages: { page: string; clicks: number; impressions: number }[]
  devices: { name: string; clicks: number }[]
  /**
   * The part of the numbers above that came from Google's AI answers (AI Overviews and AI Mode, which Google counts
   * together). Google has them from GOOGLE_AI_SINCE on, without positions and without search words. Null when Google
   * did not answer for them, so the rest of the page still shows.
   */
  ai: {
    clicks: number
    impressions: number
    previous: { clicks: number; impressions: number } | null
    daily: { date: string; clicks: number; impressions: number }[]
  } | null
}

/** One line of a detail view: a search word or a page, with its numbers for the period. */
export interface SearchRow {
  /** The search word, or the page's full address. */
  key: string
  clicks: number
  impressions: number
  /** Null for Google's AI answers: Google gives no position there. */
  position: number | null
}

/**
 * The long list behind a tile of the Traffic & Rivals page:
 *   query  what people searched, the most visits first, then the most often shown;
 *   page   the pages shown most often on Google;
 *   ai     the pages shown most often in Google's AI answers.
 */
export type SearchRowsBy = 'query' | 'page' | 'ai'
export interface SearchRows {
  by: SearchRowsBy
  range: { start: string; end: string }
  rows: SearchRow[]
}
export interface SearchRowsResult extends Omit<SearchTrafficResult, 'data'> { data?: SearchRows }

/** A search word with the page Google showed for it, and that page's numbers for the word. */
export interface SearchChance {
  query: string
  /** The page's full address. */
  page: string
  clicks: number
  impressions: number
  /** 0 when Google gave none. */
  position: number
}
/** "Your best chances on Google" on the Google Search tab (see shared/utils/searchChances.ts), for the last 28 days. */
export interface SearchChances {
  range: { start: string; end: string }
  rows: SearchChance[]
}
export interface SearchChancesResult extends Omit<SearchTrafficResult, 'data'> { data?: SearchChances }

/**
 * The "Since your first article" card: visits from Google in the latest days against the same number of days before
 * the website's first article went live.
 *   no-article  nothing is published yet.
 *   waiting     the article is too new: `readyOn` is the first day the comparison can be made.
 *   too-old     the article is so long ago that Google no longer keeps the days before it.
 *   ok          `before` and `now` hold the visits.
 */
export interface SearchImpact {
  state: 'no-article' | 'waiting' | 'too-old' | 'ok'
  /** How many days each side of the comparison covers. */
  days: number
  /** The day the first article went live. */
  firstArticle?: string
  readyOn?: string
  before?: { start: string; end: string; clicks: number }
  now?: { start: string; end: string; clicks: number }
}
export interface SearchImpactResult extends Omit<SearchTrafficResult, 'data'> { data?: SearchImpact }

/**
 * What the dashboard gets for a website. Always a normal answer, so a page can explain each case:
 * not-configured: the server has no Google client ID yet. not-connected: this account has not connected Google.
 * no-property: connected, but the website is not in this Google account's Search Console.
 */
export interface SearchTrafficResult {
  status: 'not-configured' | 'not-connected' | 'no-property' | 'error' | 'ok'
  email?: string
  message?: string
  /** With 'error': Google APIs that are off in our Google Cloud project, with a link to turn each on. */
  enableApis?: GoogleApiLink[]
  data?: SearchTraffic
}

export interface GoogleApiLink { name: string; url: string }

export interface GoogleStatus {
  configured: boolean
  connected: boolean
  email: string | null
  /** Which Google permissions were given. A connection made before Analytics was added only has Search Console. */
  searchConsole: boolean
  analytics: boolean
  /** Google Business Profile, asked for from the Local tab. */
  business: boolean
}

/** Real visitor numbers for one website, from Google Analytics 4 (every visit, not only the ones from Google). */
export interface AnalyticsTraffic {
  /** The GA4 property we read, e.g. "properties/123456789". */
  property: string
  propertyName: string
  range: { start: string; end: string }
  totals: { users: number; sessions: number; pageViews: number; engagementRate: number; avgSeconds: number; pagesPerVisit: number }
  /** The same length of time right before the range, to show the change. */
  previous: { users: number; sessions: number }
  daily: { date: string; sessions: number }[]
  /** Where visits come from: "Organic Search", "Direct", "Organic Social", ... */
  channels: { name: string; sessions: number }[]
  pages: { path: string; views: number }[]
  countries: { name: string; users: number }[]
  devices: { name: string; sessions: number }[]
  /** Visits that came from AI assistants such as ChatGPT or Perplexity. */
  ai: { name: string; sessions: number }[]
}

/**
 * not-configured: no Google client ID on the server. not-connected: this account has not connected Google.
 * needs-permission: connected, but without the Analytics permission (reconnect to add it).
 * no-property: connected, but no GA4 property of this Google account has this website as a web stream.
 */
export interface AnalyticsResult {
  status: 'not-configured' | 'not-connected' | 'needs-permission' | 'no-property' | 'error' | 'ok'
  email?: string
  message?: string
  enableApis?: GoogleApiLink[]
  data?: AnalyticsTraffic
}

// ---------- Google Business Profile (the Local tab) ----------

/** One business on Google that the connected Google account manages. */
export interface LocalLocation {
  /** Google's name for it, e.g. "locations/1234567890". */
  location: string
  /** The Google account or group it sits under, e.g. "accounts/1234567890". */
  account: string
  title: string
  address: string
  website: string | null
  /** Its website on Google is this website. */
  matches: boolean
}

/**
 * One thing a complete profile has. `tip` says what to do when it is missing. `words` is only on a check with a
 * number in it ("At least 10 photos"): the same two sentences with a {name} where each number goes, and the numbers,
 * so the page can show them in the reader's language (see localChecks).
 */
export interface LocalCheck { id: string; label: string; done: boolean; tip: string; words?: { label: string; tip: string; values: Record<string, number> } }

export interface LocalReviewReply {
  text: string
  at: string | null
  /** Google checks every reply before showing it. */
  state: 'live' | 'pending' | 'rejected'
}

export interface LocalReview {
  id: string
  name: string
  stars: number
  /** Empty when the customer only left stars. */
  text: string
  at: string
  reply: LocalReviewReply | null
}

/** A number for the last 28 days and for the 28 days before. */
export interface LocalStat { value: number; previous: number }

export interface LocalStats {
  range: { start: string; end: string }
  /** People who saw the profile, on Google Search and Google Maps together. */
  views: LocalStat
  searchViews: number
  mapsViews: number
  calls: LocalStat
  directions: LocalStat
  websiteClicks: LocalStat
}

export interface LocalKeywords {
  /** The month the counts are for, e.g. "2026-11". */
  month: string
  /** `exact: false` means Google only says "fewer than `count`". */
  items: { keyword: string; count: number; exact: boolean }[]
}

/** The Google Business Profile linked to one website. A part is null when Google did not share it. */
export interface LocalProfile {
  location: string
  account: string
  title: string
  address: string
  category: string | null
  mapsUrl: string | null
  /** The link customers use to leave a review. */
  reviewUrl: string | null
  score: number
  checks: LocalCheck[]
  stats: LocalStats | null
  keywords: LocalKeywords | null
  reviews: { rating: number | null; total: number; items: LocalReview[] } | null
}

/**
 * not-configured: no Google client ID on the server. not-connected: this account has not connected Google.
 * needs-permission: connected, but without the Business Profile permission. awaiting-approval: Google has not yet
 * let our app use the Business Profile APIs. no-location: connected, but no business is linked to this website yet
 * (`locations` lists the ones to choose from).
 */
export interface LocalProfileResult {
  status: 'not-configured' | 'not-connected' | 'needs-permission' | 'awaiting-approval' | 'no-location' | 'error' | 'ok'
  email?: string
  message?: string
  enableApis?: GoogleApiLink[]
  locations?: LocalLocation[]
  data?: LocalProfile
}
