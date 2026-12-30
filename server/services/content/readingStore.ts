import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import type { ContentReadingState, ReadingPage, WritingAnalysis } from '../../../shared/types/content'
import type { KeywordData } from '../../../shared/types/scan'
import {
  READING_FAILED, READING_MONTH_CEILING, READING_RUNNING, READING_TRIED_ENOUGH, SITE_COVER_COLUMNS,
  needsContentReading, readingMonthSpent, readingStatus, type ReadingAccount, type ReadingMode, type ReadingTimes
} from '../../../shared/utils/contentReading'
import { isModuleAccount, type SiteCoverRow } from '../../../shared/utils/entitlements'
import { KEYWORD_LIMITS, type PlanId } from '../../../shared/utils/plans'
import type { SubscriptionRow } from '../../utils/access'
import { STANDING_COLUMNS, standingOf } from '../../utils/standing'

/**
 * The table `content_readings`: what AI Content knows about a website that SEO & GEO Scan does not work on (see
 * shared/utils/contentReading.ts for the rules, and reading.ts beside this file for the work itself).
 *
 * This file is what the readers use: the article writer, the topic ideas, the keyword picker and Brand DNA ask here
 * whether a website has a reading, and get it in the shapes they already read of a scan report.
 *
 * HARD RULE: only a module account is ever asked about. An account on a plan sold before the modules holds SEO &
 * GEO Scan on every website and works from its full scans, so for it every function here answers "no reading"
 * after reading the one `subscriptions` row, without touching the table. Nothing changes for it.
 */

/** A website's row. Only the server reads or writes it. */
export interface ReadingRow extends ReadingTimes {
  site_id: string
  user_id: string
  /** What the last run was. */
  mode: ReadingMode
  /** The last run's own id: each of its paid calls is in `ai_usage` with it, and only one run can hold it. */
  run_id: string
  /** Our sentence for the customer when the last run failed, in English. */
  error: string | null
  /** What really went wrong, for staff. */
  error_detail: string | null
  /** The size of AI Content the reading was made at. */
  size: PlanId | null
  host: string | null
  brand: string | null
  market: { country: string; language: string; confirmed?: boolean } | null
  pages: ReadingPage[]
  keywords: KeywordData | null
  analysis: WritingAnalysis | null
  cost_usd: number
  month: string | null
  month_cost_usd: number
}

/** A row without its long parts (the pages, the keywords, the AI part): all that the rules and the claim read. */
export type ReadingHead = Omit<ReadingRow, 'error_detail' | 'host' | 'brand' | 'market' | 'pages' | 'keywords' | 'analysis'>
export const READING_HEAD = 'site_id, user_id, status, mode, run_id, attempts, error, size, cost_usd, month, month_cost_usd, started_at, finished_at, pages_read_at, keywords_at, ai_at'

/** What the rule reads of an account, from its `subscriptions` row (read with STANDING_COLUMNS). */
export function readingAccountOf(row: Record<string, unknown> | null | undefined, now = Date.now()): ReadingAccount {
  const s = standingOf(row as Partial<SubscriptionRow> | null | undefined, now)
  return { scan: s.scan, content: s.content, social: s.social, account: s.account, modules: isModuleAccount(row), paid: s.paid, trial: s.trial }
}

/** How one website stands with its content reading. */
export interface SiteReading {
  accountId: string
  siteId: string
  account: ReadingAccount
  /** The website gets a content reading right now: AI Content works on it and SEO & GEO Scan does not. */
  needed: boolean
  /** Its row, null when it was never read. */
  head: ReadingHead | null
}

/**
 * How a website stands with its content reading. Null for an account on a plan sold before the modules (and for one
 * whose plan cannot be read): it has none, and the table is not asked.
 */
export async function siteReading(db: SupabaseClient, accountId: string, siteId: string, now = Date.now()): Promise<SiteReading | null> {
  const sub = await db.from('subscriptions').select(STANDING_COLUMNS).eq('user_id', accountId).maybeSingle()
  if (sub.error || !isModuleAccount(sub.data)) return null
  const account = readingAccountOf(sub.data as Record<string, unknown>, now)
  const [sites, head, unlimited] = await Promise.all([
    db.from('sites').select(SITE_COVER_COLUMNS).eq('user_id', accountId),
    db.from('content_readings').select(READING_HEAD).eq('site_id', siteId).eq('user_id', accountId).maybeSingle(),
    isUnlimitedAccount(accountId)
  ])
  if (sites.error) dbError(sites.error, 'load websites for the content reading')
  if (head.error) dbError(head.error, 'load content reading')
  return {
    accountId, siteId, account,
    needed: needsContentReading(siteId, account, (sites.data ?? []) as unknown as SiteCoverRow[], unlimited),
    head: (head.data as unknown as ReadingHead | null) ?? null
  }
}

