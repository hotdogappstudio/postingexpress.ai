import { randomUUID } from 'node:crypto'
import type { H3Event } from 'h3'
import type { Workspace } from '../utils/workspace'
import { moduleNotHeld, siteNotCovered } from '../utils/moduleRefusal'
import { reportLocked, reportSize, sizeAbove, sizeOr } from '../../shared/utils/entitlements'
import { fillAccountCountry, getAccount, reportLanguageFor } from './account.service'
import { requirePlanUse } from './cover.service'
import { loadSetup, saveBusinessInfo } from './contentSetup.service'
import { addSite, listSites } from './sites.service'
import { lockView } from './scan/lock'
import { runScan } from './scan/run'
import { queuePosition, takeScanPlace } from './scan/queue'
import { QUEUE_GIVE_UP_MS } from './scan/time'
import { scanUsage } from './scan/quota'
import { refundCredit, refundScanCreditIfCheap, spendCredit, stuckScanText } from './credits.service'
import { recordHealth } from './health.service'

const STALE_MS = 20 * 60_000
const DAY = 86400_000

const VIEW_COLUMNS = 'id, domain, level, status, progress, stage, live, scores, report, error, created_at, finished_at, started_at, queued_at, paid_with'

interface ScanRow {
  id: string; domain: string; level: ScanLevel; status: ScanStatus; progress: number; stage: string | null
  live: ScanLive | null; scores: ScanScores | null; report: ScanReport | null; error: string | null
  created_at: string; finished_at: string | null; started_at: string | null; queued_at: string | null
  paid_with: string | null
}

/** Said after "all used" to an account sold in modules, which moves up a size instead of buying an extra credit. */
const MOVE_UP_SCANS = phrase('To run more full scans every month, move up a size in Plan & billing.')

const toView = (r: ScanRow, queuePosition: number | null = null): ScanView => ({
  id: r.id, domain: r.domain, level: r.level, locked: false, status: r.status, queuePosition, progress: r.progress, stage: r.stage,
  // The platform list is hand-kept reference data, so every report shows today's rows, even older ones: the rows of
  // the assistants its scan asked (see platformsFor).
  live: r.live, scores: r.scores, report: r.status === 'done' && r.report ? { ...r.report, platforms: platformsFor(r.report), notices: r.report.notices.map(currentNotice) } : null, error: r.error,
  createdAt: r.created_at, finishedAt: r.finished_at
})

const fmtDay = (iso: string, tag = 'en') => new Date(iso).toLocaleDateString(tag, { day: 'numeric', month: 'short' })

/**
 * Starts a scan. Only accounts on a trial or paid plan can scan. Which scan they get is decided here, never by the browser.
 * A trial may run its one full scan and its one quick refresh. Both reports stay locked until the first payment.
 * A paid plan can ask for a full scan or a quick refresh (`mode: 'lite'`).
 * How many AI assistants and questions a full scan covers follows the plan (see AI_SCAN_LIMITS).
 * Each kind has an allowance (see SCAN_QUOTAS and TRIAL_QUOTA). When a paid plan's full scans are used up, a full scan
 * can be paid for with an extra credit bought as a top-up (see credits.service.ts).
 */
