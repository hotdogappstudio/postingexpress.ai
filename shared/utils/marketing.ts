/**
 * The admin's Marketing report: which channel a visit belongs to (organic search, paid social...), which named source
 * it came from (Google, Meta, Yahoo Japan, Naver, ChatGPT...), the device used, ad spend, and the report itself.
 * Everything here is plain logic without a database, so it is checked in scripts/test-insights.mjs.
 *
 * A visit and a sign-up are read by the same function (classifyVisit), so the two always land in the same channel.
 */
import { addDays, rangeDays, type AdminRange } from './adminRange'
import { countryName } from './countries'
import type {
  AdminCohortRow, AdminMarketingBreakdown, AdminMarketingCompare, AdminMarketingCountryRow, AdminMarketingLandingRow,
  AdminMarketingNumbers
} from '../types/admin'
import { UI_LANGUAGE_DEFAULT, UI_LANGUAGES } from './uiLanguages'

// ---------- Channels ----------

export const MARKETING_CHANNELS = [
  { id: 'organic_search', label: 'Organic search', about: 'Unpaid results on Google, Yahoo, Naver, Bing, Baidu and other search engines.', color: '#10b981' },
  { id: 'paid_search', label: 'Paid search', about: 'Search ads: a link tagged as paid, or one carrying an ad click id.', color: '#6c47ff' },
  { id: 'organic_social', label: 'Organic social', about: 'Unpaid posts and shares on Meta, LINE, X, LinkedIn, YouTube, TikTok and other social apps.', color: '#0ea5e9' },
  { id: 'paid_social', label: 'Paid social', about: 'Ads on social apps.', color: '#ec4899' },
  { id: 'ai', label: 'AI assistants', about: 'Links in answers from ChatGPT, Perplexity, Gemini, Claude, Copilot and other AI assistants.', color: '#f59e0b' },
  { id: 'email', label: 'Email', about: 'Links in newsletters and other emails.', color: '#14b8a6' },
  { id: 'referral', label: 'Referral', about: 'A link on another website.', color: '#8b5cf6' },
  { id: 'other', label: 'Other campaigns', about: 'Tagged links that fit none of the channels above.', color: '#f97316' },
  { id: 'direct', label: 'Direct', about: 'Typed the address, used a bookmark, or came from an app that does not say where the click was.', color: '#71717a' },
  { id: 'unknown', label: 'Not recorded', about: 'From before sources were recorded.', color: '#d4d4d8' }
] as const

export type MarketingChannelId = typeof MARKETING_CHANNELS[number]['id']
export const MARKETING_CHANNEL_IDS = MARKETING_CHANNELS.map(c => c.id) as [MarketingChannelId, ...MarketingChannelId[]]
export const isMarketingChannel = (v: unknown): v is MarketingChannelId => typeof v === 'string' && (MARKETING_CHANNEL_IDS as readonly string[]).includes(v)
const channelOf = (v: unknown): MarketingChannelId => (isMarketingChannel(v) ? v : 'unknown')
export const channelLabel = (id: string) => MARKETING_CHANNELS.find(c => c.id === id)?.label ?? id
export const channelColor = (id: string) => MARKETING_CHANNELS.find(c => c.id === id)?.color ?? '#a1a1aa'

/** Channels money can be spent on: every one except Direct and Not recorded. */
export const SPEND_CHANNEL_IDS = MARKETING_CHANNEL_IDS.filter(id => id !== 'direct' && id !== 'unknown') as [MarketingChannelId, ...MarketingChannelId[]]
/** The source name of visits and sign-ups from before sources were recorded. */
export const NOT_RECORDED = 'Not recorded'
/** How many countries can be compared side by side. */
export const MARKETING_MAX_COUNTRIES = 4

// ---------- Named sources ----------

type SourceKind = 'search' | 'social' | 'ai' | 'email'
interface KnownSource { name: string; kind: SourceKind; hosts: (string | RegExp)[]; tags: RegExp }

