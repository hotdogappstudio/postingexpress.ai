import { isSiteProblem, scanFailureCause } from '../../../shared/utils/health'
import { phrase } from '../../../shared/utils/phrases'
import { UI_LANGUAGE_DEFAULT, type UiLanguageCode } from '../../../shared/utils/uiLanguages'
import { reportLanguageFor } from '../account.service'
import { loadSetup } from '../contentSetup.service'
import { classifyAfterScan } from '../insights.service'
import { refundScanCreditIfCheap } from '../credits.service'
import { recordHealth, type HealthNote } from '../health.service'
import { analyze } from './analyze'
import { crawlSite, type PageData } from './crawl'
import { describeImages, withPictures } from './imageAlt'
import { getBacklinks, getKeywords, getRivalGap } from './dataforseo'
import { aiCheckFor, MODELS, SCAN_PLAN } from './models'
import { AiUnavailableError } from './openrouter'
import { runPageSpeed } from './pagespeed'
import { kickScanQueue } from './queue'
import { scanAiRule } from './quota'
import { diagnoseRag } from './rag'
import { scoreChecks } from './score'
import { scanClock, type ScanClock } from './time'
import { failingEngines, guessBrand, measureVisibility, type MentionRow } from './visibility'
import { captureCitations } from '../aiPr/capture'

// Progress bands match the report screen: crawl 0–40, speed & keywords 40–65, AI 65–90, report 90–100.
// English is stored; the report page shows each with tx().
const STAGES = {
  crawl: phrase('Crawling your website'),
  measure: phrase('Checking 8 Google (SEO) signals'),
  ai: phrase('Asking AI assistants about you'),
  report: phrase('Calculating your SEO & GEO scores')
} as const

function progressWriter(scanId: string) {
  let lastWrite = 0
  let pending: Record<string, unknown> | null = null
  const db = useAdminSupabase()
  const flush = async () => {
    if (!pending) return
    const patch = pending
    pending = null
    lastWrite = Date.now()
    const { error } = await db.from('scans').update(patch).eq('id', scanId)
    if (error) console.warn('[scan] progress', error.message)
  }
  return {
    update: (patch: Record<string, unknown>, force = false) => {
      pending = { ...pending, ...patch }
      return force || Date.now() - lastWrite > 1200 ? flush() : Promise.resolve()
    },
    flush
  }
}

const pageRow = (scanId: string, p: PageData) => ({ scan_id: scanId, url: p.url, status_code: p.status, depth: p.depth, data: p })

const mentionRow = (scanId: string, m: MentionRow) => ({
  scan_id: scanId, engine: m.engine, question: m.question, run: m.run, mentioned: m.mentioned, cited: m.cited,
  position: m.position, sentiment: m.sentiment, cited_urls: m.citedUrls, competitors: m.competitors, answer: m.answer
})

/**
 * Where the business is and where it serves customers. What the owner typed in the scan survey wins; otherwise
 * what a past survey saved, then the Brand DNA service area (their words first, then what AI read from the website).
 * Empty strings when nobody said.
 */
async function resolvePlace(db: ReturnType<typeof useAdminSupabase>, scanId: string, survey?: ScanSurvey) {
  let location = survey?.location?.trim() ?? ''
  let serviceArea = survey?.serviceArea?.trim() ?? ''
  if (!location || !serviceArea) {
    try {
      const { data: scan } = await db.from('scans').select('site_id').eq('id', scanId).maybeSingle()
      if (scan?.site_id) {
        const setup = await loadSetup(db, scan.site_id as string)
        if (!location) location = setup.business?.location ?? ''
        if (!serviceArea) serviceArea = setup.business?.serviceArea || setup.brief?.serviceArea?.trim() || setup.profile?.serviceArea?.trim() || ''
      }
    } catch (err) {
      console.warn('[scan] place', (err as Error).message)
    }
  }
  return { location, serviceArea: serviceArea || location }
}

/**
 * The country the owner chose for this website: this scan's own answer, else the one saved from an earlier scan.
 * Blank when they were never asked, which only happens on Autopilot's check-ups of websites added before the question existed.
 */