export async function createScan(event: H3Event, domain: string, mode: 'main' | 'lite' = 'main', survey?: ScanSurvey): Promise<{ id: string; level: ScanLevel; reused: boolean; queued?: boolean }> {
  const ws = await requireMember(event, 'sites.scan')
  const account = await getAccount(event, ws)
  if (!hasFullAccess(account.access)) {
    throw createError({ statusCode: 402, message: 'Start your 7-day free trial or subscribe to run your analysis.' })
  }

  const db = useServerSupabase(event)
  // Never run two scans of the same site at once, and a full or trial scan is not repeated within a day.
  const { data: recent } = await db.from('scans').select('id, level, status, created_at, report, given_back_at')
    .eq('user_id', ws.accountId).eq('domain', domain).neq('status', 'failed')
    .gte('created_at', new Date(Date.now() - DAY).toISOString()).order('created_at', { ascending: false })
  // Checked before the allowance, so reopening a scan that is already running never counts as a new one.
  const running = recent?.find(s => s.status === 'queued' || s.status === 'running')
  if (running) return { id: running.id, level: running.level, reused: true }

  // The account has a trial or a plan, but SEO & GEO Scan is not one of its modules: it is told that, by name.
  if (account.modules.scan === null) throw moduleNotHeld('scan')
  // On an account sold in modules SEO & GEO Scan works on as many websites, and for as many people, as its own
  // size: a person without a seat in it, or a website it does not work on, is refused before anything is counted.
  if (account.billingModel === 'modules') await requirePlanUse(event, ws.accountId, 'scan', { domain })
  const usage = await scanUsage(db, ws.accountId, account)
  if (!usage.allowed || !usage.main || !usage.lite) {
    throw createError({ statusCode: 402, message: 'Start your 7-day free trial or subscribe to run your analysis.' })
  }
  const level: ScanLevel = mode === 'lite' ? 'lite' : usage.main.level
  // Language the written report should use (owner's dashboard language, with request fallback).
  const language = await reportLanguageFor(event, ws.accountId, ws.user.id)

  // How many AI assistants a full scan asks follows the plan. The form already stops at that number; this is for
  // anything that reaches the server another way. (The scan itself cuts to the plan's size as well, see scan/run.ts.)
  // (An account that does not hold SEO & GEO Scan never gets here: scanUsage has no allowance for it, see below.)
  const scanSize = sizeOr(account.modules.scan)
  const aiLimit = AI_SCAN_LIMITS[scanSize].engines
  if (level !== 'lite' && survey && survey.engines.length > aiLimit) {
    throw aiLimit === 1
      ? sayError(400, 'Your {name} plan asks 1 AI assistant in a full scan. Please pick one, or move to a bigger plan to ask more.', { name: PLANS[scanSize].name })
      : sayError(400, 'Your {name} plan asks up to {limit} AI assistants in a full scan. Please pick {limit} or fewer, or move to a bigger plan to ask more.', { name: PLANS[scanSize].name, limit: aiLimit })
  }

  // A full scan is not repeated within a day. Checked before the allowance and before any credit, so reopening a
  // recent scan is always free: it never uses up the plan's allowance or an extra credit.
  // Exception: when that report was written in a different language, a new scan is allowed so the body can match.
  // A scan we gave back (a fault of ours spoiled its report, see scan/quota.ts) is there to be run again at once.
  const same = recent?.find(s => s.level === level && !s.given_back_at)
  if (same && level !== 'lite' && !await isUnlimitedAccount(ws.accountId, event)) {
    const written = (same as { report?: { language?: string } | null }).report?.language || 'en'
    if (normalizeUiLanguage(written) === language) return { id: same.id, level, reused: true }
  }

  // A scan that failed before it spent real money is not counted against the allowance (see FAILED_SCAN_COUNTS_AT),
  // so without this a website that keeps failing could be scanned again and again, a little money each time.
  // After FAILED_SCANS_PER_DAY of those in a day the next scan waits. For every account, also one with no limits.
  const { data: failedLately, error: failedError } = await db.from('scans').select('created_at')
    .eq('user_id', ws.accountId).eq('status', 'failed').lt('cost_usd', FAILED_SCAN_COUNTS_AT)
    .gte('created_at', new Date(Date.now() - DAY).toISOString()).order('created_at', { ascending: true })
  if (failedError) dbError(failedError, 'count failed scans')
  if (failedLately.length >= FAILED_SCANS_PER_DAY) {
    // The oldest of the last FAILED_SCANS_PER_DAY failures is the one whose day has to pass.
    const oldest = failedLately[failedLately.length - FAILED_SCANS_PER_DAY]!
    const hours = Math.max(1, Math.ceil((new Date(oldest.created_at).getTime() + DAY - Date.now()) / 3600_000))
    const paused = { count: failedLately.length, hours }
    throw hours === 1
      ? sayError(429, '{count} scans did not finish in the last 24 hours, so we have paused new scans for this account. They did not use up your allowance. Please try again in about {hours} hour, or contact us if your website keeps failing.', paused)
      : sayError(429, '{count} scans did not finish in the last 24 hours, so we have paused new scans for this account. They did not use up your allowance. Please try again in about {hours} hours, or contact us if your website keeps failing.', paused)
  }

  const bucket = level === 'lite' ? usage.lite! : usage.main!
  // Once the plan's own allowance is used up, a full scan may come out of the extra-credit wallet instead.
  // Quick refreshes never do, and neither does a trial.
  let useCredit = false
  if (bucket.used >= bucket.limit) {
    useCredit = level === 'full' && usage.canSpendCredits && usage.credits.scan_full > 0
    if (!useCredit) {
      // An account sold in modules buys no extra credits: it is offered the next size, when there is one.
      const moveUp = level === 'full' && usage.canSpendCredits && !usage.canBuyCredits && sizeAbove(scanSize) !== null
      const offer = (refusal: ReturnType<typeof sayError>) => {
        if (!moveUp) return refusal
        const { english, values } = (refusal.data as { say: { english: string; values?: Record<string, string | number> } }).say
        return createError({ statusCode: 429, message: `${st(event, english, values)} ${st(event, MOVE_UP_SCANS)}` })
      }
      // The day the next one frees up (when we know it), written the way the reader's language writes a date.
      const day = usage.resetsAt ? fmtDay(usage.resetsAt, uiLanguageTag(requestUiLanguage(event))) : ''
      const buy = level === 'full' && usage.canBuyCredits
      const used = { limit: bucket.limit, day }
      if (usage.prescan && level === 'full') throw sayError(429, 'You have used the 1 full scan in your free trial. Subscribe to reveal the full report.')
      if (usage.prescan) throw sayError(429, 'You have used the 1 quick refresh in your free trial. Subscribe to run more scans.')
      if (level === 'lite') {
        throw day
          ? sayError(429, 'You\'ve used all {limit} quick refreshes for this month. The next one frees up on {day}.', used)
          : sayError(429, 'You\'ve used all {limit} quick refreshes for this month.', used)
      }
      // A full scan. The message is written out whole for every mix of: one scan or several, the day known or not,
      // extra credits on offer or not. That way each one can be translated as a whole.
      if (bucket.limit === 1) {
        if (day) {
          throw buy
            ? sayError(429, 'You\'ve used your full scan for this month. The next one frees up on {day}. Or buy an extra scan credit to run one now. Quick refreshes are still available.', used)
            : offer(sayError(429, 'You\'ve used your full scan for this month. The next one frees up on {day}. Quick refreshes are still available.', used))
        }
        throw buy
          ? sayError(429, 'You\'ve used your full scan for this month. Or buy an extra scan credit to run one now. Quick refreshes are still available.', used)
          : offer(sayError(429, 'You\'ve used your full scan for this month. Quick refreshes are still available.', used))
      }
      if (day) {
        throw buy
          ? sayError(429, 'You\'ve used all {limit} full scans for this month. The next one frees up on {day}. Or buy an extra scan credit to run one now. Quick refreshes are still available.', used)
          : offer(sayError(429, 'You\'ve used all {limit} full scans for this month. The next one frees up on {day}. Quick refreshes are still available.', used))
      }
      throw buy
        ? sayError(429, 'You\'ve used all {limit} full scans for this month. Or buy an extra scan credit to run one now. Quick refreshes are still available.', used)
        : offer(sayError(429, 'You\'ve used all {limit} full scans for this month. Quick refreshes are still available.', used))
    }
  }

  const sites = await listSites(event, ws.accountId)
  let siteId = sites.find(s => s.domain === domain)?.id
  // The owner tells us which country the business serves, once per website: the keyword data and the AI questions
  // depend on it. It is asked when the website is added (see saveSiteLocation), so a scan normally comes without it.
  // For a website that was never asked, the scan is refused until we know, and the page asks.
  // (Autopilot's own check-ups do not come through here.)
  const known = siteId ? (await loadSetup(useAdminSupabase(event), siteId)).business : null
  if (!survey?.country && !known?.country) throw createError({ statusCode: 400, message: COUNTRY_NEEDED_MESSAGE, data: { code: COUNTRY_NEEDED } })
  if (survey?.country) {
    // The place in words, e.g. "Mong Kok, Hong Kong". Asked with only the country (the pre-scan question), the city
    // we already have is kept; a location typed before the country list existed stands in for the city.
    const city = survey.city ?? (known?.country === survey.country ? known.city : known && !known.country ? known.location : '')
    survey = { ...survey, city, location: placeText(survey.country, city) }
  }
  if (!siteId) {
    // Scanning a new address adds it as a website, so it needs the same permission as adding one.
    if (!ws.can('sites.add')) throw createError({ statusCode: 403, message: 'You do not have permission to add websites. Ask the account owner to allow it.' })
    const added = await addSite(event, ws.accountId, domain)
    siteId = added.id
    // SEO & GEO Scan has no room left for another website: the website is in the account now, and the person is
    // told where to choose the websites the plan works on. Nothing was counted or charged.
    if (added.notCovered.includes('scan')) throw siteNotCovered('scan', domain)
  }

  // The credit is taken as late as possible, once nothing else can refuse the scan, and atomically: if two requests
  // race for the last credit, exactly one wins and the other is turned away without being charged.
  const scanId = randomUUID()
  if (useCredit && !await spendCredit(ws.accountId, 'scan_full', scanId)) {
    throw createError({ statusCode: 429, message: 'You have no extra scan credits left. Buy more to run another full scan.' })
  }
  // reportLanguage is server-set: the written analysis follows it (see scan/run.ts).
  const surveyRow: ScanSurvey = { engines: survey?.engines ?? [], competitors: survey?.competitors ?? [], ...survey, reportLanguage: language }
  const { data, error } = await useAdminSupabase(event).from('scans')
    .insert({
      id: scanId, user_id: ws.accountId, site_id: siteId, domain, level,
      paid_with: useCredit ? 'credit' : usage.prescan ? 'trial' : 'plan', requested_by: ws.user.id, survey: surveyRow
    })
    .select('id').single()
  if (error) {
    if (useCredit) await refundCredit(ws.accountId, 'scan_full', scanId)
    dbError(error, 'create scan')
  }
  // Remember the survey answers for this website (location, service area, competitors, the AI assistants ticked).
  if (survey && (survey.country || survey.location || survey.serviceArea || survey.engines?.length || survey.competitors.length)) {
    await saveBusinessInfo(useAdminSupabase(event), ws.accountId, siteId, survey)
    if (survey.country) await fillAccountCountry(ws.accountId, survey.country)
  }

  // Too many full scans running at once: this one waits its turn (see scan/queue.ts) and its report page says so.
  if (level !== 'lite' && await takeScanPlace(data.id) > 0) return { id: data.id, level, reused: false, queued: true }

  const job = runScan(data.id, domain, level, surveyRow).catch(err => console.error('[scan] job', err))
  event.waitUntil?.(job)
  return { id: data.id, level, reused: false }
}