// The first match wins, so the narrow ones come first: gemini.google.com is Gemini, not Google; mail.google.com is
// email; copilot.microsoft.com is Copilot; yahoo.co.jp is Yahoo Japan, not Yahoo.
const KNOWN_SOURCES: KnownSource[] = [
  { name: 'ChatGPT', kind: 'ai', hosts: ['chatgpt.com', 'openai.com'], tags: /^(chatgpt|openai)$/ },
  { name: 'Perplexity', kind: 'ai', hosts: ['perplexity.ai'], tags: /^perplexity$/ },
  { name: 'Gemini', kind: 'ai', hosts: ['gemini.google.com', 'bard.google.com'], tags: /^(gemini|bard)$/ },
  { name: 'Claude', kind: 'ai', hosts: ['claude.ai', 'anthropic.com'], tags: /^(claude|anthropic)$/ },
  { name: 'Copilot', kind: 'ai', hosts: ['copilot.microsoft.com', 'copilot.com'], tags: /^copilot$/ },
  { name: 'DeepSeek', kind: 'ai', hosts: ['deepseek.com'], tags: /^deepseek$/ },
  { name: 'Grok', kind: 'ai', hosts: ['grok.com', 'x.ai'], tags: /^grok$/ },
  { name: 'Meta AI', kind: 'ai', hosts: ['meta.ai'], tags: /^meta[-_. ]?ai$/ },

  { name: 'Email', kind: 'email', hosts: ['mail.google.com', 'com.google.android.gm', 'mail.yahoo.com', 'mail.yahoo.co.jp', 'outlook.live.com', 'outlook.office.com', 'mail.naver.com', 'mail.qq.com'], tags: /^(e[-_]?mail|newsletter|mail)$/ },

  { name: 'Yahoo Japan', kind: 'search', hosts: ['yahoo.co.jp'], tags: /^(yahoo[-_. ]?(japan|jp|co\.jp)|yj)$/ },
  { name: 'Yahoo', kind: 'search', hosts: [/(^|\.)yahoo\.com(\.[a-z]{2})?$/], tags: /^yahoo$/ },
  { name: 'Google', kind: 'search', hosts: [/(^|\.)google\.(com?|[a-z]{2})(\.[a-z]{2})?$/, 'com.google.android.googlequicksearchbox', 'googleadservices.com', 'doubleclick.net', 'googlesyndication.com'], tags: /^(google|adwords|google[-_ ]?ads|gads)$/ },
  { name: 'Naver', kind: 'search', hosts: ['naver.com'], tags: /^naver$/ },
  { name: 'Bing', kind: 'search', hosts: ['bing.com'], tags: /^(bing|bing[-_ ]?ads|msn|microsoft[-_ ]?ads?)$/ },
  { name: 'Baidu', kind: 'search', hosts: ['baidu.com'], tags: /^baidu$/ },
  { name: 'Daum', kind: 'search', hosts: ['daum.net'], tags: /^daum$/ },
  { name: 'DuckDuckGo', kind: 'search', hosts: ['duckduckgo.com'], tags: /^(duckduckgo|ddg)$/ },
  { name: 'Yandex', kind: 'search', hosts: [/(^|\.)yandex\.(com?|[a-z]{2})(\.[a-z]{2})?$/, 'ya.ru'], tags: /^yandex$/ },
  { name: 'Sogou', kind: 'search', hosts: ['sogou.com'], tags: /^sogou$/ },
  { name: 'Brave Search', kind: 'search', hosts: ['search.brave.com'], tags: /^brave$/ },
  { name: 'Ecosia', kind: 'search', hosts: ['ecosia.org'], tags: /^ecosia$/ },

  { name: 'Meta', kind: 'social', hosts: ['facebook.com', 'fb.com', 'fb.me', 'instagram.com', 'threads.net', 'threads.com', 'messenger.com'], tags: /^(facebook|fb|instagram|ig|meta|threads|messenger|audience[-_ ]?network)$/ },
  { name: 'LINE', kind: 'social', hosts: ['line.me', 'line.naver.jp', 'lin.ee'], tags: /^line$/ },
  { name: 'X', kind: 'social', hosts: ['twitter.com', 'x.com', 't.co'], tags: /^(twitter|x)$/ },
  { name: 'LinkedIn', kind: 'social', hosts: ['linkedin.com', 'lnkd.in'], tags: /^linkedin$/ },
  { name: 'YouTube', kind: 'social', hosts: ['youtube.com', 'youtu.be'], tags: /^(youtube|yt)$/ },
  { name: 'TikTok', kind: 'social', hosts: ['tiktok.com'], tags: /^tiktok$/ },
  { name: 'Xiaohongshu', kind: 'social', hosts: ['xiaohongshu.com', 'xhslink.com'], tags: /^(xiaohongshu|xhs|rednote|red)$/ },
  { name: 'WeChat', kind: 'social', hosts: ['weixin.qq.com', 'wechat.com'], tags: /^(wechat|weixin)$/ },
  { name: 'Weibo', kind: 'social', hosts: ['weibo.com', 'weibo.cn'], tags: /^weibo$/ },
  { name: 'KakaoTalk', kind: 'social', hosts: ['kakao.com'], tags: /^(kakao|kakaotalk)$/ },
  { name: 'Reddit', kind: 'social', hosts: ['reddit.com'], tags: /^reddit$/ },
  { name: 'Pinterest', kind: 'social', hosts: [/(^|\.)pinterest\.(com?|[a-z]{2})(\.[a-z]{2})?$/, 'pin.it'], tags: /^pinterest$/ },
  { name: 'WhatsApp', kind: 'social', hosts: ['whatsapp.com', 'wa.me'], tags: /^whatsapp$/ },
  { name: 'Telegram', kind: 'social', hosts: ['t.me', 'telegram.org'], tags: /^telegram$/ }
]

