import { isError } from 'h3'
import { z } from 'zod'
import {
  AI_PR_LIMITS, actionForSource, aiPrNotInDatabase, classifyCitationUrl, hostOf, languageFromPage, normalizeCitationUrl,
  pageMentionsBrand, priorityScore, shouldSkipCitation, urlsFromAnswer, type AiPrSourceType
} from '../../../shared/utils/aiPr'
import type { PlanId } from '../../../shared/utils/plans'
import { loadSetup } from '../contentSetup.service'
import { getDomainRank } from '../scan/dataforseo'
import { MODELS } from '../scan/models'
import { chat } from '../scan/openrouter'
import type { MentionRow } from '../scan/visibility'
import { withUsage } from '../../utils/usage'
import { aiPrDbError, type DbFault } from './db'
import { fetchPublicPage } from './pages'
import { openGap } from './quota'

const FETCH_CAP = 20
const RANK_CAP = 8
const CLASSIFY_CAP = 6
const RANK_FRESH_MS = 14 * 24 * 60 * 60_000
/** Cited pages read at the same time. Twenty pages one after another could take minutes; five at a time cannot. */
const READ_POOL = 5
const SAVE_CHUNK = 200

const classifySchema = z.object({
  sourceType: z.enum(['directory', 'listicle', 'community', 'editorial'])
})

interface CaptureInput {
  siteId: string
  accountId: string | null
  domain: string
  brand: string
  plan: PlanId
  /** An account with no limits. Looked up from the account when it is left out. */
  unlimited?: boolean
  mentions: (Pick<MentionRow, 'engine' | 'citedUrls' | 'competitors' | 'mentioned'> & { answer?: string })[]
  allowAi: boolean
  deadline?: number
  /** When the tab is loading, a missing table or a failed write must surface as an error. */
  strict?: boolean
}

interface Bucket {
  url: string
  domain: string
  count: number
  engines: Set<string>
  competitors: Set<string>
  answerMentionedBrand: boolean
}

function citedOf(row: CaptureInput['mentions'][number]): string[] {
  if (row.citedUrls?.length) return row.citedUrls
  return urlsFromAnswer(row.answer ?? '')
}

function collect(mentions: CaptureInput['mentions'], ownDomain: string): Bucket[] {
  const map = new Map<string, Bucket>()
  for (const row of mentions) {
    for (const raw of citedOf(row)) {
      if (shouldSkipCitation(raw, ownDomain)) continue
      const url = normalizeCitationUrl(raw)
      if (!url) continue
      const domain = hostOf(url)
      if (!domain) continue
      const bucket = map.get(url) ?? { url, domain, count: 0, engines: new Set(), competitors: new Set(), answerMentionedBrand: false }
      bucket.count++
      if (row.engine) bucket.engines.add(row.engine)
      for (const name of row.competitors ?? []) if (typeof name === 'string' && name.trim()) bucket.competitors.add(name.trim())
      if (row.mentioned) bucket.answerMentionedBrand = true
      map.set(url, bucket)
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count)
}

async function classifyAmbiguous(url: string, allowAi: boolean): Promise<AiPrSourceType> {
  const guess = classifyCitationUrl(url)
  if (guess !== 'ambiguous') return guess
  if (!allowAi) return 'editorial'
  try {
    const res = await chat({
      model: MODELS.helper,
      system: 'Classify a third-party web page that an AI assistant cited. directory = a listing or review site a business can join. listicle = a ranked or "best of" article. community = a forum, Reddit, Q&A. editorial = news, blog or magazine. Answer with JSON only.',
      prompt: `URL: ${url}`,
      schema: classifySchema,
      schemaName: 'ai_pr_source_type',
      temperature: 0,
      maxTokens: 40,
      timeoutMs: 20_000,
      tries: 1,
      usage: { section: 'geo', step: 'ai_pr_classify' }
    })
    return res.data.sourceType
  } catch {
    return 'editorial'
  }
}

/** Runs `work` for every item, at most `size` at a time. */
async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) await work(items[next++]!)
  }))
}