/** Waiting in line for a place, not started yet. */
const isWaiting = (row: { status: string; queued_at: string | null; started_at: string | null }) =>
  row.status === 'queued' && !!row.queued_at && !row.started_at

/** What is needed to tell that a scan died half-way, and to say where. */
type StoppableScan = Pick<ScanRow, 'id' | 'status' | 'progress' | 'stage' | 'created_at' | 'started_at' | 'queued_at'>

/**
 * A scan whose server died half-way stays "running" in the database. Whoever reads it after its time is up marks it
 * as failed: the report page, and the list of scans the dashboard's scan bar reads (see listScans).
 * Several readers can get here at once (a page asks for the list more than once), so the scan is only changed while
 * it is still unfinished, and only the reader that changed it writes the health log and gives the credit back.
 */
async function markStale<T extends StoppableScan>(row: T): Promise<T> {
  const limit = isWaiting(row) ? QUEUE_GIVE_UP_MS : STALE_MS
  if ((row.status === 'running' || row.status === 'queued') && Date.now() - new Date(row.started_at ?? row.created_at).getTime() > limit) {
    const error = 'This scan took too long and was stopped. Please run it again.'
    const { data: stopped } = await useAdminSupabase().from('scans').update({ status: 'failed', error })
      .eq('id', row.id).in('status', ['queued', 'running']).select('id')
    // Finished, or stopped by another reader, a moment ago: the next read says which.
    if (!stopped?.length) return row
    // The customer reads the sentence above. Where the scan was when it stopped goes to the health log for staff.
    await recordHealth(row.id, { cause: 'timeout', error: stuckScanText(row) })
    await refundScanCreditIfCheap(row.id)
    return { ...row, status: 'failed' as const, error }
  }
  return row
}