// Pages people pass through to log in or pay. Coming back from one is not a click from that website, so a visit that
// begins there has no referrer (it is Direct unless the link was tagged).
const NOT_A_SOURCE = [
  'accounts.google.com', 'accounts.youtube.com', 'access.line.me', 'nid.naver.com', 'kauth.kakao.com', 'accounts.kakao.com',
  'appleid.apple.com', 'login.microsoftonline.com', 'login.live.com', 'stripe.com', 'paypal.com'
]
/** Google's ad networks: a click from one is paid, whatever the link says. */
const AD_HOSTS = ['googleadservices.com', 'doubleclick.net', 'googlesyndication.com']

const clean = (v: unknown, max = 100) => (typeof v === 'string' ? v.trim().toLowerCase().slice(0, max) : '')
const hostIs = (host: string, pattern: string | RegExp) =>
  (typeof pattern === 'string' ? host === pattern || host.endsWith(`.${pattern}`) : pattern.test(host))
const byHost = (host: string) => (host ? KNOWN_SOURCES.find(s => s.hosts.some(p => hostIs(host, p))) : undefined)
/** A campaign tag is a short name ("facebook") or, from some tools, a website address ("chatgpt.com"). */
const byTag = (tag: string) => (tag ? KNOWN_SOURCES.find(s => s.tags.test(tag) || s.name.toLowerCase() === tag) ?? byHost(tag.replace(/^www\./, '')) : undefined)

/** The name a source goes by in the report: `fb` and `facebook.com` are both "Meta". Anything unknown stays as typed, in lower case. */
export function sourceName(raw: unknown): string {
  const text = clean(raw)
  return byTag(text)?.name ?? text
}

/** The named sources that belong to a channel, for the ad spend form (Paid search: Google, Yahoo Japan, Naver...). */
export function channelSources(channel: MarketingChannelId): string[] {
  const kind: SourceKind | null = channel.endsWith('search') ? 'search' : channel.endsWith('social') ? 'social' : channel === 'ai' ? 'ai' : null
  return kind ? KNOWN_SOURCES.filter(s => s.kind === kind).map(s => s.name) : []
}

// Google Analytics' rule for a paid medium (cpc, ppc, cpm, paid_social, retargeting...), plus plain "ads" and "display".
const PAID_MEDIUM = /cp[acmv]|^ppc$|retarget|remarket|^paid|^display$|^banner$|^ads?$/
const EMAIL_MEDIUM = /^(e[-_]?mail|newsletter)$/
const SOCIAL_MEDIUM = /social|^sm$/
const SEARCH_MEDIUM = /search|^sem$|^organic$/
const REFERRAL_MEDIUM = /^(referral|link|partner|affiliate)s?$/

export interface VisitOrigin { source?: string | null; medium?: string | null; campaign?: string | null; referrer?: string | null }

/**
 * Where a visit came from. `source` and `medium` are the link's campaign tags (utm_source, utm_medium), `referrer` is
 * the host name of the page the visitor was on before. A tag wins over the referrer: it is what the marketer wrote.
 */