interface PageRead { sourceType: AiPrSourceType; brandPresent: boolean; language: string }
interface Fault { context: string; error: DbFault | null }

/**
 * After an AI visibility run: keep every third-party URL the assistants cited, note whether the brand is already
 * on the page, and open an opportunity for each gap. Never throws unless `strict` is set: a scan still finishes
 * if this step fails.
 *
 * Two of these can run for one website at the same moment (the tab opened twice, or opened while a scan ends), so
 * every write is one that may be repeated: a page is saved with "on conflict", a gap is opened by a database
 * function that returns the one already there. One page that cannot be saved does not stop the others: with
 * `strict` the fault is reported once everything else is done.
 */
export async function captureCitations(input: CaptureInput): Promise<void> {
  const faults: Fault[] = []
  try {
    await capture(input, (context, error) => {
      console.warn('[ai-pr]', context, error?.message ?? '')
      faults.push({ context, error })
    })
  } catch (err) {
    if (!input.strict) return console.warn('[ai-pr] capture', (err as Error).message)
    if (isError(err)) throw err
    console.error('[ai-pr] capture', err)
    throw createError({ statusCode: 500, message: 'Something went wrong on our side. Please try again.' })
  }
  const first = faults[0]
  if (input.strict && first) aiPrDbError(first.error, first.context)
}