/**
 * What the Content pages are told about a website's reading, in the reader's language. Null for a website that
 * does not get one (it works from its full scans, or the account may not use AI Content at all right now).
 */
export function readingState(event: H3Event, reading: SiteReading | null, now = Date.now()): ContentReadingState | null {
  if (!reading?.needed) return null
  const { head } = reading
  const status = readingStatus(head, now)
  // Past the month's spending stop nothing more is read, so "Try again" would do nothing.
  const spentOut = readingMonthSpent(head, now) >= READING_MONTH_CEILING
  const message = status === 'ready' ? null : status === 'reading' ? READING_RUNNING : spentOut ? READING_TRIED_ENOUGH : head?.error ?? READING_FAILED
  return {
    status,
    message: message && st(event, message),
    canRetry: status === 'failed' && !spentOut,
    startedAt: head?.started_at ?? null,
    readAt: head?.ai_at ?? null
  }
}

/** True when the website has a reading with its AI part: something to plan topics and write articles from. */
export async function hasReading(db: SupabaseClient, accountId: string, siteId: string): Promise<boolean> {
  return !!(await siteReading(db, accountId, siteId))?.head?.ai_at
}

/** A reading as its readers take it: what they read of a scan report, in the same shapes. */
export interface ReadingSource {
  host: string
  brand: string
  market: { country: string; language: string; confirmed?: boolean }
  pages: ReadingPage[]
  keywords: KeywordData
  analysis: WritingAnalysis
  /** When its AI part was written: it is "the newest" when no full scan of the website is younger. */
  readAt: string
}

const NO_KEYWORDS: KeywordData = { available: false, ranked: [], ideas: [] }

/**
 * The reading to work from, or null when the website's newest full scan is the one to use.
 *
 * `reading`: how the website stands (see siteReading), null for a website that never has a reading.
 * `scanAt`: when that full scan was made (null: the website has none). The reading is used when it is the newer of
 * the two. A reading is never thrown away because the account later added SEO & GEO Scan: it stays in use until a
 * full scan of the website is made, and from then on the scan is.
 * Its keyword lists are cut to the size of AI Content the account holds now (`size`), as a scan report is cut to
 * the size of SEO & GEO Scan on every read.
 */
export async function readingToUse(db: SupabaseClient, reading: SiteReading | null, scanAt: string | null | undefined, size: PlanId): Promise<ReadingSource | null> {
  const readAt = reading?.head?.ai_at
  if (!reading || !readAt || (scanAt && new Date(scanAt).getTime() >= new Date(readAt).getTime())) return null
  const { data, error } = await db.from('content_readings').select('host, brand, market, pages, keywords, analysis').eq('site_id', reading.siteId).eq('user_id', reading.accountId).maybeSingle()
  if (error) dbError(error, 'load content reading')
  const row = data as Pick<ReadingRow, 'host' | 'brand' | 'market' | 'pages' | 'keywords' | 'analysis'> | null
  if (!row?.analysis?.seo || !row.host) return null
  const limits = KEYWORD_LIMITS[size]
  const keywords = row.keywords ?? NO_KEYWORDS
  return {
    host: row.host,
    brand: row.brand ?? row.host,
    market: row.market ?? { country: '', language: '' },
    pages: row.pages ?? [],
    keywords: { ...keywords, ranked: keywords.ranked.slice(0, limits.ranked) },
    analysis: { ...row.analysis, seo: { ...row.analysis.seo, keywords: row.analysis.seo.keywords.slice(0, limits.planMax) } },
    readAt
  }
}

/**
 * The pages Brand DNA is read from, when the reading has read them more recently than the website's newest scan
 * (`scanAt`, null when it has none). Null otherwise: Brand DNA then reads the scan's pages, or the website itself.
 */
export async function readingPagesToUse(db: SupabaseClient, accountId: string, siteId: string, scanAt: string | null | undefined): Promise<{ pages: ReadingPage[]; market: { country: string; language: string } | null } | null> {
  const reading = await siteReading(db, accountId, siteId)
  const readAt = reading?.head?.pages_read_at
  if (!readAt || (scanAt && new Date(scanAt).getTime() >= new Date(readAt).getTime())) return null
  const { data, error } = await db.from('content_readings').select('market, pages').eq('site_id', siteId).eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load the pages of the content reading')
  const row = data as Pick<ReadingRow, 'market' | 'pages'> | null
  if (!row?.pages?.length) return null
  return { pages: row.pages, market: row.market ?? null }
}