export function classifyVisit(v: VisitOrigin): { channel: MarketingChannelId; source: string } {
  const tag = clean(v.source)
  const medium = clean(v.medium)
  let host = clean(v.referrer).replace(/^www\./, '')
  if (host && NOT_A_SOURCE.some(p => hostIs(host, p))) host = ''

  const known = tag ? byTag(tag) : byHost(host)
  const name = known?.name ?? (tag || host)
  if (EMAIL_MEDIUM.test(medium) || known?.kind === 'email') return { channel: 'email', source: tag && known?.kind !== 'email' ? name : 'Email' }
  if (known?.kind === 'ai') return { channel: 'ai', source: known.name }

  const kind = known?.kind ?? (SOCIAL_MEDIUM.test(medium) ? 'social' : SEARCH_MEDIUM.test(medium) ? 'search' : null)
  const paid = PAID_MEDIUM.test(medium) || (!tag && AD_HOSTS.some(p => hostIs(host, p)))
  if (paid) return { channel: kind === 'search' ? 'paid_search' : kind === 'social' ? 'paid_social' : 'other', source: name || 'Unnamed campaign' }
  if (kind === 'search') return { channel: 'organic_search', source: name || 'Unnamed campaign' }
  if (kind === 'social') return { channel: 'organic_social', source: name || 'Unnamed campaign' }
  if (tag) return { channel: REFERRAL_MEDIUM.test(medium) ? 'referral' : 'other', source: name }
  if (host) return { channel: 'referral', source: host }
  if (medium) return { channel: REFERRAL_MEDIUM.test(medium) ? 'referral' : 'other', source: 'Unnamed campaign' }
  return { channel: 'direct', source: 'Direct' }
}

// What ad platforms add to a link by themselves when somebody clicks an ad. Facebook adds `fbclid` to unpaid links
// too, so it only names the source.
const CLICK_IDS: [param: string, source: string, medium: string][] = [
  ['gclid', 'google', 'cpc'], ['gbraid', 'google', 'cpc'], ['wbraid', 'google', 'cpc'], ['msclkid', 'bing', 'cpc'],
  ['yclid', 'yahoo-japan', 'cpc'], ['ttclid', 'tiktok', 'cpc'], ['twclid', 'x', 'cpc'], ['li_fat_id', 'linkedin', 'cpc'],
  ['fbclid', 'facebook', '']
]

/**
 * The source and medium an ad click id stands for, when the link carries one. This is how a click on an ad without
 * campaign tags is still filed under the right platform. `referrer` tells Yandex from Yahoo Japan: both use `yclid`.
 */
export function clickTag(query: Record<string, unknown>, referrer = ''): { source: string; medium: string } | null {
  for (const [param, source, medium] of CLICK_IDS) {
    const raw = query[param]
    const value: unknown = Array.isArray(raw) ? raw[0] : raw
    if (typeof value !== 'string' || !value.trim()) continue
    if (param === 'yclid' && byHost(clean(referrer).replace(/^www\./, ''))?.name === 'Yandex') return { source: 'yandex', medium }
    return { source, medium }
  }
  return null
}

// ---------- Device and landing page ----------

export type VisitDevice = 'desktop' | 'mobile' | 'tablet'
export const DEVICE_LABELS: Record<string, string> = { desktop: 'Desktop', mobile: 'Mobile', tablet: 'Tablet' }

/** The kind of device, from the browser's name. An iPad that says it is a Mac counts as a desktop: it cannot be told apart. */
export function deviceOf(userAgent: string | null | undefined): VisitDevice {
  const ua = userAgent ?? ''
  if (/ipad|tablet|kindle|silk\/|playbook|android(?!.*mobi)/i.test(ua)) return 'tablet'
  if (/mobi|iphone|ipod|android|windows phone|blackberry|opera mini|iemobile/i.test(ua)) return 'mobile'
  return 'desktop'
}

/**
 * The page a visit began on, as it is counted: without what follows `?`, in lower case, without a slash at the end,
 * and with ids replaced by `:id`, so every report page (/app/report/…) is one line instead of thousands.
 */