/**
 * Reads go through the user's own session, so Row Level Security decides who can see a scan.
 * A trial report is locked here, on the server (see reportLocked): the hidden half is replaced before the response is sent.
 * The parts the account's plan does not include (see PLAN_EXTRAS) are taken out here too, on every read, so an older
 * report or one made on a bigger plan never shows them either.
 */
export async function getScan(event: H3Event, id: string, detail: boolean): Promise<ScanView> {
  const ws = await requireMember(event)
  const [loaded, account] = await Promise.all([loadScanView(event, ws.accountId, id, detail), getAccount(event, ws)])
  const size = reportSize({ ...account.modules, account: account.plan })
  const view = withoutPurse(loaded.report ? { ...loaded, report: reportForPlan(loaded.report, size, sayFor(event)) } : loaded)
  return reportLocked(view.level, account.status, loaded.paidWith, account.modules.scan !== null) ? lockView(view) : view
}

async function loadScanView(event: H3Event, accountId: string, id: string, detail: boolean): Promise<ScanView & { paidWith: string | null }> {
  const { data, error } = await useServerSupabase(event).from('scans').select(VIEW_COLUMNS).eq('id', id).eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load scan')
  if (!data) throw createError({ statusCode: 404, message: 'Scan not found.' })
  const row = await markStale(data as unknown as ScanRow)
  const view = { ...toView(row, await queuePosition(row)), paidWith: row.paid_with }
  if (!detail || view.status !== 'done') return view

  const db = useServerSupabase(event)
  const [pages, mentions] = await Promise.all([
    db.from('scan_pages').select('url, status_code, depth, data').eq('scan_id', id).order('id'),
    db.from('ai_mentions').select('engine, question, run, mentioned, cited, position, sentiment, cited_urls, competitors').eq('scan_id', id).order('id')
  ])
  if (pages.error) dbError(pages.error, 'load scan pages')
  if (mentions.error) dbError(mentions.error, 'load ai mentions')
  view.pages = pages.data.map(p => {
    const d = p.data as { title: string | null; metaDescription?: string | null; words: number; headings: { level: number }[]; images: { alt: string | null }[]; internalLinks: unknown[] }
    return {
      url: p.url, status: p.status_code, depth: p.depth, title: d.title, description: d.metaDescription ?? null, words: d.words,
      h1: d.headings.filter(h => h.level === 1).length,
      imagesMissingAlt: d.images.filter(i => !i.alt).length,
      internalLinks: d.internalLinks.length
    }
  })
  view.mentions = mentions.data.map(m => ({
    engine: m.engine, question: m.question, run: m.run, mentioned: m.mentioned, cited: m.cited, position: m.position,
    sentiment: m.sentiment, citedUrls: m.cited_urls, competitors: m.competitors
  }))
  return view
}