async function chosenCountry(db: ReturnType<typeof useAdminSupabase>, siteId: string | null | undefined, survey?: ScanSurvey) {
  if (survey?.country) return survey.country
  if (!siteId) return ''
  try {
    return (await loadSetup(db, siteId)).business?.country ?? ''
  } catch (err) {
    console.warn('[scan] country', (err as Error).message)
    return ''
  }
}

/**
 * Competitor gap as the website's last finished scan has it. A quick refresh has no survey, so it names no
 * competitors: it keeps that list instead of buying it again (`measuredAt` says how old it is). Null when the last
 * scan has none, or it could not be read.
 */
async function lastRivalGap(db: ReturnType<typeof useAdminSupabase>, siteId: string | null | undefined, scanId: string): Promise<RivalGapData | null> {
  if (!siteId) return null
  try {
    const { data } = await db.from('scans').select('gap:report->rivalGap').eq('site_id', siteId).eq('status', 'done').neq('id', scanId)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    const gap = (data as { gap?: RivalGapData | null } | null)?.gap
    return gap && Array.isArray(gap.rows) ? gap : null
  } catch (err) {
    console.warn('[scan] last competitor gap', (err as Error).message)
    return null
  }
}

/**
 * Whose scan this is, whether it may use AI and which plan the account is on, read from the scan itself so the rules
 * below never depend on what the caller says. The owner is also who every paid call of the scan is recorded against.
 * `language` is the account owner's dashboard language: new reports are written in that one company language.
 */
async function scanOwner(db: ReturnType<typeof useAdminSupabase>, scanId: string) {
  try {
    const { data } = await db.from('scans').select('user_id, site_id, paid_with, survey, requested_by').eq('id', scanId).maybeSingle()
    const accountId = (data?.user_id as string | undefined) ?? null
    const rule = await scanAiRule(accountId)
    // Prefer the language saved on the survey when the scan was started (covers cookie/dashboard language when the
    // profile was still empty). Otherwise resolve from the owner / requester profiles.
    const fromSurvey = (data?.survey as ScanSurvey | null)?.reportLanguage
    const saved = normalizeUiLanguage(fromSurvey)
    const language: UiLanguageCode = saved
      ?? (accountId
        ? await reportLanguageFor(undefined, accountId, data?.requested_by as string | undefined)
        : UI_LANGUAGE_DEFAULT)
    return {
      accountId, siteId: (data?.site_id as string | undefined) ?? null,
      credit: data?.paid_with === 'credit', internal: data?.paid_with === 'internal', trial: data?.paid_with === 'trial', aiAllowed: rule.allowed, paid: rule.paid, plan: rule.plan,
      language
    }
  } catch (err) {
    console.warn('[scan] ai rule', (err as Error).message)
    return { accountId: null, siteId: null, credit: false, internal: false, trial: false, aiAllowed: false, paid: false, plan: 'starter' as PlanId, language: UI_LANGUAGE_DEFAULT }
  }
}

/**
 * Runs a scan. `trigger` says who started it: the customer, or Autopilot's monthly check-up. That check-up is paid
 * by us (`internal`): its calls are recorded with our own costs, outside the customer's budget.
 */
export async function runScan(scanId: string, domain: string, requested: ScanLevel, survey?: ScanSurvey, trigger: 'customer' | 'autopilot' = 'customer') {
  // The scan's own clock starts here, so it finishes with a report before the server's time limit cuts it off (see scan/time.ts).
  const startedAt = Date.now()
  try {
    const owner = await scanOwner(useAdminSupabase(), scanId)
    const level: ScanLevel = owner.aiAllowed ? requested : 'lite'
    await withUsage({
      accountId: owner.accountId, siteId: owner.siteId, refKind: 'scan', refId: scanId, trigger,
      feature: level === 'lite' ? 'scan_lite' : 'scan_full',
      paidWith: owner.internal ? 'internal' : owner.credit ? 'credit' : owner.trial || !owner.aiAllowed ? 'trial' : 'plan'
    }, usage => scanJob(usage, scanId, domain, requested, owner.aiAllowed, owner.plan, owner.language, scanClock(startedAt, level), survey))
    // Outside the scan's own books: the website's category is our cost (Internal), and only after the account has paid.
    await classifyAfterScan(scanId, { accountId: owner.accountId, siteId: owner.siteId, aiAllowed: owner.paid })
  } finally {
    // A full scan held a place in the line: the next waiting scan may start now.
    if (requested !== 'lite') await kickScanQueue()
  }
}