export function landingKey(path: string | null | undefined): string {
  let p = (path ?? '').split(/[?#]/)[0]!.trim().toLowerCase()
  if (!p.startsWith('/')) p = `/${p}`
  p = p.replace(/\/{2,}/g, '/')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, ':id')
    .replace(/\/\d{4,}(?=\/|$)/g, '/:id')
  if (p.length > 1) p = p.replace(/\/+$/, '')
  return p.slice(0, 150) || '/'
}

/**
 * True when the account's first visit was the free homepage check (/scan) or the free-check form (/free-check),
 * including a language prefix such as /zh-hk/scan. Used to attribute sign-ups to the free-check ranking spend.
 */
export function isFreeCheckLanding(path: string | null | undefined): boolean {
  let p = landingKey(path).replace(/^\/zh-hk(?=\/)/, '/zh-tw')
  for (const l of UI_LANGUAGES) {
    if (l.code === UI_LANGUAGE_DEFAULT) continue
    if (p === `/${l.code}`) return false
    if (p.startsWith(`/${l.code}/`)) {
      p = p.slice(l.code.length + 1) || '/'
      break
    }
  }
  return p === '/scan' || p === '/free-check'
}

// ---------- Ad spend ----------

/** One month of spend on one channel, as staff entered it. `source` and `country` are '' when not tied to one. */
export interface MarketingSpendFact { month: string; channel: string; source: string; country: string; amountCents: number }

/** The first day of the month a day is in: '2026-12-08' gives '2026-12-01'. */
export const monthOfDay = (day: string) => `${day.slice(0, 7)}-01`
const nextMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)
}

/**
 * The part of a month's spend that falls in a period, in cents (not rounded). A month's amount is spread evenly over
 * its days, so 10 days of a 30-day month count for a third of it.
 */
export function spendInRange(month: string, amountCents: number, range: AdminRange): number {
  const last = addDays(nextMonth(month), -1)
  const from = range.from > month ? range.from : month
  const to = range.to < last ? range.to : last
  if (from > to) return 0
  return amountCents * rangeDays({ from, to }) / rangeDays({ from: month, to: last })
}

// ---------- The report ----------

/** What the database counted about visits (see admin_marketing_visits). */
export interface MarketingVisitFacts {
  /** The local start of every hour, day, week or month in the period, in order. */
  buckets: string[]
  series: { bucket: string; channel: string; visits: number }[]
  /** Only filled when countries are picked. */
  countrySeries: { bucket: string; country: string; visits: number }[]
  /** Every country, whatever is picked. */
  countries: { country: string; channel: string; visits: number }[]
  topSources: { country: string; source: string; visits: number }[]
  sources: { country: string; channel: string; source: string; visits: number }[]
  landings: { country: string; path: string; visits: number; external: number }[]
  campaigns: { country: string; campaign: string; channel: string; source: string; visits: number }[]
  devices: { country: string; device: string; visits: number }[]
  firstVisit: string | null
  firstSource: string | null
}

/** Accounts that did something in the period, grouped by how they first found us (see admin_marketing_accounts). */
export interface MarketingAccountFact {
  country: string; source: string; medium: string; campaign: string; referrer: string; landing: string
  /** False for accounts from before sources were recorded. */
  recorded: boolean
  signups: number; trials: number; newPaying: number; netCents: number
}

type Sums = Omit<AdminMarketingNumbers, 'netCents'> & { netCents: number }
/** A row as it is sent: money a role may not see is null. */
type Sent<T> = Omit<T, 'netCents'> & { netCents: number | null }
const SUM_KEYS = ['visits', 'signups', 'trials', 'newPaying', 'netCents', 'spendCents'] as const
const sums = (): Sums => ({ visits: 0, signups: 0, trials: 0, newPaying: 0, netCents: 0, spendCents: 0 })
const onlySums = (row: Sums): Sums => ({ visits: row.visits, signups: row.signups, trials: row.trials, newPaying: row.newPaying, netCents: row.netCents, spendCents: row.spendCents })

/** Adds numbers to the row with this key, making the row first when it is not there yet. */
function tally<T extends object>(rows: Map<string, T & Sums>, key: string, base: () => T, part: Partial<Sums>): void {
  let row = rows.get(key)
  if (!row) rows.set(key, row = { ...base(), ...sums() })
  for (const k of SUM_KEYS) (row as Sums)[k] += part[k] ?? 0
}
const byVisits = (a: Sums, b: Sums) => b.visits - a.visits || b.signups - a.signups || b.newPaying - a.newPaying