async function capture(input: CaptureInput, note: (context: string, error: DbFault | null) => void): Promise<void> {
  const buckets = collect(input.mentions, input.domain)
  if (!buckets.length) return
  const db = useAdminSupabase()
  const late = () => !!input.deadline && Date.now() >= input.deadline
  const setup = await loadSetup(db, input.siteId).catch(() => null)
  const fallbackLanguage = setup?.brief?.language || setup?.profile?.language || 'English'
  const brand = input.brand || setup?.brief?.coreProduct || input.domain
  const unlimited = input.unlimited ?? (input.accountId ? await isUnlimitedAccount(input.accountId).catch(() => false) : false)

  // What is saved for this website already: one question each, not two for every cited page.
  const [known, knownOpps] = await Promise.all([
    db.from('ai_citation_sources').select('id, url, domain, engines_citing, competitors_found, domain_rank, last_seen_at').eq('site_id', input.siteId),
    db.from('pr_opportunities').select('id, source_id, priority_score, action_type').eq('site_id', input.siteId)
  ])
  if (known.error) return note('load citation sources', known.error)
  if (knownOpps.error) return note('load opportunities', knownOpps.error)
  const sourceByUrl = new Map(known.data.map(s => [s.url as string, s]))
  const oppBySource = new Map(knownOpps.data.map(o => [o.source_id as string, o]))

  // A rank seen in the last 14 days is used again; the rest are asked for while the pages are being read.
  const freshSince = Date.now() - RANK_FRESH_MS
  const ranks = new Map<string, number | null>()
  for (const s of known.data) {
    if (typeof s.domain_rank === 'number' && new Date(s.last_seen_at as string).getTime() >= freshSince) ranks.set(s.domain as string, s.domain_rank)
  }
  const toRank = [...new Set(buckets.map(b => b.domain))].slice(0, RANK_CAP).filter(d => !ranks.has(d))
  const ranking = Promise.all(toRank.map(async (domain) => { ranks.set(domain, await getDomainRank(domain)) }))

  // Read the pages, a few at a time. A page not reached before the deadline is left for the next scan.
  let ambiguous = 0
  const jobs = buckets.map((bucket, index) => {
    const guess = classifyCitationUrl(bucket.url)
    return { bucket, guess, askAi: guess === 'ambiguous' && ambiguous++ < CLASSIFY_CAP, readPage: index < FETCH_CAP }
  })
  const reads = new Map<string, PageRead>()
  await pool(jobs, READ_POOL, async ({ bucket, guess, askAi, readPage }) => {
    if (late()) return
    const sourceType = guess !== 'ambiguous' ? guess : askAi ? await classifyAmbiguous(bucket.url, input.allowAi) : 'editorial'
    let brandPresent = false
    let language = fallbackLanguage
    if (readPage) {
      const page = await fetchPublicPage(bucket.url)
      if (page?.html) {
        brandPresent = pageMentionsBrand(page.html, brand, input.domain)
        language = languageFromPage(page.html, page.url, fallbackLanguage)
      }
    }
    reads.set(bucket.url, { sourceType, brandPresent, language })
  })
  await ranking

  const now = new Date().toISOString()
  const rows = buckets.filter(b => reads.has(b.url)).map((bucket) => {
    const read = reads.get(bucket.url)!
    const existing = sourceByUrl.get(bucket.url)
    return {
      site_id: input.siteId,
      url: bucket.url,
      domain: bucket.domain,
      source_type: read.sourceType,
      language: read.language,
      // This scan's citations, not a running total: a second scan of the same answers must not inflate the count.
      ai_citation_count: bucket.count,
      engines_citing: [...new Set([...(existing?.engines_citing as string[] | undefined ?? []), ...bucket.engines])],
      competitors_found: [...new Set([...(existing?.competitors_found as string[] | undefined ?? []), ...bucket.competitors])].slice(0, 12),
      brand_present: read.brandPresent,
      domain_rank: ranks.get(bucket.domain) ?? (existing?.domain_rank as number | null | undefined) ?? null,
      last_seen_at: now
    }
  })

  // Saved together. If the database refuses a batch, its pages are saved one by one, so a single page it cannot
  // take (the only reason seen is an address it cannot store) does not cost the others theirs.
  const idByUrl = new Map<string, string>()
  const save = (batch: typeof rows) => db.from('ai_citation_sources').upsert(batch, { onConflict: 'site_id,url' }).select('id, url')
  for (let i = 0; i < rows.length; i += SAVE_CHUNK) {
    const batch = rows.slice(i, i + SAVE_CHUNK)
    const together = await save(batch)
    const saved: { id: unknown; url: unknown }[] = together.error ? [] : [...together.data]
    if (together.error) {
      // A table or a function that is not there fails every page the same way: asking again for each is no use.
      if (aiPrNotInDatabase(together.error) || batch.length === 1) { note('save citation sources', together.error); continue }
      await pool(batch, READ_POOL, async (row) => {
        const alone = await save([row])
        if (alone.error) note('save citation source', alone.error)
        else saved.push(...alone.data)
      })
    }
    for (const s of saved) idByUrl.set(s.url as string, s.id as string)
  }

  const changed: { id: string; score: number; action: string }[] = []
  const gaps: { sourceId: string; score: number; action: string }[] = []
  for (const row of rows) {
    const sourceId = idByUrl.get(row.url)
    if (!sourceId) continue
    const score = priorityScore({ citationCount: row.ai_citation_count, sourceType: row.source_type, domainRank: row.domain_rank })
    const action = actionForSource(row.source_type)
    const opp = oppBySource.get(sourceId)
    if (!opp) {
      if (!row.brand_present) gaps.push({ sourceId, score, action })
    } else if (opp.priority_score !== score || opp.action_type !== action) changed.push({ id: opp.id as string, score, action })
  }

  await pool(changed, READ_POOL, async ({ id, score, action }) => {
    const { error } = await db.from('pr_opportunities').update({ priority_score: score, action_type: action, updated_at: now }).eq('id', id)
    if (error) note('update opportunity', error)
  })

  // The most cited pages first, so a plan with a monthly cap spends it on them: those are opened one after
  // another, and once the cap is full the database answers "no" to every page after it, so nothing more is asked.
  // With no cap the order changes nothing, and several are opened at a time.
  const capped = !unlimited && !!input.accountId && AI_PR_LIMITS[input.plan].gaps != null
  let stop = false
  await pool(gaps, capped ? 1 : READ_POOL, async (gap) => {
    if (stop) return
    try {
      const id = await openGap({
        accountId: input.accountId, siteId: input.siteId, sourceId: gap.sourceId,
        score: gap.score, action: gap.action, plan: input.plan, unlimited
      })
      if (!id) stop = true
    } catch (err) {
      note('open gap', err as DbFault)
      // The function is not on the database: it will not be there for the next page either.
      if (aiPrNotInDatabase(err as DbFault)) stop = true
    }
  })
}