/** `usage.spent` is what the scan has cost so far, counting every paid call: failed and repeated ones too. */
async function scanJob(usage: UsageScope, scanId: string, domain: string, requested: ScanLevel, aiAllowed: boolean, tier: PlanId, language: UiLanguageCode, clock: ScanClock, survey?: ScanSurvey) {
  const db = useAdminSupabase()
  // What went wrong goes into the health log for staff (/admin/health), with the real error. The customer's report
  // only ever carries the plain notices below.
  const health = (note: HealthNote) => recordHealth(scanId, { ...note, trigger: usage.trigger })
  // HARD RULE: an ended plan, or an account whose subscription cannot be read, never calls an AI model. A running
  // free trial may: its one full scan asks the assistants and writes the report, which stays locked until they pay.
  // It is enforced here, on every scan whatever level or survey was asked for. Such a scan is always a quick one,
  // built from the website and Google data, with our own rule-based summary and fixes.
  const level: ScanLevel = aiAllowed ? requested : 'lite'
  // A quick refresh never asks the AI assistants, so the survey only matters for scans that do. How many assistants
  // and questions a scan covers follows the plan, decided here where the money is spent (see aiCheckFor).
  const ai = aiCheckFor(level, tier, survey?.engines)
  const competitors = ai.engines.length ? survey?.competitors ?? [] : []
  const plan = { ...SCAN_PLAN[level], engines: ai.engines, questions: ai.questions }
  const progress = progressWriter(scanId)
  const notices: string[] = []
  const cost = () => Math.round(usage.spent * 10000) / 10000

  await progress.update({ status: 'running', started_at: new Date().toISOString(), stage: STAGES.crawl, progress: 1, ...(level !== requested ? { level } : {}) }, true)

  try {
    // 1. Crawl
    const live: ScanLive = { pages: [], pagesCount: 0, engines: plan.engines.length }
    const crawl = await crawlSite(domain, {
      maxPages: plan.maxPages,
      maxLinkChecks: plan.maxLinkChecks,
      // A full scan also keeps each page's passages, for "How AI reads your landing pages" (see rag.ts).
      passages: level !== 'lite',
      onPage: (p, count) => {
        live.pages = [...live.pages, { path: p.path, status: p.status }].slice(-12)
        live.pagesCount = count
        if (count === 1) {
          live.homepage = {
            title: !!p.title && p.title.length >= 10,
            h1: p.headings.filter(h => h.level === 1).length === 1,
            imagesOk: p.images.length === 0 || p.images.filter(i => i.alt).length / p.images.length >= 0.8,
            schema: p.schemaTypes.length > 0,
            faq: p.hasFaq
          }
        }
        progress.update({ live, progress: Math.min(38, 2 + Math.round(count / plan.maxPages * 36)) })
      }
    })
    // The market is the country the owner chose. The guess from the website's address is only used when nobody was asked.
    const where = scanMarket(await chosenCountry(db, usage.siteId, survey), crawl.facts.market, crawl.pages[0]?.lang)
    crawl.facts.market = where.market
    await progress.update({ live, progress: 40, stage: STAGES.measure }, true)

    // 2. Speed, keywords and backlinks in parallel. Backlink data is only bought on a plan that includes it
    // (see PLAN_EXTRAS): on the others nothing is asked for, at any scan level, and the report says so.
    // How many ranked keywords are measured follows the plan too (see KEYWORD_LIMITS), at every scan level.
    // Competitor gap is part of the same plans as backlinks. It is bought with the competitors the survey names,
    // so in a full scan only: a quick refresh asks no survey and keeps the list of the website's last scan.
    const homeUrl = crawl.pages[0]!.url
    const [mobileTest, desktopTest, kw, bl, gap] = await Promise.all([
      runPageSpeed(homeUrl, 'mobile'),
      runPageSpeed(homeUrl, 'desktop'),
      getKeywords(crawl.host, where.keywords, KEYWORD_LIMITS[tier].ranked),
      planIncludes(tier, 'backlinks') ? getBacklinks(crawl.host) : null,
      !planIncludes(tier, 'rivals')
        ? null
        : level === 'lite'
          ? lastRivalGap(db, usage.siteId, scanId)
          : getRivalGap(crawl.host, where.keywords, survey?.competitors ?? []).then(g => g.data)
    ])
    const mobile = mobileTest.result
    const performance = [mobile, desktopTest.result].filter((p): p is PerformanceResult => !!p)
    // Notices stay in English (phrase keys) so matchers and staff health pages keep working; the report shows them with tx().
    if (!mobile) {
      notices.push(phrase('Google’s speed test could not test this site right now, so page speed is estimated from load time.'))
      await health({ cause: 'pagespeed', provider: 'pagespeed', model: 'pagespeed', error: mobileTest.error })
    }
    const keywords: KeywordData = kw.data
    const backlinks: BacklinkData = bl ? bl.data : backlinksNotInPlan()
    if (!keywords.available) {
      notices.push(`Keyword volumes: ${keywords.reason}`)
      await health({ cause: 'keywords', provider: 'dataforseo', model: 'dataforseo', error: keywords.reason })
    } else if (where.notice) notices.push(where.notice)
    // Not in the plan is not a failure: no notice on the report and nothing in the health log.
    if (bl && !backlinks.available) {
      notices.push(`Backlinks: ${backlinks.reason}`)
      await health({ cause: 'backlinks', provider: 'dataforseo', model: 'dataforseo', error: backlinks.reason })
    }
    // The Google Search tab says it could not be compared. The report page has no such section, so no notice there.
    // A list kept from an earlier scan already went into the log then.
    if (gap && !gap.available && level !== 'lite') {
      // For staff only: what the provider said, and which websites were asked about.
      const said = [gap.reason, gap.skipped.join(', ')].filter(Boolean).join(' · ')
      await health({ cause: 'rival_gap', provider: 'dataforseo', model: 'dataforseo', error: said })
    }
    await progress.update({ progress: 65, stage: STAGES.ai }, true)

    // 3. AI visibility. A quick refresh skips it; the others stop spending at the scan's cost ceiling.
    let visibility: VisibilityResult | null = null
    let mentions: MentionRow[] = []
    let place = { location: '', serviceArea: '' }
    if (!plan.engines.length) {
      notices.push(AI_NOT_ASKED_NOTICE)
    } else {
      try {
        place = await resolvePlace(db, scanId, survey)
        const v = await measureVisibility(crawl, {
          ...place,
          questions: plan.questions,
          runs: plan.runs,
          engines: plan.engines,
          competitors,
          keywords: [...keywords.ranked, ...keywords.ideas].map(k => k.keyword),
          budget: aiQuestionBudget(level, tier),
          spent: () => usage.spent,
          stopAt: clock.aiStop,
          onProgress: (done, total) => progress.update({ progress: 65 + Math.round(done / total * 24) })
        })
        visibility = v.result
        mentions = v.rows
        const asked = v.engines.reduce((n, e) => n + e.asked, 0)
        const failed = v.engines.reduce((n, e) => n + e.failed, 0)
        if (v.stopped === 'budget') notices.push(phrase('The AI questions stopped early to stay within your plan’s scan allowance, so the AI results cover fewer answers than usual.'))
        if (v.stopped === 'time' && v.rows.length) notices.push(phrase('The AI questions stopped early to keep this scan within its time limit, so the AI results cover fewer answers than usual.'))
        if (v.stopped) {
          await health({
            cause: 'ai_cut_short',
            error: `${v.stopped === 'time' ? 'The scan reached its time limit' : `The scan reached its spending stop of $${scanCostCeiling(level, tier)} for the ${PLANS[tier].name} plan`}: ${v.rows.length} answers were read, where ${plan.questions} questions to ${plan.engines.length} AI assistant${plan.engines.length === 1 ? '' : 's'}, ${plan.runs} times each, were planned.`
          })
        }
        if (v.paused) await health({ cause: 'ai_unavailable', provider: 'openrouter', error: v.paused })
        if (!v.rows.length) {
          visibility = null
          notices.push(v.stopped === 'time'
            ? phrase('This scan ran out of time before the AI assistants could be asked, so AI mentions were not measured this time.')
            : phrase('The AI assistants did not answer this time, so AI mentions could not be measured.'))
          // Out of time or refused by OpenRouter is already in the log under its own name.
          if (!v.stopped && !v.paused) {
            const last = v.engines.find(e => e.lastError)
            await health({ cause: 'ai_no_answers', provider: 'openrouter', error: `${failed} of ${asked} questions failed.${last ? ` Last error (${last.name}, ${last.model}): ${last.lastError}` : ''}` })
          }
        } else if (!v.paused) {
          for (const e of failingEngines(v.engines)) {
            await health({ cause: 'ai_engine', provider: 'openrouter', model: e.model, engine: e.id, error: `${e.failed} of ${e.asked} questions to ${e.name} failed. Last error: ${e.lastError}` })
          }
        }
      } catch (err) {
        const message = (err as Error).message
        const paused = err instanceof AiUnavailableError
        notices.push(paused ? `AI checks are paused: ${message}` : phrase('The AI assistants could not be reached, so AI mentions were not measured this time.'))
        console.warn('[scan] visibility', message)
        // Only the first step can end up here: writing the questions, done by the helper model.
        await health(paused
          ? { cause: 'ai_unavailable', provider: 'openrouter', error: message }
          : { cause: 'ai_no_answers', provider: 'openrouter', model: MODELS.helper, error: `The questions could not be written: ${message}` })
      }
    }
    await progress.update({ progress: 90, stage: STAGES.report }, true)

    // 4. Scores (fixed rules) and the written analysis.
    // English check details go to the AI; the report stores details in the account owner's language.
    const brand = visibility?.brand ?? guessBrand(crawl)
    const measured = { crawl, mobile, backlinks, visibility }
    const english = scoreChecks(measured)
    const say = sayIn(language)
    const { checks, scores } = language === UI_LANGUAGE_DEFAULT ? english : scoreChecks(measured, say)
    // Beside it, a full scan reads the landing pages passage by passage (rag.ts). It has its own rating and changes
    // neither score. It never throws, and never waits longer than the written analysis may.
    const [a, read] = await Promise.all([
      analyze({
        allowAi: aiAllowed, level, plan: tier, language, say, crawl, brand,
        checks: english.checks, scores: english.scores, performance, keywords, backlinks, visibility, deadline: clock.end
      }),
      level === 'lite'
        ? null
        : diagnoseRag({
            crawl, brand, plan: tier, language, keywords, visibility, mentions, place, deadline: clock.end,
            spent: () => usage.spent, budget: aiQuestionBudget(level, tier)
          })
    ])
    if (read?.error) {
      notices.push(phrase('Your landing pages could not be compared with the customer questions this time, so that part of the report shows the page checks only.'))
      await health(read.paused
        ? { cause: 'ai_unavailable', provider: 'openrouter', error: read.error }
        : { cause: 'rag_match', provider: 'openrouter', model: MODELS.helper, error: read.error })
    }
    if (a.aiError) {
      notices.push(a.missing === 'seo'
        ? phrase('The written Google (SEO) analysis could not run this time, so that part of the report is shorter than usual.')
        : a.missing === 'geo'
          ? phrase('The written AI assistants (GEO) analysis could not run this time, so that part of the report is shorter than usual.')
          : phrase('The written analysis uses our standard advice this time because the AI analysis could not run.'))
      await health({
        cause: 'analysis', provider: 'openrouter', model: level === 'lite' ? MODELS.freeAnalysis : MODELS.fullAnalysis,
        error: `${a.missing === 'seo' ? 'The Google (SEO) part' : a.missing === 'geo' ? 'The AI assistants (GEO) part' : 'The whole analysis'} is missing: ${a.aiError}`
      })
    }

    // The written analysis lists pictures without a description, knowing only their file names. A full scan then
    // looks at each listed picture and writes its description, or takes it off the list as decoration (imageAlt.ts).
    // It never throws; a picture it cannot look at keeps what the analysis wrote. Every scan then keeps each listed
    // picture's address, so its card on the report shows the picture.
    const seoPart = a.analysis.seo
    if (seoPart?.imageAlt.length) {
      if (level !== 'lite') {
        const seen = await describeImages({ rows: seoPart.imageAlt, crawl, deadline: clock.end, spent: () => usage.spent, ceiling: scanCostCeiling(level, tier) })
        seoPart.imageAlt = seen.rows
        if (seen.error) console.warn('[scan] image descriptions', `${seen.failed} of ${seen.looked} pictures gave nothing:`, seen.error)
      }
      seoPart.imageAlt = withPictures(seoPart.imageAlt, crawl)
    }

    // What the scan asked, kept with the report: the platform list and the next survey both follow it.
    const picks = visibility ? { survey: { engines: plan.engines.map(e => e.id), competitors, ...place } } : {}
    const report: ScanReport = {
      level,
      host: crawl.host,
      brand,
      language,
      facts: crawl.facts,
      checks,
      performance,
      keywords,
      backlinks,
      ...(gap ? { rivalGap: gap } : {}),
      visibility,
      ...(read?.rag ? { rag: read.rag } : {}),
      ...picks,
      analysis: a.analysis,
      platforms: platformsFor(picks),
      lockedEngines: ai.lockedEngines,
      lockedQuestions: ai.lockedQuestions,
      ...(ai.limits ? { aiLimits: { plan: tier, ...ai.limits } } : {}),
      ...(reportExtrasNotIn(tier).length ? { notInPlan: reportExtrasNotIn(tier) } : {}),
      notices
    }

    // 5. Save pages, AI answers and the report
    for (let i = 0; i < crawl.pages.length; i += 25) {
      const { error } = await db.from('scan_pages').insert(crawl.pages.slice(i, i + 25).map(p => pageRow(scanId, p)))
      if (error) console.warn('[scan] pages', error.message)
    }
    if (mentions.length) {
      const { error } = await db.from('ai_mentions').insert(mentions.map(m => mentionRow(scanId, m)))
      if (error) console.warn('[scan] mentions', error.message)
      // Third-party pages the assistants cited, for the AI PR tab. A failure here never fails the scan.
      if (usage.siteId) {
        await captureCitations({
          siteId: usage.siteId,
          accountId: usage.accountId ?? null,
          domain,
          brand,
          plan: tier,
          mentions: mentions.map(m => ({
            engine: m.engine, citedUrls: m.citedUrls, competitors: m.competitors, mentioned: m.mentioned, answer: m.answer
          })),
          allowAi: aiAllowed,
          // The report is already saved. A short extra window so citation pages can still be read.
          deadline: Date.now() + 20_000
        })
      }
    }
    await progress.update({
      status: 'done', progress: 100, stage: phrase('Done'), scores, report, cost_usd: cost(),
      finished_at: new Date().toISOString()
    }, true)
    // Customer-started scans only: Autopilot check-ups stay out of the activity footprint.
    if (usage.trigger === 'customer' && usage.accountId) {
      const kind = level === 'full' ? 'Full' : 'Lite'
      await recordAccountActivity(usage.accountId, {
        action: 'scan.completed',
        detail: `${kind} scan completed for ${domain}`
      })
    }
  } catch (err) {
    const message = (err as Error).message
    console.error(`[scan] ${domain} failed:`, message)
    const friendly = isSiteProblem(message)
      ? message
      : `We couldn't finish scanning ${domain}. Please try again in a few minutes.`
    await progress.update({ status: 'failed', error: friendly, cost_usd: cost(), finished_at: new Date().toISOString() }, true)
    // The customer reads the friendly sentence; the real error and the step it happened on go to the health log.
    // For their own website that is the sentence and what the website answered (see crawlSite).
    const why = (err as Error).cause
    const siteError = typeof why === 'string' && why ? `${message} ${why}` : message
    await health({ cause: scanFailureCause(message), error: isSiteProblem(message) ? siteError : (err as Error).stack?.split('\n').slice(0, 4).join('\n') ?? message })
    // A scan paid for with an extra credit gives the credit back if it failed before spending real money.
    await refundScanCreditIfCheap(scanId)
    if (usage.trigger === 'customer' && usage.accountId) {
      const kind = level === 'full' ? 'Full' : 'Lite'
      await recordAccountActivity(usage.accountId, {
        action: 'scan.failed',
        detail: `${kind} scan failed for ${domain}`
      })
    }
  }
}