const MAX_ROWS = 100

/**
 * Puts visits, accounts and spend together into the report. `countries` are the picked country codes ('' stands for
 * "not known"); none picked means everywhere. The database has already left other countries out of the visit lists
 * (all but `countries`, which always holds every country), accounts and spend are narrowed down here.
 * Money a role may not see (`money` false) is never put in the answer.
 */
export function buildMarketing(input: {
  visits: MarketingVisitFacts; accounts: MarketingAccountFact[]; spend: MarketingSpendFact[]
  range: AdminRange; countries: string[]; money: boolean
}): AdminMarketingBreakdown {
  const { visits, range, money } = input
  const pick = new Set(input.countries)
  const inPick = (country: string) => !pick.size || pick.has(country)
  const gate = <T extends Sums>(row: T) => ({ ...row, netCents: money ? row.netCents : null, spendCents: Math.round(row.spendCents) }) as unknown as Sent<T>

  const accounts = input.accounts.map((a) => {
    const from = a.recorded ? classifyVisit(a) : { channel: 'unknown' as const, source: NOT_RECORDED }
    return {
      country: a.country, channel: from.channel, source: from.source, path: a.recorded ? landingKey(a.landing) : '',
      campaign: a.recorded ? clean(a.campaign) : '',
      part: { signups: a.signups, trials: a.trials, newPaying: a.newPaying, netCents: a.netCents }
    }
  })
  const spend = input.spend
    .map(e => ({ country: e.country, channel: channelOf(e.channel), source: e.source, cents: spendInRange(e.month, e.amountCents, range) }))
    .filter(e => e.cents > 0)
  // Spend that is not tied to a country belongs to no country: it only counts when none is picked.
  const counted = spend.filter(e => !pick.size || (e.country !== '' && pick.has(e.country)))
  const untied = pick.size ? spend.filter(e => e.country === '').reduce((n, e) => n + e.cents, 0) : 0

  // ---- By channel. Every channel is listed, also at zero, so the team sees what is being measured.
  const channels = new Map<string, { channel: MarketingChannelId } & Sums>()
  const channelRow = (channel: MarketingChannelId) => () => ({ channel })
  for (const c of MARKETING_CHANNELS) if (c.id !== 'unknown') tally(channels, c.id, channelRow(c.id), {})
  for (const v of visits.countries) if (inPick(v.country)) tally(channels, channelOf(v.channel), channelRow(channelOf(v.channel)), { visits: v.visits })
  for (const a of accounts) if (inPick(a.country)) tally(channels, a.channel, channelRow(a.channel), a.part)
  for (const e of counted) tally(channels, e.channel, channelRow(e.channel), { spendCents: e.cents })
  const totals = sums()
  for (const row of channels.values()) for (const k of SUM_KEYS) totals[k] += row[k]

  // ---- By named source.
  const sources = new Map<string, { channel: MarketingChannelId; source: string } & Sums>()
  const sourceRow = (channel: MarketingChannelId, source: string) => () => ({ channel, source })
  const sourceKey = (channel: string, source: string) => `${channel}\n${source}`
  for (const v of visits.sources) {
    const channel = channelOf(v.channel)
    const source = v.source || (channel === 'unknown' ? NOT_RECORDED : 'Direct')
    tally(sources, sourceKey(channel, source), sourceRow(channel, source), { visits: v.visits })
  }
  for (const a of accounts) if (inPick(a.country)) tally(sources, sourceKey(a.channel, a.source), sourceRow(a.channel, a.source), a.part)
  for (const e of counted) if (e.source) tally(sources, sourceKey(e.channel, e.source), sourceRow(e.channel, e.source), { spendCents: e.cents })

  // ---- The page a visit began on.
  const landings = new Map<string, AdminMarketingLandingRow>()
  const landing = (path: string) => {
    let row = landings.get(path)
    if (!row) landings.set(path, row = { path, visits: 0, external: 0, signups: 0, newPaying: 0 })
    return row
  }
  for (const v of visits.landings) {
    const row = landing(v.path)
    row.visits += v.visits
    row.external += v.external
  }
  for (const a of accounts) {
    if (!a.path || !inPick(a.country)) continue
    const row = landing(a.path)
    row.signups += a.part.signups
    row.newPaying += a.part.newPaying
  }

  // ---- By campaign tag.
  const campaigns = new Map<string, { campaign: string; channel: MarketingChannelId; source: string } & Sums>()
  const campaignRow = (campaign: string, channel: MarketingChannelId, source: string) => () => ({ campaign, channel, source })
  for (const v of visits.campaigns) {
    const channel = channelOf(v.channel)
    tally(campaigns, `${v.campaign}\n${sourceKey(channel, v.source)}`, campaignRow(v.campaign, channel, v.source), { visits: v.visits })
  }
  for (const a of accounts) {
    if (a.campaign && inPick(a.country)) tally(campaigns, `${a.campaign}\n${sourceKey(a.channel, a.source)}`, campaignRow(a.campaign, a.channel, a.source), a.part)
  }

  const devices = new Map<string, number>()
  for (const v of visits.devices) devices.set(v.device, (devices.get(v.device) ?? 0) + v.visits)

  // ---- By country: always every country, so more can be picked from the list.
  const countries = new Map<string, { code: string; name: string; topSource: string | null } & Sums>()
  const countryRow = (country: string) => () => ({ code: country || 'unknown', name: country ? countryName(country) : 'Not known', topSource: null })
  for (const v of visits.countries) tally(countries, v.country, countryRow(v.country), { visits: v.visits })
  for (const a of accounts) tally(countries, a.country, countryRow(a.country), a.part)
  for (const e of spend) if (e.country) tally(countries, e.country, countryRow(e.country), { spendCents: e.cents })
  for (const t of visits.topSources) {
    const row = countries.get(t.country)
    if (row) row.topSource = t.source
  }
  const byCountry: AdminMarketingCountryRow[] = [...countries.values()]
    .filter(r => SUM_KEYS.some(k => r[k] !== 0))
    .sort((a, b) => byVisits(a, b) || a.name.localeCompare(b.name, 'en'))
    .map(gate)

  // ---- Visits over time.
  const at = new Map(visits.buckets.map((b, i) => [b, i]))
  const lines = new Map<MarketingChannelId, number[]>()
  for (const p of visits.series) {
    const i = at.get(p.bucket)
    if (i === undefined) continue
    const channel = channelOf(p.channel)
    let line = lines.get(channel)
    if (!line) lines.set(channel, line = visits.buckets.map(() => 0))
    line[i]! += p.visits
  }

  // ---- The picked countries side by side.
  let compare: AdminMarketingCompare[] | null = null
  if (pick.size >= 2) {
    compare = input.countries.map((country) => {
      const row = countries.get(country) ?? { ...countryRow(country)(), ...sums() }
      const series = visits.buckets.map(() => 0)
      for (const p of visits.countrySeries) {
        const i = at.get(p.bucket)
        if (p.country === country && i !== undefined) series[i]! += p.visits
      }
      const mix = new Map<string, { channel: MarketingChannelId } & Sums>()
      for (const v of visits.countries) if (v.country === country) tally(mix, channelOf(v.channel), channelRow(channelOf(v.channel)), { visits: v.visits })
      const top = new Map<string, { channel: MarketingChannelId; source: string } & Sums>()
      for (const v of visits.sources) {
        const channel = channelOf(v.channel)
        if (v.country !== country || channel === 'unknown') continue
        tally(top, sourceKey(channel, v.source || 'Direct'), sourceRow(channel, v.source || 'Direct'), { visits: v.visits })
      }
      for (const a of accounts) {
        if (a.country !== country) continue
        tally(mix, a.channel, channelRow(a.channel), a.part)
        if (a.channel !== 'unknown') tally(top, sourceKey(a.channel, a.source), sourceRow(a.channel, a.source), a.part)
      }
      return {
        code: row.code, name: row.name, numbers: gate(onlySums(row)),
        series,
        channels: MARKETING_CHANNELS.filter(c => mix.has(c.id)).map(c => ({ channel: c.id, visits: mix.get(c.id)!.visits, signups: mix.get(c.id)!.signups })),
        sources: [...top.values()].sort(byVisits).slice(0, 5).map(s => ({ channel: s.channel, source: s.source, visits: s.visits, signups: s.signups })),
        landings: visits.landings.filter(l => l.country === country && l.external > 0)
          .sort((a, b) => b.external - a.external || b.visits - a.visits).slice(0, 5).map(l => ({ path: l.path, visits: l.visits, external: l.external }))
      }
    })
  }

  return {
    totals: gate(totals),
    buckets: visits.buckets,
    series: MARKETING_CHANNELS.filter(c => lines.has(c.id)).map(c => ({ channel: c.id, values: lines.get(c.id)! })),
    channels: [...channels.values()].map(gate),
    sources: [...sources.values()].sort(byVisits).slice(0, MAX_ROWS).map(gate),
    landings: [...landings.values()].sort((a, b) => b.external - a.external || b.visits - a.visits || b.signups - a.signups).slice(0, MAX_ROWS),
    campaigns: [...campaigns.values()].sort(byVisits).slice(0, MAX_ROWS).map(gate),
    devices: [...devices.entries()].map(([device, n]) => ({ device, visits: n })).sort((a, b) => b.visits - a.visits),
    byCountry,
    compare,
    visitsSince: visits.firstVisit,
    sourcesSince: visits.firstSource,
    untiedSpendCents: Math.round(untied)
  }
}