/** Fills for one website that are running now, so a second request joins the first instead of doing it again. */
const filling = new Map<string, { job: Promise<void>; started: number }>()
const FILL_JOIN_MS = 60_000
/** A fill that opened no gap is tried again, but not on every open: it reads the cited pages each time. */
const FILL_AGAIN_MS = 10 * 60_000

/**
 * When the tab opens: fill citation rows from the latest full scan if this website has none yet, if a newer full
 * scan has finished since the last fill, or if pages without the brand were saved and no gap was opened for any.
 */
export function captureFromLastScan(siteId: string, accountId: string, domain: string, plan: PlanId, unlimited: boolean): Promise<void> {
  const running = filling.get(siteId)
  // Joined only while it is young: a fill that hangs must not hold every later request as well.
  if (running && Date.now() - running.started < FILL_JOIN_MS) return running.job
  const entry = { job: fillFromLastScan(siteId, accountId, domain, plan, unlimited), started: Date.now() }
  filling.set(siteId, entry)
  const done = () => { if (filling.get(siteId) === entry) filling.delete(siteId) }
  entry.job.then(done, done)
  return entry.job
}

async function fillFromLastScan(siteId: string, accountId: string, domain: string, plan: PlanId, unlimited: boolean): Promise<void> {
  const db = useAdminSupabase()
  const { data: scan, error: scanError } = await db.from('scans').select('id, report, created_at').eq('site_id', siteId).eq('status', 'done')
    .not('report->visibility', 'is', null).order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (scanError) dbError(scanError, 'load last AI PR scan')
  if (!scan) return

  // Rows are asked for, not a count with `head: true`: a count of a table that is not there comes back empty
  // instead of as an error, and the page would say "no gaps" about a database that has no AI PR.
  const [{ data: latest, error: latestError }, { data: unmentioned, error: unmentionedError }, { data: opps, error: oppError }] = await Promise.all([
    db.from('ai_citation_sources').select('last_seen_at').eq('site_id', siteId).order('last_seen_at', { ascending: false }).limit(1).maybeSingle(),
    db.from('ai_citation_sources').select('id').eq('site_id', siteId).eq('brand_present', false).limit(1),
    db.from('pr_opportunities').select('id').eq('site_id', siteId).limit(1)
  ])
  if (latestError) aiPrDbError(latestError, 'load latest citation source')
  if (unmentionedError) aiPrDbError(unmentionedError, 'find citation sources without the brand')
  if (oppError) aiPrDbError(oppError, 'find opportunities')

  const filledAt = latest?.last_seen_at ? new Date(latest.last_seen_at as string).getTime() : null
  const newerScan = filledAt == null || new Date(scan.created_at as string).getTime() > filledAt
  const gapsNotOpened = filledAt != null && !!unmentioned?.length && !opps?.length && Date.now() - filledAt > FILL_AGAIN_MS
  if (!newerScan && !gapsNotOpened) return

  const { data: mentions, error: mentionError } = await db.from('ai_mentions')
    .select('engine, cited_urls, competitors, mentioned, answer').eq('scan_id', scan.id)
  if (mentionError) dbError(mentionError, 'load AI PR mentions')
  if (!mentions?.length) return
  const report = scan.report as { brand?: string } | null
  await withUsage({
    accountId, siteId, feature: 'ai_pr', trigger: 'customer', paidWith: 'plan'
  }, () => captureCitations({
    siteId, accountId, domain, brand: report?.brand || domain, plan, unlimited,
    mentions: mentions.map(m => ({
      engine: m.engine as string,
      citedUrls: (m.cited_urls as string[]) ?? [],
      competitors: (m.competitors as string[]) ?? [],
      mentioned: !!m.mentioned,
      answer: (m.answer as string) ?? ''
    })),
    allowAi: false,
    strict: true
  }))
}