/** The lock decision needs `paidWith`. It is not part of the report the customer receives. */
const withoutPurse = ({ paidWith: _paidWith, ...view }: ScanView & { paidWith: string | null }): ScanView => view

/**
 * One website's recent scans, newest first. Never another website's, so a busy website cannot push this one's scans off the list.
 *
 * A scan that died half-way is marked as failed here too (see markStale). Before, only opening its report did that,
 * so the scan bar on the dashboard went on saying "Scanning…" with no button to scan again (December 2026).
 */
export async function listScans(event: H3Event, accountId: string, domain: string): Promise<ScanListItem[]> {
  const { data, error } = await useServerSupabase(event).from('scans')
    .select('id, domain, level, status, scores, created_at, progress, stage, started_at, queued_at').eq('user_id', accountId).eq('domain', domain)
    .order('created_at', { ascending: false }).limit(30)
  if (error) dbError(error, 'list scans')
  const rows = await Promise.all(data.map(r => r.status === 'queued' || r.status === 'running' ? markStale(r as typeof r & StoppableScan) : r))
  return rows.map(r => ({ id: r.id, domain: r.domain, level: r.level, status: r.status, scores: r.scores, createdAt: r.created_at }))
}

export async function getScanUsage(event: H3Event, ws: Workspace): Promise<ScanUsage> {
  return scanUsage(useServerSupabase(event), ws.accountId, await getAccount(event, ws))
}