// ---------- Cohorts: do the customers we win stay? ----------

/** Accounts that joined in one month, grouped by how they found us, and how many of them had a paid plan in each month since. */
export interface MarketingCohortFact {
  /** The first day of the month they joined. */
  cohort: string
  source: string; medium: string; referrer: string; recorded: boolean
  size: number
  /** Month number (0 is the month they joined) to how many had a paid plan running in it. */
  kept: Record<string, number>
}

/** The cohort grid per channel. `months` are the months shown, oldest first; the last one is the month that is running. */
export function buildCohorts(months: string[], facts: MarketingCohortFact[]): { channel: MarketingChannelId; rows: AdminCohortRow[] }[] {
  const at = new Map(months.map((m, i) => [m, i]))
  const blank = () => months.map((cohort, i): AdminCohortRow => ({ cohort, size: 0, kept: months.slice(i).map(() => 0) }))
  const byChannel = new Map<MarketingChannelId, AdminCohortRow[]>()
  for (const f of facts) {
    const i = at.get(f.cohort)
    if (i === undefined) continue
    const channel = f.recorded ? classifyVisit(f).channel : 'unknown'
    let rows = byChannel.get(channel)
    if (!rows) byChannel.set(channel, rows = blank())
    const row = rows[i]!
    row.size += f.size
    for (const [k, n] of Object.entries(f.kept)) {
      const month = Number(k)
      if (Number.isInteger(month) && month >= 0 && month < row.kept.length) row.kept[month]! += n
    }
  }
  return MARKETING_CHANNELS.filter(c => byChannel.has(c.id)).map(c => ({ channel: c.id, rows: byChannel.get(c.id)! }))
}

/** Several channels' grids added up into one. */
export function sumCohorts(months: string[], grids: AdminCohortRow[][]): AdminCohortRow[] {
  return months.map((cohort, i) => {
    const row: AdminCohortRow = { cohort, size: 0, kept: months.slice(i).map(() => 0) }
    for (const grid of grids) {
      const from = grid.find(r => r.cohort === cohort)
      if (!from) continue
      row.size += from.size
      from.kept.forEach((n, k) => { if (k < row.kept.length) row.kept[k]! += n })
    }
    return row
  })
}

/**
 * The "All cohorts" line: for each month number, the share kept across the cohorts that are old enough to have
 * reached it. Null where no cohort has.
 */
export function cohortAverage(rows: AdminCohortRow[]): { size: number; kept: (number | null)[] } {
  const longest = Math.max(0, ...rows.map(r => r.kept.length))
  return {
    size: rows.reduce((n, r) => n + r.size, 0),
    kept: Array.from({ length: longest }, (_, k) => {
      const reached = rows.filter(r => r.kept.length > k && r.size > 0)
      const size = reached.reduce((n, r) => n + r.size, 0)
      return size ? reached.reduce((n, r) => n + r.kept[k]!, 0) / size * 100 : null
    })
  }
}
