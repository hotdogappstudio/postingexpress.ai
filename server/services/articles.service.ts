import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import type { Workspace } from '../utils/workspace'
import { getAccount } from './account.service'
import { actionUsed, actionWords, giveBackAction, takeAction, tryTakeAction } from './allowance.service'
import { getConnection, getLogin } from './connections.service'
import { coveredSiteIds, isPaidPlan, isTrialPlan, reportSize, sizeAbove, sizeOr, type SiteCoverRow } from '../../shared/utils/entitlements'
import { STANDING_COLUMNS, standingOf, type Standing } from '../utils/standing'
import { moduleNotHeld } from '../utils/moduleRefusal'
import { requirePlanUse, sitesNotCovered } from './cover.service'
import { moduleNotHeldMessage } from '../../shared/utils/moduleTabs'
import { accountSizes, AI_OFF_MESSAGE, buildProfile, contentSize, loadSetup, setupForPlan } from './contentSetup.service'
import { creditBalances, refundCredit, spendCredit } from './credits.service'
import { AiUnavailableError } from './scan/openrouter'
import { sanitizeArticleHtml } from './content/html'
import { generateImage, imageExtension, newCoverIdea } from './content/image'
import { addDays } from '../../shared/utils/adminRange'
import { articleLanguageName } from '../../shared/utils/articleLanguage'
import { COVER_FALLBACK, coverMedium, coverRequest } from '../../shared/utils/coverPrompt'
import { scoreArticle } from '../../shared/utils/articleScore'
import { articleDates, articleShares, cleanSchedule, KEYWORD_PLAN_DAYS, keywordDates, lastDayOfMonth, monthRoom, monthsBetween, scheduleText, shareSummary, type ShareSite } from '../../shared/utils/articleShare'
import { imageFileBase, slugify } from '../../shared/utils/articleText'
import { READING_NEEDED_TO_WRITE, READING_WAIT_TO_WRITE, readingStatus } from '../../shared/utils/contentReading'
import { BlogError, type BlogLogin, type BlogPost, webLink } from './content/blog'
import { publishCafe24 } from './content/cafe24'
import { publishShopify } from './content/shopify'
import { publishShopline } from './content/shopline'
import { publishWix } from './content/wix'
import { publishWordPress } from './content/wordpress'
import { openReading } from './content/reading'
import { hasReading, readingToUse, siteReading } from './content/readingStore'
import { planTopics, writeArticleContent, writingLanguage, type WritingContext } from './content/writer'
import { siteByDomain } from './sites.service'

/**
 * The article calendar. Each paid plan includes a number of articles per calendar month, shared by the
 * account's websites. Autopilot plans the month's topics from the latest full scan, writes each article
 * (text and picture) a couple of days before its date, and, if the website allows it, publishes it on the day.
 * Rows are only written by the server; the browser reads them through these functions.
 */

export const ARTICLE_BUCKET = 'article-images'
const WRITING_TIMEOUT_MS = 20 * 60_000
const PUBLISHING_TIMEOUT_MS = 10 * 60_000
const COLUMNS = 'id, user_id, site_id, planned_for, topic, keyword, language, tone, source, reason, status, title, meta_description, slug, image_path, image_alt, image_options, image_prompt, image_ideas, image_uploads, error, cost_usd, published_url, published_at, writing_started_at, updated_at, created_at, keywords, seo_score, embed_published_at, paid_with, writes, write_period'

interface ArticleRow {
  id: string; user_id: string; site_id: string; planned_for: string; topic: string; keyword: string | null; language: string; tone: string
  source: 'autopilot' | 'manual'; reason: string | null; status: ArticleStatus; title: string | null; meta_description: string | null; slug: string | null
  image_path: string | null; image_alt: string | null; image_options: string[]; image_prompt: string | null; error: string | null; cost_usd: number; published_url: string | null
  published_at: string | null; writing_started_at: string | null; updated_at: string; created_at: string; keywords: string[] | null; seo_score: number | null; embed_published_at: string | null; html?: string | null
  /** The descriptions "Re-generate" has drawn covers from so far (the first cover's is `image_prompt`). */
  image_ideas: string[] | null
  /** The pictures the person uploaded themselves. The others were made by our AI (the Social tab tells Instagram so). */
  image_uploads: string[] | null
  /** Which allowance paid for it: the plan's monthly articles, one extra article credit, or one of the free trial's articles. */
  paid_with: 'plan' | 'credit' | 'trial'
  /** How many times the text has been written (see ARTICLE_WRITE_LIMIT). */
  writes: number
  /**
   * The month ('2026-12') whose `article_write` allowance this article's writing holds. Null: not written from the
   * plan yet, or paid for some other way. Set when the writing starts, cleared when it fails.
   */
  write_period: string | null
}

class Refusal extends Error {}

// ---------- Dates ----------
const ymd = (d: Date) => d.toISOString().slice(0, 10)
const thisMonth = () => new Date().toISOString().slice(0, 7)
/**
 * Today for the person who pressed a button: the day their browser sent, so their schedule starts on the day they
 * see. A day that is not within a day of the server's today is not believed, and the server's today is used.
 */
function personDay(from?: string): string {
  const today = ymd(new Date())
  return from && from >= addDays(today, -1) && from <= addDays(today, 1) ? from : today
}
function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return { start: ymd(new Date(Date.UTC(y, m - 1, 1))), end: ymd(new Date(Date.UTC(y, m, 1))) }
}

// ---------- Plans ----------
// Monthly articles are part of paid plans. A running free trial gets a taste of the writer: TRIAL_ARTICLES articles
// with TRIAL_IMAGE_LIMIT picture each, then the plan unlocks the rest. Both are part of AI Content: an account that
// does not hold that module has neither (see loadPlan and contentStanding).

// phrase(...) marks a sentence that is kept here and sent later, so the translator finds it (see shared/utils/phrases.ts).
const notPaidReason = (status: PlanStatus) => status === 'trialing'
  ? phrase('Monthly articles start when your paid plan starts. Your free trial includes 3 articles to try.')
  : phrase('Choose a plan to get articles written for you every month.')
const TRIAL_USED = phrase('You have used the 3 articles in your free trial. Subscribe to get articles written for you every month.')
const STUCK_WRITING = 'Writing took too long. Press "Write it now" to try again.'

/**
 * What an account may write: `plan` is the size of AI Content it holds (the smallest when it holds none, and then
 * neither `paid` nor `trial` is set, so nothing is written).
 */
function contentStanding(s: Pick<Standing, 'content' | 'paid' | 'trial' | 'status' | 'access' | 'billingModel'>) {
  const held = s.content !== null
  const plan = sizeOr(s.content)
  // Extra credits: any paid account spends the ones it holds. Only one of the plans sold before the modules buys
  // more; an account sold in modules is offered the next size instead, when there is one.
  const canSpendCredits = held && canUseCredits(s.status, s.access)
  const modules = s.billingModel === 'modules'
  return {
    plan, status: s.status, paid: held && s.paid, trial: held && s.trial,
    // The account has a running trial or plan, and AI Content is not one of its modules: it is told that, by name.
    missing: !held && (s.paid || s.trial),
    // Sold in modules: AI Content works on as many websites, and for as many people, as its own size (see requireCover).
    modules,
    canSpendCredits, canBuyCredits: canSpendCredits && !modules, moveUp: canSpendCredits && modules && sizeAbove(plan) !== null
  }
}
/** Said after "all used" to an account sold in modules, which moves up a size instead of buying an extra credit. */
const MOVE_UP_ARTICLES = phrase('To get more articles every month, move up a size in Plan & billing.')

async function loadPlan(db: SupabaseClient, accountId: string) {
  const { data, error } = await db.from('subscriptions').select(STANDING_COLUMNS).eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load subscription')
  const standing = contentStanding(standingOf(data))
  const quota = await isUnlimitedAccount(accountId) ? UNLIMITED : PLANS[standing.plan].articlesPerMonth
  return { ...standing, quota }
}

/** How many of the trial's articles have been taken (of TRIAL_ARTICLES), and how many topic-idea requests it has used. */
async function trialUse(db: SupabaseClient, accountId: string) {
  const { data, error } = await db.from('subscriptions').select('trial_articles_used, trial_ideas_used').eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load trial use')
  return { articlesUsed: Number(data?.trial_articles_used ?? 0), ideasUsed: Number(data?.trial_ideas_used ?? 0) }
}

/**
 * How much of a month's plan articles is taken: the articles written in that month, plus the ones on that month's
 * calendar that still wait to be written.
 *
 * An article is counted in the month it is written (the `article_write` allowance, see ACTION_LIMITS), because that
 * is the month it costs money in. So an article written early for a later month counts where it was written and not
 * again on its date, and deleting a written article does not give its place back. Articles paid for with an extra
 * credit or with the free trial are in neither number.
 */
async function countMonth(db: SupabaseClient, accountId: string, month: string): Promise<number> {
  const { start, end } = monthRange(month)
  const [waiting, written] = await Promise.all([
    db.from('articles').select('id', { count: 'exact', head: true }).eq('user_id', accountId).eq('paid_with', 'plan').is('write_period', null)
      .gte('planned_for', start).lt('planned_for', end),
    actionUsed(accountId, 'article_write', month)
  ])
  if (waiting.error) dbError(waiting.error, 'count articles')
  return (waiting.count ?? 0) + written
}

// ---------- Each website's part of the month ----------
// The plan's articles are shared between the account's websites: each website keeps a number and a schedule, and
// "Plan my month" and Autopilot plan no more than that for it (see shared/utils/articleShare.ts).

/** What sharing and planning need of a website. */
interface PlanSite extends ShareSite { domain: string; schedule: ArticleSchedule | null }

/** All the account's websites, oldest first, with the number and the schedule each one keeps. */
async function planSites(db: SupabaseClient, accountId: string): Promise<PlanSite[]> {
  const { data, error } = await db.from('sites').select('id, domain, created_at, autopilot, articles_per_month, article_schedule, scan_covered, content_covered').eq('user_id', accountId).order('created_at').order('id')
  if (error) dbError(error, 'list sites')
  const rows = data as (SiteCoverRow & { domain: string; autopilot: boolean; articles_per_month: number | null; article_schedule: unknown })[]
  const off = await sitesWithoutContent(db, accountId, rows)
  return rows.map(r => off.has(r.id)
    // AI Content does not work on this website: it has no part of the month's articles, so the websites the plan
    // does work on share all of them, and Autopilot plans nothing for it.
    ? { id: r.id, domain: r.domain, autopilot: false, chosen: 0, schedule: cleanSchedule(r.article_schedule) }
    : { id: r.id, domain: r.domain, autopilot: r.autopilot, chosen: r.articles_per_month, schedule: cleanSchedule(r.article_schedule) })
}

/**
 * The websites of an account sold in modules that AI Content does not work on: the plan works on as many websites
 * as its own size, and the customer chooses which (see shared/utils/planCover.ts). None on a plan sold before the
 * modules. An account with one website, marked for AI Content, is not even asked about its plan.
 */
async function sitesWithoutContent(db: SupabaseClient, accountId: string, sites: readonly SiteCoverRow[]): Promise<Set<string>> {
  if (sites.length < 2 && sites.every(s => s.content_covered !== false)) return new Set()
  const { data, error } = await db.from('subscriptions').select(STANDING_COLUMNS).eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load subscription')
  const standing = standingOf(data)
  if (standing.billingModel !== 'modules') return new Set()
  const covered = coveredSiteIds(sites, 'content', standing, await isUnlimitedAccount(accountId))
  return new Set(sites.filter(s => !covered.has(s.id)).map(s => s.id))
}

/**
 * How many of a month's plan articles each website has: the ones it wrote in that month, plus the ones on that
 * month's calendar that still wait to be written. The same rule as countMonth, per website. (A written article that
 * was deleted still counts for the account, but for no website.)
 */
async function takenBySite(db: SupabaseClient, accountId: string, month: string): Promise<Map<string, number>> {
  const { start, end } = monthRange(month)
  const [waiting, written] = await Promise.all([
    db.from('articles').select('site_id').eq('user_id', accountId).eq('paid_with', 'plan').is('write_period', null)
      .gte('planned_for', start).lt('planned_for', end),
    db.from('articles').select('site_id').eq('user_id', accountId).eq('write_period', month)
  ])
  if (waiting.error) dbError(waiting.error, 'count waiting articles')
  if (written.error) dbError(written.error, 'count written articles')
  const taken = new Map<string, number>()
  for (const r of [...waiting.data, ...written.data]) taken.set(r.site_id as string, (taken.get(r.site_id as string) ?? 0) + 1)
  return taken
}

/** The date of a website's latest article before `day`, or null. */
async function lastArticleDay(db: SupabaseClient, siteId: string, day: string): Promise<string | null> {
  const { data, error } = await db.from('articles').select('planned_for').eq('site_id', siteId).lt('planned_for', day).order('planned_for', { ascending: false }).limit(1)
  if (error) dbError(error, 'find last article')
  return (data[0]?.planned_for as string | undefined) ?? null
}

/** One website's part of `month`, for the box on its calendar and the "Plan my month" step. `quota`: what the plan includes. */
async function loadShare(db: SupabaseClient, accountId: string, siteId: string, month: string, quota: number): Promise<ArticleShare> {
  const [sites, taken, lastDate] = await Promise.all([planSites(db, accountId), takenBySite(db, accountId, month), lastArticleDay(db, siteId, monthRange(month).start)])
  return { ...shareSummary(quota, sites, siteId), taken: taken.get(siteId) ?? 0, schedule: sites.find(s => s.id === siteId)?.schedule ?? null, lastDate }
}

/**
 * Saves how many of the plan's monthly articles a website gets, and the days they go on. The number has to fit next
 * to what the account's other websites chose: together they are never more than the plan includes.
 */
export async function saveArticleShare(event: H3Event, ws: Workspace, input: { domain: string; articles: number; schedule: ArticleSchedule }): Promise<ArticleShare> {
  const site = await siteByDomain(event, ws.accountId, input.domain)
  const db = useAdminSupabase(event)
  const plan = await requirePaid(db, ws.accountId, { event, siteId: site.id })
  // What the plan itself includes, also on a testing account with no limits: Autopilot plans no more than that.
  const quota = autopilotArticles(plan.plan, plan.quota)
  const { assignedToOthers } = shareSummary(quota, await planSites(db, ws.accountId), site.id)
  const max = quota - assignedToOthers
  if (input.articles > max) {
    const name = PLANS[plan.plan].name
    throw assignedToOthers
      ? sayError(409, 'Your {name} plan includes {quota} articles a month and your other websites have {assignedToOthers} of them, so this website can have up to {max}. Choose a smaller number, or lower another website\'s number first.', { name, quota, assignedToOthers, max })
      : sayError(409, 'Your {name} plan includes {quota} articles a month. Choose {quota} or fewer.', { name, quota })
  }
  const { error } = await db.from('sites').update({ articles_per_month: input.articles, article_schedule: input.schedule }).eq('id', site.id).eq('user_id', ws.accountId)
  if (error) dbError(error, 'save article share')
  return loadShare(db, ws.accountId, site.id, thisMonth(), quota)
}

/**
 * Where "Add to calendar" in the keyword picker can put topics for a website from `from` on: for each of the coming
 * months, how many more articles the website takes (its own number less what it has there, and never more than the
 * plan has free in that month), plus the days it already has an article on. `quota`: what the plan includes.
 */
async function loadRoom(db: SupabaseClient, accountId: string, siteId: string, from: string, quota: number): Promise<ArticleRoom> {
  const to = addDays(from, KEYWORD_PLAN_DAYS)
  const [sites, booked, last, months] = await Promise.all([
    planSites(db, accountId),
    db.from('articles').select('planned_for').eq('site_id', siteId).gte('planned_for', from).lte('planned_for', to),
    lastArticleDay(db, siteId, from),
    Promise.all(monthsBetween(from, to).map(async (month) => {
      const [used, taken] = await Promise.all([countMonth(db, accountId, month), takenBySite(db, accountId, month)])
      return { month, used, taken: taken.get(siteId) ?? 0 }
    }))
  ])
  if (booked.error) dbError(booked.error, 'list booked days')
  const number = articleShares(quota, sites).get(siteId) ?? 0
  return {
    from, to,
    months: months.map(m => ({ month: m.month, room: monthRoom(number, m.taken, quota, m.used), number, taken: m.taken })),
    busy: [...new Set(booked.data.map(b => b.planned_for as string))].sort(),
    last,
    schedule: sites.find(s => s.id === siteId)?.schedule ?? null
  }
}

/** For the "Add to calendar" step: the days it shows are worked out in the browser from this, with keywordDates. */
export async function getArticleRoom(event: H3Event, ws: Workspace, domain: string, from?: string): Promise<ArticleRoom> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  const plan = await requirePaid(db, ws.accountId, { event, siteId: site.id })
  return loadRoom(db, ws.accountId, site.id, personDay(from), autopilotArticles(plan.plan, plan.quota))
}

/** Most articles Autopilot writes in one hourly run, over all accounts. */
const AUTOPILOT_WRITES_PER_RUN = 3
/** Autopilot asks the AI for a website's topics at most once in this long, however often its hourly run finds room. */
const AUTOPILOT_PLAN_EVERY_SECONDS = 23 * 3600

/** The account's article balance: plan articles left this month, extra credits, and what is scheduled in the next 30 days. */
export async function getArticleUsage(event: H3Event, ws: Workspace): Promise<ArticleUsage> {
  const db = useAdminSupabase(event)
  const now = new Date()
  const [plan, credits, used, scheduled] = await Promise.all([
    loadPlan(db, ws.accountId),
    creditBalances(db, ws.accountId),
    countMonth(db, ws.accountId, thisMonth()),
    db.from('articles').select('id', { count: 'exact', head: true }).eq('user_id', ws.accountId)
      .gte('planned_for', ymd(now)).lt('planned_for', ymd(new Date(now.getTime() + 30 * 86400_000)))
  ])
  if (scheduled.error) dbError(scheduled.error, 'count scheduled articles')
  return {
    paid: plan.paid, quota: plan.quota, used,
    renewsOn: ymd(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))),
    creditsLeft: credits.article, scheduled: scheduled.count ?? 0, canBuyCredits: plan.canBuyCredits, canSpendCredits: plan.canSpendCredits
  }
}

// ---------- Reading ----------
/** A writing that has run past WRITING_TIMEOUT_MS: the server stopped before the job could save "ready" or "failed". */
const isStuck = (r: Pick<ArticleRow, 'status' | 'writing_started_at' | 'updated_at'>) =>
  r.status === 'writing' && Date.now() - new Date(r.writing_started_at ?? r.updated_at).getTime() > WRITING_TIMEOUT_MS

/**
 * Lets go of writing that was cut off: the article goes to "failed", so it can be written again, changed or deleted.
 * Done for one article the moment someone opens or acts on it, and for all of them by Autopilot's hourly run.
 * The article keeps the month it holds: the money may have been spent, and the next try is then not counted a
 * second time (see startWriting).
 */
async function releaseStuckWriting(db: SupabaseClient, id?: string): Promise<void> {
  let q = db.from('articles').update({ status: 'failed', error: STUCK_WRITING })
    .eq('status', 'writing').lt('writing_started_at', new Date(Date.now() - WRITING_TIMEOUT_MS).toISOString())
  if (id) q = q.eq('id', id)
  const { error } = await q
  if (error) console.error('[articles] release stuck writing', error.message)
}

function toArticle(r: ArticleRow, domain: string, db: SupabaseClient): Article {
  const stuck = isStuck(r)
  // Do not relabel previously written content. Pending topics show the language they will be written in.
  const language = !r.writes && ['planned', 'writing', 'failed'].includes(r.status) ? articleLanguageName(r.language) : r.language
  const publicUrl = (path: string) => db.storage.from(ARTICLE_BUCKET).getPublicUrl(path).data.publicUrl
  return {
    id: r.id, domain, plannedFor: r.planned_for, topic: r.topic, keyword: r.keyword, language, tone: r.tone, source: r.source, reason: r.reason,
    status: stuck ? 'failed' : r.status, title: r.title, metaDescription: r.meta_description,
    imageUrl: r.image_path ? publicUrl(r.image_path) : null,
    imageAlt: r.image_alt, slug: r.slug, keywords: r.keywords?.length ? r.keywords : r.keyword ? [r.keyword] : [], createdAt: r.created_at, embedPublishedAt: r.embed_published_at, imageOptions: (r.image_options ?? []).filter(p => !isPending(p)).map(publicUrl), error: stuck ? STUCK_WRITING : r.error,
    publishedUrl: r.published_url, publishedAt: r.published_at, updatedAt: r.updated_at,
    writesLeft: Math.max(0, ARTICLE_WRITE_LIMIT - (r.writes ?? 0)),
    takesAllowance: waitsForPlan(r) && (r.writes ?? 0) < ARTICLE_WRITE_LIMIT,
    ...(r.html !== undefined ? { html: r.html } : {})
  }
}

/**
 * True when the website has a finished scan with the written analysis, which topics and articles are built from.
 * A website AI Content works on without SEO & GEO Scan has no such scan: its content reading counts instead (see
 * content/reading.ts). That is only looked at when there is no scan, so a website with one is answered as before.
 */
async function hasAnalysis(db: SupabaseClient, accountId: string, domain: string, siteId: string): Promise<boolean> {
  const q = db.from('scans').select('id').eq('user_id', accountId).eq('domain', domain).eq('status', 'done').not('report->analysis->seo', 'is', null)
  const { data, error } = await q.limit(1)
  if (error) dbError(error, 'find analysis')
  return data.length > 0 || await hasReading(db, accountId, siteId)
}

const NO_SCAN = phrase('Run a full scan of this website first, so we know what to write about.')
/**
 * Why nothing can be written for a website yet, in our own words. A website that is waiting for its content
 * reading is told that: it has no full scans to run. Every other website is asked for a full scan, as before.
 */
async function noAnalysisSentence(db: SupabaseClient, accountId: string, siteId: string): Promise<string> {
  const reading = await siteReading(db, accountId, siteId)
  if (!reading?.needed) return NO_SCAN
  return readingStatus(reading.head, Date.now()) === 'failed' ? READING_NEEDED_TO_WRITE : READING_WAIT_TO_WRITE
}
const noAnalysis = async (db: SupabaseClient, accountId: string, siteId: string) =>
  createError({ statusCode: 409, message: await noAnalysisSentence(db, accountId, siteId) })

export async function getArticleMonth(event: H3Event, ws: Workspace, domain: string, month: string): Promise<ArticleMonth> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  const { start, end } = monthRange(month)
  const account = await getAccount(event, ws)
  const standing = contentStanding({
    content: account.modules.content, billingModel: account.billingModel, status: account.status, access: account.access,
    paid: isPaidPlan(account.status, account.access), trial: isTrialPlan(account.status, account.access)
  })
  const { trial, paid } = standing
  const [articles, used, analysis, connection, credits, taste, share, opened] = await Promise.all([
    db.from('articles').select(COLUMNS).eq('site_id', site.id).gte('planned_for', start).lt('planned_for', end).order('planned_for'),
    countMonth(db, ws.accountId, month),
    hasAnalysis(db, ws.accountId, domain, site.id),
    getConnection(site.id),
    creditBalances(db, ws.accountId),
    trial ? trialUse(db, ws.accountId) : Promise.resolve(null),
    // Only a paid plan has monthly articles to share between its websites.
    paid ? loadShare(db, ws.accountId, site.id, month, PLANS[standing.plan].articlesPerMonth) : Promise.resolve(null),
    // Where the website's content reading stands (null for a website that works from its full scans). Opening the
    // article calendar is one of the moments a first reading is started.
    openReading(event, ws.accountId, site.id)
  ])
  if (articles.error) dbError(articles.error, 'list articles')
  // A trial can write until its articles are all taken; after that the page explains what paying adds.
  const trialOut = trial && taste!.articlesUsed >= TRIAL_ARTICLES
  const canWrite = paid || (trial && !trialOut)
  return {
    month, articles: (articles.data as ArticleRow[]).map(r => toArticle(r, domain, db)),
    creditsLeft: credits.article, canBuyCredits: standing.canBuyCredits, canSpendCredits: standing.canSpendCredits,
    quota: await isUnlimitedAccount(ws.accountId, event) ? UNLIMITED : PLANS[standing.plan].articlesPerMonth, used, canWrite,
    reason: paid ? null : trial ? (trialOut ? st(event, TRIAL_USED) : null)
      : standing.missing ? moduleNotHeldMessage('content', sayFor(event)) : st(event, notPaidReason(account.status)),
    hasAnalysis: analysis, reading: opened.state, connection,
    trial: trial ? { articlesUsed: Math.min(taste!.articlesUsed, TRIAL_ARTICLES), articleLimit: TRIAL_ARTICLES, imageLimit: TRIAL_IMAGE_LIMIT, ideasLeft: Math.max(0, TRIAL_IDEA_REQUESTS - taste!.ideasUsed) } : null,
    share
  }
}

async function loadOwned(db: SupabaseClient, accountId: string, id: string, withHtml = false): Promise<ArticleRow & { domain: string }> {
  const read = () => db.from('articles').select(`${COLUMNS}${withHtml ? ', html' : ''}, sites(domain)`).eq('id', id).eq('user_id', accountId).maybeSingle()
  let { data, error } = await read()
  // A writing that was cut off is let go here, so the article can be written again, changed or deleted straight
  // away. Before, only Autopilot's hourly run did it, and until then every button answered "wait until we finish".
  if (data && isStuck(data as unknown as ArticleRow)) {
    await releaseStuckWriting(db, id)
    ;({ data, error } = await read())
  }
  if (error) dbError(error, 'load article')
  if (!data) throw createError({ statusCode: 404, message: 'Article not found.' })
  const row = data as unknown as ArticleRow & { sites: { domain: string } }
  return { ...row, domain: row.sites.domain }
}

export async function getArticle(event: H3Event, ws: Workspace, id: string): Promise<Article> {
  const db = useAdminSupabase(event)
  const row = await loadOwned(db, ws.accountId, id, true)
  return toArticle(row, row.domain, db)
}

// ---------- Changing ----------
/**
 * Who asks for AI Content's work and for which website, on an account sold in modules: the plan works on as many
 * websites, and for as many people, as its own size (see requirePlanUse in cover.service.ts). `siteId` is left out
 * where the website is only known from the article, which then asks again with it (requireCover). Null is a staff
 * member working on a customer's account: not held to the customer's choice of websites and people.
 */
type ContentUse = { event: H3Event; siteId?: string } | null
const requireCover = (plan: { modules: boolean }, accountId: string, use: ContentUse) =>
  use && plan.modules ? requirePlanUse(use.event, accountId, 'content', use.siteId ? { id: use.siteId } : null) : undefined

async function requirePaid(db: SupabaseClient, accountId: string, use: ContentUse) {
  const plan = await loadPlan(db, accountId)
  if (!plan.paid) throw plan.missing ? moduleNotHeld('content') : createError({ statusCode: 402, message: notPaidReason(plan.status) })
  await requireCover(plan, accountId, use)
  return plan
}

/**
 * For the things a free trial may try (write its few articles, ask for topic ideas, make one picture for each article): a paid plan
 * passes, a running trial passes, anyone else is turned away. What a trial may do inside each is limited where it is used.
 */
async function requireWriter(db: SupabaseClient, accountId: string, use: ContentUse) {
  const plan = await loadPlan(db, accountId)
  if (!plan.paid && !plan.trial) throw plan.missing ? moduleNotHeld('content') : createError({ statusCode: 402, message: notPaidReason(plan.status) })
  await requireCover(plan, accountId, use)
  return plan
}

/**
 * For changing an article that exists, where nothing new is written: its text, its topic, its date, its picture,
 * marking it as pasted, and showing it in the embed. On an account sold in modules that is AI Content's work like
 * the writing itself: without the module, on a website it does not work on, or for a person with no seat in it,
 * the article stays as it is, and the request is refused with the sentence of the lock card.
 *
 * Reading never comes here (getArticle, listAllArticles): an article that exists stays readable, and can be copied,
 * after AI Content is removed (decided by the owner on 29 December 2026). Nor does taking something away: deleting
 * an article, taking it off the embed, unmarking it as pasted.
 *
 * An account on a plan sold before the modules passes whatever its plan, trial or payment says, as it always did.
 * So does an account with no running plan or trial (`missing` is not set for it): the dashboard is closed to it
 * (see app/middleware/auth.ts), and what these requests answered it before is left as it was.
 */
export async function requireArticleChange(event: H3Event, accountId: string, siteId: string): Promise<void> {
  const plan = await loadPlan(useAdminSupabase(event), accountId)
  if (!plan.modules) return
  if (plan.missing) throw moduleNotHeld('content')
  await requirePlanUse(event, accountId, 'content', { id: siteId })
}

/** The same by the article's id, for a route that does not read the article itself (the embed switch). */
export async function requireArticleChangeOf(event: H3Event, ws: Workspace, id: string): Promise<void> {
  const row = await loadOwned(useAdminSupabase(event), ws.accountId, id)
  await requireArticleChange(event, ws.accountId, row.site_id)
}

/** Most articles on one day of a website's calendar. */
export const MAX_PER_DAY = 2

async function requireRoomOnDay(db: SupabaseClient, siteId: string, day: string, exceptId?: string) {
  let q = db.from('articles').select('id', { count: 'exact', head: true }).eq('site_id', siteId).eq('planned_for', day)
  if (exceptId) q = q.neq('id', exceptId)
  const { count, error } = await q
  if (error) dbError(error, 'check day')
  if ((count ?? 0) >= MAX_PER_DAY) throw sayError(409, 'That day already has {max} articles. Pick another day.', { max: MAX_PER_DAY })
}

async function requireRoomInMonth(db: SupabaseClient, accountId: string, month: string) {
  const plan = await loadPlan(db, accountId)
  if (await countMonth(db, accountId, month) >= plan.quota) {
    throw sayError(429, 'That month already has all {quota} articles your plan includes. Delete an article that is not written yet, or pick a day in another month.', { quota: plan.quota })
  }
}

/** A plan article that is not written yet: it holds a place on its month's calendar (see countMonth). */
const waitsForPlan = (row: Pick<ArticleRow, 'paid_with' | 'write_period'>) => row.paid_with === 'plan' && !row.write_period

export async function createArticle(event: H3Event, ws: Workspace, input: { domain: string; topic: string; plannedFor: string; language: string; tone: string; writeNow: boolean; keyword?: string; keywords?: string[]; reason?: string }): Promise<Article> {
  const site = await siteByDomain(event, ws.accountId, input.domain)
  const db = useAdminSupabase(event)
  const plan = await requireWriter(db, ws.accountId, { event, siteId: site.id })
  const trial = !plan.paid
  // Not on a day that has passed: a past month's empty calendar is not an allowance to fill today.
  // A day of slack, because the person's "today" may be behind UTC (the same rule as moving an article).
  if (input.plannedFor < ymd(new Date(Date.now() - 86400_000))) throw createError({ statusCode: 409, message: 'Pick today or a day after it.' })
  const month = input.plannedFor.slice(0, 7)
  // When the plan's articles for that month are used up, an extra article credit can pay for this one instead.
  // A free trial has no monthly allowance: it has its own few articles, and one of them is taken below.
  let useCredit = false
  if (!trial && await countMonth(db, ws.accountId, month) >= plan.quota) {
    useCredit = plan.canSpendCredits && (await creditBalances(db, ws.accountId)).article > 0
    if (!useCredit) {
      const full = { name: PLANS[plan.plan].name, quota: plan.quota }
      if (plan.moveUp) {
        throw createError({ statusCode: 429, message: `${st(event, 'Your {name} plan includes {quota} articles a month, and that month is full. Delete an article that is not written yet, or pick a date in another month.', full)} ${st(event, MOVE_UP_ARTICLES)}` })
      }
      throw plan.canBuyCredits
        ? sayError(429, 'Your {name} plan includes {quota} articles a month, and that month is full. Delete an article that is not written yet, or pick a date in another month. Or buy an extra article credit to add this one.', full)
        : sayError(429, 'Your {name} plan includes {quota} articles a month, and that month is full. Delete an article that is not written yet, or pick a date in another month.', full)
    }
  }
  // "Write it now" is counted in this month, whatever the date on the calendar. Checked before the article is added,
  // so a month that is written out does not leave a topic behind that could not be written. (startWriting is the
  // real, atomic check; this one only gives the answer early.)
  if (input.writeNow && !trial && !useCredit && await actionUsed(ws.accountId, 'article_write', thisMonth()) >= plan.quota) {
    useCredit = plan.canSpendCredits && (await creditBalances(db, ws.accountId)).article > 0
    if (!useCredit) {
      // Three sentences, each in the language of the person who pressed the button.
      const words = actionWords(event)
      const usedUp = actionUsedUpMessage('article_write', plan.quota, thisMonth(), plan.plan, words.say, words.dateTag)
      const topUp = plan.canBuyCredits ? ` ${st(event, 'Or buy an extra article credit to write it now.')}` : plan.moveUp ? ` ${st(event, MOVE_UP_ARTICLES)}` : ''
      throw createError({ statusCode: 429, message: `${usedUp} ${st(event, '"Add to calendar" keeps this topic for a later month.')}${topUp}` })
    }
  }
  await requireRoomOnDay(db, site.id, input.plannedFor)
  const keywords = [...new Set([...(input.keywords ?? []), ...(input.keyword ? [input.keyword] : [])])].slice(0, 8)
  if (input.writeNow && !(await hasAnalysis(db, ws.accountId, input.domain, site.id))) {
    throw await noAnalysis(db, ws.accountId, site.id)
  }
  // The credit (or one of the trial's articles) is taken last, once nothing else can refuse the article, and atomically
  // (see spend_credit and use_trial_article).
  const articleId = randomUUID()
  if (useCredit && !await spendCredit(ws.accountId, 'article', articleId)) {
    throw createError({ statusCode: 429, message: 'You have no extra article credits left. Buy more to add another article this month.' })
  }
  if (trial) {
    const { data: claimed, error: claimError } = await db.rpc('use_trial_article', { p_user: ws.accountId, p_max: TRIAL_ARTICLES })
    if (claimError) dbError(claimError, 'claim trial article')
    if (claimed !== true) throw createError({ statusCode: 429, message: TRIAL_USED })
  }
  const { data, error } = await db.from('articles').insert({
    id: articleId, user_id: ws.accountId, site_id: site.id, planned_for: input.plannedFor, topic: input.topic, language: articleLanguageName(input.language), tone: input.tone, source: 'manual',
    keyword: keywords[0] || null, keywords, reason: input.reason || null, paid_with: trial ? 'trial' : useCredit ? 'credit' : 'plan'
  }).select(COLUMNS).single()
  if (error) {
    if (useCredit) await refundCredit(ws.accountId, 'article', articleId)
    if (trial) await db.rpc('release_trial_article', { p_user: ws.accountId })
    dbError(error, 'create article')
  }
  if (input.writeNow) await startWriting(event, ws.accountId, data.id)
  return getArticle(event, ws, data.id)
}

/** The article's SEO score as stored, so the calendar can show it without opening the article. */
function scoreRow(r: ArticleRow & { domain: string }, patch: { title?: string; meta?: string; slug?: string; html?: string; alt?: string; keywords?: string[]; imagePath?: string | null }, db: SupabaseClient): number | null {
  const html = patch.html ?? r.html
  if (!html) return null
  const path = patch.imagePath === undefined ? r.image_path : patch.imagePath
  const keywords = patch.keywords ?? (r.keywords?.length ? r.keywords : r.keyword ? [r.keyword] : [])
  return scoreArticle({
    title: patch.title ?? r.title ?? r.topic, metaDescription: patch.meta ?? r.meta_description ?? '', slug: patch.slug ?? r.slug ?? '', html,
    keywords, imageUrl: path ? db.storage.from(ARTICLE_BUCKET).getPublicUrl(path).data.publicUrl : null, imageAlt: patch.alt ?? r.image_alt ?? '', host: r.domain
  }).score
}

export async function updateArticle(event: H3Event, ws: Workspace, id: string, input: { title: string; metaDescription: string; html: string; plannedFor: string; slug?: string; imageAlt?: string; keywords?: string[] }): Promise<Article> {
  const db = useAdminSupabase(event)
  const row = await loadOwned(db, ws.accountId, id, true)
  await requireArticleChange(event, ws.accountId, row.site_id)
  if (row.status === 'writing' || row.status === 'publishing') throw createError({ statusCode: 409, message: 'Wait until we finish with this article, then save again.' })
  if (input.plannedFor !== row.planned_for) {
    await requireRoomOnDay(db, row.site_id, input.plannedFor, id)
    // Only a plan article that still waits to be written takes a place on a month's calendar (see countMonth). One
    // that is written is counted where it was written, and one paid for with a credit in no month: both can sit anywhere.
    if (waitsForPlan(row) && input.plannedFor.slice(0, 7) !== row.planned_for.slice(0, 7)) await requireRoomInMonth(db, ws.accountId, input.plannedFor.slice(0, 7))
  }
  const html = sanitizeArticleHtml(input.html)
  const slug = input.slug === undefined ? undefined : slugify(input.slug, 80) || null
  const keywords = input.keywords === undefined ? undefined : [...new Set(input.keywords)]
  const patch = {
    title: input.title, meta_description: input.metaDescription, html, planned_for: input.plannedFor,
    ...(slug !== undefined ? { slug } : {}),
    ...(input.imageAlt !== undefined ? { image_alt: input.imageAlt || null } : {}),
    ...(keywords ? { keywords, keyword: keywords[0] ?? null } : {}),
    seo_score: scoreRow(row, { title: input.title, meta: input.metaDescription, html, slug: slug === undefined ? undefined : slug ?? '', alt: input.imageAlt, keywords }, db),
    updated_at: new Date().toISOString()
  }
  const { error } = await db.from('articles').update(patch).eq('id', id).eq('user_id', ws.accountId)
  if (error) dbError(error, 'save article')
  return getArticle(event, ws, id)
}

/** Changes what a planned (not yet written) article is about. */
export async function updateTopic(event: H3Event, ws: Workspace, id: string, input: { topic: string; keyword: string; plannedFor?: string }): Promise<Article> {
  const db = useAdminSupabase(event)
  const row = await loadOwned(db, ws.accountId, id)
  await requireArticleChange(event, ws.accountId, row.site_id)
  if (row.status !== 'planned' && row.status !== 'failed') throw createError({ statusCode: 409, message: 'The topic can only change before the article is written.' })
  if (input.plannedFor && input.plannedFor !== row.planned_for) {
    await requireRoomOnDay(db, row.site_id, input.plannedFor, id)
    if (waitsForPlan(row) && input.plannedFor.slice(0, 7) !== row.planned_for.slice(0, 7)) await requireRoomInMonth(db, ws.accountId, input.plannedFor.slice(0, 7))
  }
  const keywords = input.keyword ? [input.keyword, ...(row.keywords ?? []).filter(k => k !== input.keyword && k !== row.keyword)] : (row.keywords ?? []).filter(k => k !== row.keyword)
  const { error } = await db.from('articles').update({
    topic: input.topic, keyword: input.keyword || null, keywords, ...(input.plannedFor ? { planned_for: input.plannedFor } : {}), updated_at: new Date().toISOString()
  }).eq('id', id).eq('user_id', ws.accountId).in('status', ['planned', 'failed'])
  if (error) dbError(error, 'change topic')
  return getArticle(event, ws, id)
}

/** Articles that can still change date: not yet live and not being worked on right now. */
export const MOVABLE: ArticleStatus[] = ['planned', 'draft', 'failed']

/** Moves an article to another day, in this month or another. The day must have room on this website's calendar, and not be in the past. */
export async function moveArticle(event: H3Event, ws: Workspace, id: string, plannedFor: string): Promise<Article> {
  const db = useAdminSupabase(event)
  const row = await loadOwned(db, ws.accountId, id)
  await requireArticleChange(event, ws.accountId, row.site_id)
  if (!MOVABLE.includes(row.status)) {
    throw createError({ statusCode: 409, message: row.status === 'published' ? 'This article is already on your blog, so its date can\'t change.' : 'Wait until we finish with this article, then move it.' })
  }
  if (plannedFor === row.planned_for) return getArticle(event, ws, id)
  // A day of slack, because the person's "today" may be behind UTC.
  if (plannedFor < ymd(new Date(Date.now() - 86400_000))) throw createError({ statusCode: 409, message: 'Pick today or a day after it.' })
  await requireRoomOnDay(db, row.site_id, plannedFor, id)
  if (waitsForPlan(row) && plannedFor.slice(0, 7) !== row.planned_for.slice(0, 7)) await requireRoomInMonth(db, ws.accountId, plannedFor.slice(0, 7))
  const { error } = await db.from('articles').update({ planned_for: plannedFor, updated_at: new Date().toISOString() })
    .eq('id', id).eq('user_id', ws.accountId).in('status', MOVABLE)
  if (error) dbError(error, 'move article')
  return getArticle(event, ws, id)
}

/** Every article of a website, from the first one to the ones still to come, for the article index. */
export async function listAllArticles(event: H3Event, ws: Workspace, domain: string): Promise<Article[]> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  const { data, error } = await db.from('articles').select(COLUMNS).eq('site_id', site.id).order('planned_for').order('created_at').limit(1000)
  if (error) dbError(error, 'list all articles')
  return (data as ArticleRow[]).map(r => toArticle(r, domain, db))
}

/**
 * For blogs we can't connect to: the owner pastes the article in by hand, then switches it to Published so they remember.
 * It is the same "published" status, just without a web address. Only a hand-marked article can be switched back.
 */
export async function setPostedByHand(event: H3Event, ws: Workspace, id: string, posted: boolean): Promise<Article> {
  const db = useAdminSupabase(event)
  const row = await loadOwned(db, ws.accountId, id)
  // Unmarking takes something away, which is never refused (see requireArticleChange).
  if (posted) await requireArticleChange(event, ws.accountId, row.site_id)
  if (row.status === 'writing' || row.status === 'publishing') throw createError({ statusCode: 409, message: 'Wait until we finish with this article, then try again.' })
  if (posted) {
    if (row.status === 'published') return getArticle(event, ws, id)
    if (row.status !== 'draft') throw createError({ statusCode: 409, message: 'Write the article first, then mark it as published once you have pasted it on your website.' })
    const now = new Date().toISOString()
    // Only from "ready", so it can't race with Autopilot sending the same article to a connected blog.
    const { error } = await db.from('articles').update({ status: 'published', published_at: now, error: null, updated_at: now }).eq('id', id).eq('user_id', ws.accountId).eq('status', 'draft')
    if (error) dbError(error, 'mark published')
  } else {
    if (row.status !== 'published') return getArticle(event, ws, id)
    if (row.published_url) throw createError({ statusCode: 409, message: 'This article was published to your blog by us, so it stays published.' })
    const { error } = await db.from('articles').update({ status: 'draft', published_at: null, updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', ws.accountId).eq('status', 'published').is('published_url', null)
    if (error) dbError(error, 'mark scheduled')
  }
  return getArticle(event, ws, id)
}

export async function deleteArticle(event: H3Event, ws: Workspace, id: string): Promise<void> {
  const db = useAdminSupabase(event)
  const row = await loadOwned(db, ws.accountId, id)
  if (row.status === 'writing' || row.status === 'publishing') throw createError({ statusCode: 409, message: 'Wait until we finish with this article, then try again.' })
  const { error } = await db.from('articles').delete().eq('id', id).eq('user_id', ws.accountId)
  if (error) dbError(error, 'delete article')
  // Deleting an article that was never written gives its extra credit back. A written one keeps it spent.
  if (row.paid_with === 'credit' && (row.status === 'planned' || row.status === 'failed')) {
    await refundCredit(ws.accountId, 'article', id).catch(err => console.error('[credits] refund', (err as Error).message))
  }
  const files = [...new Set([...(row.image_options ?? []), ...(row.image_path ? [row.image_path] : [])])]
  if (files.length) await db.storage.from(ARTICLE_BUCKET).remove(files)
}

/** Marks a picture place that is being made right now. A crash can leave one behind, so it expires. */
const PENDING = 'pending:'
const isPending = (p: string) => p.startsWith(PENDING)
const isStalePending = (p: string) => Date.now() - Number(p.slice(PENDING.length)) > 5 * 60_000

/**
 * One look per picture, so a blog does not fill with the same warm shop photo. The look follows the article and the
 * picture number: neighbouring articles start on different looks, and each new picture of one article takes the next.
 */
const COVER_LOOKS = [
  'Cool overcast daylight, muted blue-grey palette, wide-angle lens, deep focus.',
  'Bright airy morning, pale colours, soft window light, eye-level camera.',
  'Hard midday sunlight, strong shadows, warm sand and white palette, slight low angle.',
  'Blue evening light just after sunset, cool shadows, a few warm lamps, medium shot.',
  'Close-up with shallow depth of field, soft side light, rich but quiet colours.',
  'Documentary handheld shot, available light, natural uneven colour, slightly off-centre.',
  'Flat overhead shot, even daylight, clean pale background, short shadows.',
  'Rainy street light, reflections, cool green and grey palette, camera at standing height.',
  'Late afternoon sun from the side, golden but not orange, long shadows, wide view.',
  'Night interior lit by one practical lamp, deep shadows, restrained colour, close camera.'
]

/** The same idea for a cover that is a computer graphic (a topic with nothing to photograph, see shared/utils/coverPrompt.ts). */
const GRAPHIC_LOOKS = [
  'Dark background, glowing cyan and violet light, glossy surfaces, wide view.',
  'Clean pale background, soft pastel shapes, gentle studio light, eye-level view.',
  'Isometric view from above, bright clear colours, crisp small details.',
  'Deep blue space with warm orange accents, strong depth, low viewpoint.',
  'White studio backdrop, one bold accent colour, close view of the main object.',
  'Teal and magenta dusk gradient, light haze, objects receding into the distance.'
]

/**
 * Said before the look. A cover description no longer names its own light or camera, so the look is the only word on
 * them: what the description shows comes first (a shop owner at her computer is not shot from overhead, or at
 * night, because the look of the day says so).
 */
const LOOK_LEAD = 'Light and camera, as far as they suit this scene:'

function coverLook(description: string, articleId: string, n: number) {
  const looks = coverMedium(description) === 'graphic' ? GRAPHIC_LOOKS : COVER_LOOKS
  let hash = 0
  for (const ch of articleId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return `${LOOK_LEAD} ${looks[(hash + Math.max(0, n - 1)) % looks.length]!}`
}

const coverPrompt = (a: CoverOwner, description: string, n: number) =>
  coverRequest(a.title ?? a.keyword, description, coverLook(description, a.id, n))

type CoverOwner = Pick<ArticleRow, 'id' | 'user_id' | 'slug' | 'keyword' | 'title'>

/** Stores a picture under a readable name for search engines: `{user}/{article}/{slug}-{n}.png`. */
async function storePicture(db: SupabaseClient, a: CoverOwner, n: number, data: Buffer, contentType: string) {
  const path = `${a.user_id}/${a.id}/${imageFileBase(a, n)}.${imageExtension(contentType)}`
  const up = await db.storage.from(ARTICLE_BUCKET).upload(path, data, { contentType, upsert: true })
  if (up.error) throw new Error(up.error.message)
  return path
}

async function makeCover(db: SupabaseClient, a: CoverOwner, description: string, n: number) {
  const img = await generateImage(coverPrompt(a, description, n))
  return { path: await storePicture(db, a, n, img.data, img.contentType), cost: img.cost }
}

/** The next free number for a picture's file name, so a new picture never overwrites an old one. */
/**
 * Where the website's customers live ("HK"), as the article's writer is told it, so the people in a re-generated
 * picture look local. Empty when it is not known or cannot be read: the picture is made all the same.
 */
async function readerCountry(db: SupabaseClient, accountId: string, siteId: string): Promise<string> {
  try {
    const [setup, settings] = await Promise.all([
      loadSetup(db, siteId),
      db.from('account_settings').select('country').eq('account_id', accountId).maybeSingle()
    ])
    return setup.business?.country || (settings.data as { country: string | null } | null)?.country || ''
  } catch (err) {
    console.warn('[articles] reader country', (err as Error).message)
    return ''
  }
}

const nextPictureNumber = (options: string[]) => {
  const used = options.map(p => Number(/-(\d+)\.[a-z]+$/i.exec(p)?.[1])).filter(Number.isFinite)
  return Math.max(0, ...used) + 1
}

/** Lets the person upload their own picture. It counts as one of the article's pictures. */
export async function uploadCover(event: H3Event, ws: Workspace, id: string, file: { data: Buffer; type: string }): Promise<Article> {
  const db = useAdminSupabase(event)
  const plan = await requireWriter(db, ws.accountId, { event })
  const row = await loadOwned(db, ws.accountId, id, true)
  await requireCover(plan, ws.accountId, { event, siteId: row.site_id })
  if (row.status === 'published') throw createError({ statusCode: 409, message: 'This article is already on your blog, so its cover can no longer change.' })
  if (row.status === 'writing' || row.status === 'publishing') throw createError({ statusCode: 409, message: 'Wait until we finish with this article, then try again.' })
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw createError({ statusCode: 400, message: 'Please upload a PNG, JPG or WebP picture.' })
  if (file.data.length > 4 * 1024 * 1024) throw createError({ statusCode: 400, message: 'That picture is larger than 4 MB. Please choose a smaller one.' })
  const before = (row.image_options ?? []).filter(p => !isPending(p))
  if (before.length >= ARTICLE_IMAGE_LIMIT) throw sayError(409, 'You already have {limit} pictures for this article. Pick one of them.', { limit: ARTICLE_IMAGE_LIMIT })
  const path = await storePicture(db, row, nextPictureNumber(before), file.data, file.type)
  const { error } = await db.from('articles').update({
    image_options: [...before, path], image_path: path, image_alt: row.image_alt || row.title || row.topic,
    image_uploads: [...new Set([...(row.image_uploads ?? []), path])],
    seo_score: scoreRow(row, { imagePath: path, alt: row.image_alt || row.title || row.topic }, db), updated_at: new Date().toISOString()
  }).eq('id', id).eq('user_id', ws.accountId)
  if (error) dbError(error, 'save picture')
  return getArticle(event, ws, id)
}

/**
 * Makes another cover picture and uses it, up to ARTICLE_IMAGE_LIMIT pictures per article.
 * The earlier ones are kept, so the person can switch back with `chooseCover`.
 */
export async function regenerateCover(event: H3Event, ws: Workspace, id: string): Promise<Article> {
  const db = useAdminSupabase(event)
  const plan = await requireWriter(db, ws.accountId, { event })
  // The free trial makes the article's one AI picture; paying lifts it to ARTICLE_IMAGE_LIMIT.
  const imageLimit = plan.paid ? ARTICLE_IMAGE_LIMIT : TRIAL_IMAGE_LIMIT
  const row = await loadOwned(db, ws.accountId, id, true)
  await requireCover(plan, ws.accountId, { event, siteId: row.site_id })
  if (row.status === 'published') throw createError({ statusCode: 409, message: 'This article is already on your blog, so its cover can no longer change.' })
  if (row.status !== 'draft' && row.status !== 'failed') throw createError({ statusCode: 409, message: 'The cover is made when the article is written.' })
  if (!row.html) throw createError({ statusCode: 409, message: 'Write the article first. Its cover is made with it.' })
  const current = row.image_options ?? []
  if (current.some(p => isPending(p) && !isStalePending(p))) throw createError({ statusCode: 409, message: 'A new picture is already being made. Wait a moment, then look again.' })
  const before = current.filter(p => !isPending(p))
  if (before.length >= imageLimit) {
    throw plan.paid
      ? sayError(409, 'You have made all {limit} pictures for this article. Pick the one you like best.', { limit: ARTICLE_IMAGE_LIMIT })
      : sayError(409, 'Your free trial includes {included} AI picture. Subscribe to make {more} more for this article.', { included: TRIAL_IMAGE_LIMIT, more: ARTICLE_IMAGE_LIMIT - TRIAL_IMAGE_LIMIT })
  }

  // Hold the next place first, so two quick presses cannot make more than the limit.
  const { data: held, error: holdError } = await db.from('articles').update({ image_options: [...before, `${PENDING}${Date.now()}`] })
    .eq('id', id).eq('user_id', ws.accountId).eq('image_options', `{${current.join(',')}}`).in('status', ['draft', 'failed']).select('id')
  if (holdError) dbError(holdError, 'hold picture')
  if (!held.length) throw createError({ statusCode: 409, message: 'A new picture is already being made. Wait a moment, then look again.' })

  const first = row.image_prompt?.trim() ?? ''
  const ideas = row.image_ideas ?? []
  // What this try cost, kept on the article whether or not a picture came back.
  let spent = 0
  // The description this picture was drawn from, when it got one of its own.
  let idea = ''
  try {
    const made = await withUsage(
      { accountId: ws.accountId, siteId: row.site_id, feature: 'picture', refKind: 'article', refId: id, paidWith: row.paid_with },
      async (usage) => {
        try {
          // An article with no picture yet gets the one its writer described. Every picture after that is drawn from
          // a new description, which shows something else than the earlier ones (shared/utils/coverPrompt.ts):
          // the writer's description drawn again gives the same objects again. Without a new description, the
          // picture is drawn from the title alone, never from the first description a second time.
          // A description from the days of 3D concept scenes is not drawn any more either: it gets a new one too.
          let description = first || `A picture for an article titled "${row.title ?? row.topic}"`
          if (before.length || coverMedium(first) === 'graphic') {
            const country = await readerCountry(db, ws.accountId, row.site_id)
            idea = await newCoverIdea({ title: row.title ?? row.topic, keyword: row.keywords?.[0] ?? row.keyword, language: row.language, country }, first, ideas)
            description = idea || COVER_FALLBACK
          }
          return await makeCover(db, row, description, nextPictureNumber(before))
        } finally { spent = usage.spent }
      }
    )
    const alt = row.image_alt || row.title || row.topic
    const { error } = await db.from('articles').update({
      image_options: [...before, made.path], image_path: made.path, ...(idea ? { image_ideas: [...ideas, idea] } : {}),
      image_alt: alt, seo_score: scoreRow(row, { imagePath: made.path, alt }, db), cost_usd: Number(row.cost_usd) + spent, updated_at: new Date().toISOString()
    }).eq('id', id)
    if (error) dbError(error, 'save picture')
  } catch (err) {
    await db.from('articles').update({ image_options: before, ...(spent ? { cost_usd: Number(row.cost_usd) + spent } : {}) }).eq('id', id)
    if ((err as { statusCode?: number }).statusCode) throw err
    console.warn('[articles] cover', (err as Error).message)
    if (err instanceof AiUnavailableError) throw createError({ statusCode: 503, message: AI_OFF_MESSAGE })
    throw createError({ statusCode: 502, message: 'We could not make a new picture just now. This try was not counted. Please try again.' })
  }
  return getArticle(event, ws, id)
}

/** Uses one of the pictures already made for the article as its cover. */
export async function chooseCover(event: H3Event, ws: Workspace, id: string, index: number): Promise<Article> {
  const db = useAdminSupabase(event)
  const row = await loadOwned(db, ws.accountId, id, true)
  await requireArticleChange(event, ws.accountId, row.site_id)
  if (row.status === 'published') throw createError({ statusCode: 409, message: 'This article is already on your blog, so its cover can no longer change.' })
  if (row.status === 'writing' || row.status === 'publishing') throw createError({ statusCode: 409, message: 'Wait until we finish with this article, then try again.' })
  const path = (row.image_options ?? [])[index]
  if (!path || isPending(path)) throw createError({ statusCode: 404, message: 'That picture is not there any more.' })
  const { error } = await db.from('articles').update({ image_path: path, seo_score: scoreRow(row, { imagePath: path }, db), updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', ws.accountId)
  if (error) dbError(error, 'choose picture')
  return getArticle(event, ws, id)
}

const WRITES_USED = phrase('This article is already written, and an article is written once. You can change the text yourself in the editor.')

/**
 * Marks the article as being written, then writes it in the background.
 *
 * An article is written once (see ARTICLE_WRITE_LIMIT). A plan article takes one of the month's `article_write`
 * uses, in the month it is written and whatever its date on the calendar; the use comes back if the writing fails
 * (see writeArticleJob). When the month is written out, an extra article credit pays for this one instead.
 * `staff`: a staff member retrying a failed article from the admin area. Their retry is not held to the customer's limits.
 */
export async function startWriting(event: H3Event, accountId: string, id: string, staff = false): Promise<void> {
  const db = useAdminSupabase(event)
  // A staff member's retry is not held to the customer's choice of websites and people either.
  const plan = await requireWriter(db, accountId, staff ? null : { event })
  // A writing that was cut off is let go first, or the claim below would refuse it as "already being written".
  await releaseStuckWriting(db, id)
  const { data, error } = await db.from('articles').select('site_id, status, writes, paid_with, write_period').eq('id', id).eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load article')
  if (!data) throw createError({ statusCode: 404, message: 'Article not found.' })
  const row = data as Pick<ArticleRow, 'site_id' | 'status' | 'writes' | 'paid_with' | 'write_period'>
  // AI Content has to work on the article's website, before anything is counted.
  if (!staff) await requireCover(plan, accountId, { event, siteId: row.site_id })
  // The month this press takes one article from, so it can be given back if the article turns out to be busy.
  let period: string | null = null
  // The month is written out and an extra article credit pays instead.
  let withCredit = false
  if (!staff) {
    // Every writing costs as much as a new article, so an article is written once...
    if (Number(row.writes ?? 0) >= ARTICLE_WRITE_LIMIT) throw createError({ statusCode: 409, message: WRITES_USED })
    // ...and an account can only start so many in an hour, which also bounds tries that fail and are given back.
    await accountLimit(accountId, 'article-write', 20)
    // An article that already holds a month (its writing was cut off and is being tried again) is not counted twice.
    if (waitsForPlan(row)) {
      const take = await tryTakeAction(accountId, 'article_write', { event })
      if (take.ok) period = take.period
      else {
        const usedUp = take.reason === 'used-up'
        withCredit = usedUp && plan.canSpendCredits && (await creditBalances(db, accountId)).article > 0
        if (!withCredit) {
          const topUp = !usedUp ? '' : plan.canBuyCredits ? ` ${st(event, 'Or buy an extra article credit to write it now.')}` : plan.moveUp ? ` ${st(event, MOVE_UP_ARTICLES)}` : ''
          throw createError({ statusCode: take.statusCode, message: `${take.message}${topUp}` })
        }
      }
    }
  }
  let claimed = false
  try {
    claimed = await claimForWriting(db, id, accountId, staff ? undefined : ARTICLE_WRITE_LIMIT, withCredit ? { paid_with: 'credit' } : period ? { write_period: period } : {})
  } finally {
    if (!claimed) await giveBackAction(accountId, 'article_write', period)
  }
  if (!claimed) throw createError({ statusCode: 409, message: 'This article is already being written or published.' })
  // The credit is taken only by the press that won the article, so one article can never spend two (see spend_credit).
  if (withCredit) {
    const spent = await spendCredit(accountId, 'article', id).catch((err) => { console.error('[credits] spend', (err as Error).message); return false })
    if (!spent) {
      await db.from('articles').update({ status: row.status, paid_with: 'plan', updated_at: new Date().toISOString() }).eq('id', id).eq('status', 'writing')
      throw createError({ statusCode: 429, message: 'You have no extra article credits left. Buy more to write this article this month.' })
    }
  }
  const job = generateArticle(id, staff ? 'staff' : 'customer').catch(err => console.error('[articles] write', err))
  event.waitUntil?.(job)
}

export async function publishNow(event: H3Event, ws: Workspace, id: string): Promise<Article> {
  const db = useAdminSupabase(event)
  const plan = await requireWriter(db, ws.accountId, { event })
  // Publishing is AI Content's work: the plan has to work on the article's website. (An article that is not the
  // account's is refused below, as before.)
  if (plan.modules) {
    const { data: owned, error } = await db.from('articles').select('site_id').eq('id', id).eq('user_id', ws.accountId).maybeSingle()
    if (error) dbError(error, 'load article')
    if (owned) await requireCover(plan, ws.accountId, { event, siteId: owned.site_id as string })
  }
  try {
    await publishArticle(id, ws.accountId)
  } catch (err) {
    if (err instanceof Refusal) throw createError({ statusCode: 409, message: err.message })
    throw createError({ statusCode: 502, message: (err as Error).message })
  }
  return getArticle(event, ws, id)
}

/**
 * "Plan my month" for one website: adds topics up to the website's own number of articles (see articleShares), on
 * the days of its schedule.
 * `from`: today in the person's own time zone. It is the first day a schedule may use and names the month being
 * planned, so the topics land on the month the person is looking at. A day that is not within a day of the server's
 * today is not believed.
 */
export async function planNow(event: H3Event, ws: Workspace, domain: string, keywords: string[] = [], from?: string): Promise<number> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  await requirePaid(db, ws.accountId, { event, siteId: site.id })
  if (!(await hasAnalysis(db, ws.accountId, domain, site.id))) throw await noAnalysis(db, ws.accountId, site.id)
  if (!(await loadSetup(db, site.id)).brief) throw createError({ statusCode: 409, message: 'Fill in your goals in the AI writer first, so the topics fit your goals.' })
  // One of the month's "Plan my month". Given back when the AI was not asked (the website already has its articles, or no day of its schedule is left) or could not answer.
  const taken = await takeAction(ws.accountId, 'plan_month', event)
  try {
    const { added, asked } = await planMonth(ws.accountId, site.id, keywords, 'customer', personDay(from))
    if (!asked) await giveBackAction(ws.accountId, 'plan_month', taken.period)
    return added
  } catch (err) {
    await giveBackAction(ws.accountId, 'plan_month', taken.period)
    console.error('[articles] plan', err)
    if (err instanceof AiUnavailableError) throw createError({ statusCode: 503, message: AI_OFF_MESSAGE })
    throw createError({ statusCode: 502, message: 'We could not plan your topics just now. Please try again in a minute.' })
  }
}

/**
 * "Add to calendar" in the keyword picker: the AI turns each picked keyword into a topic that fits the business, and
 * the topics go on the days of the schedule chosen in its step, starting on the person's today (`from`).
 *
 * The topics count towards the website's own number of articles, like the ones "Plan my month" and Autopilot plan:
 * a month takes no more than the website has left there, and no more than the plan has free. When this month is
 * full or over, the schedule carries on in the next months (see keywordDates). Keywords that fit nowhere in the
 * days ahead are left out, the first ones are kept.
 * `remember`: the schedule is also kept as the website's own. Its number of articles a month is not touched.
 * `remembered` in the answer says whether that was saved.
 */
export async function addFromKeywords(
  event: H3Event, ws: Workspace, domain: string, keywords: string[],
  { schedule, from, remember = false }: { schedule: ArticleSchedule; from?: string; remember?: boolean }
): Promise<{ articles: Article[]; remembered: boolean }> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  const plan = await requirePaid(db, ws.accountId, { event, siteId: site.id })
  const owner: UsageOwner = { accountId: ws.accountId, siteId: site.id, feature: 'topics' }
  const noScan = () => noAnalysis(db, ws.accountId, site.id)
  if (!(await hasAnalysis(db, ws.accountId, domain, site.id))) throw await noScan()

  // A day for each keyword. What the plan itself includes, also on a testing account with no limits, as planning does.
  const quota = autopilotArticles(plan.plan, plan.quota)
  const room = await loadRoom(db, ws.accountId, site.id, personDay(from), quota)
  const days = keywordDates(schedule, room, keywords.length)
  if (!days.length) {
    const name = PLANS[plan.plan].name
    const number = room.months[0]?.number ?? 0
    throw !number
      ? sayError(429, 'No articles are set aside for {domain} yet. Choose how many of your {name} plan\'s {quota} articles a month it gets, under "Assigned to this website" on the article calendar.', { domain, name, quota })
      : room.months.every(m => !m.room)
        ? sayError(429, '{domain} has no room for another article in the coming months: it gets {number} of your {name} plan\'s {quota} articles a month. Delete a planned article first, or give this website a higher number.', { domain, number, name, quota })
        // The schedule in words ("every Monday") is put in the reader's language before it goes into the sentence.
        : sayError(429, 'No free day is left for {schedule} in the coming months. Choose another schedule.', { schedule: scheduleText(schedule, sayFor(event)) })
  }
  const picked = keywords.slice(0, days.length)

  const { data: before } = await db.from('articles').select('topic').eq('site_id', site.id).order('created_at', { ascending: false }).limit(100)
  // One of the month's "Add to calendar", however many keywords are ticked: it is one question to the AI. Taken once
  // nothing else can refuse and before anything is asked of the AI, and given back if the AI could not answer.
  const taken = await takeAction(ws.accountId, 'keyword_topics', event)
  let ctx: WritingContext
  let topics: Awaited<ReturnType<typeof planTopics>>['topics']
  try {
    const loaded = await withUsage(owner, () => loadContext(db, ws.accountId, site.id, domain))
    if (!loaded) throw await noScan()
    ctx = loaded
    topics = (await withUsage(owner, () => planTopics(loaded, picked.length, (before ?? []).map(b => b.topic as string), undefined, picked))).topics
  } catch (err) {
    await giveBackAction(ws.accountId, 'keyword_topics', taken.period)
    if ((err as { statusCode?: number }).statusCode) throw err
    console.error('[articles] from keywords', err)
    if (err instanceof AiUnavailableError) throw createError({ statusCode: 503, message: AI_OFF_MESSAGE })
    throw createError({ statusCode: 502, message: 'We could not turn those keywords into topics just now. Please try again in a minute.' })
  }
  const rows = picked.map((kw, i) => {
    // The planner is asked to keep one topic per keyword, in order; fall back to the keyword itself if it didn't.
    const t = topics.find(x => x.keyword.trim().toLowerCase() === kw.trim().toLowerCase()) ?? topics[i]
    return {
      user_id: ws.accountId, site_id: site.id, planned_for: days[i], topic: (t?.topic || kw).slice(0, 300), keyword: kw, keywords: [kw],
      language: t?.language || writingLanguage(ctx), tone: 'Friendly', source: 'manual', reason: t?.reason?.slice(0, 500) || null
    }
  })
  const { data, error: insertError } = await db.from('articles').insert(rows).select('id')
  if (insertError) dbError(insertError, 'add articles')
  // Kept only once the topics are on the calendar. If it cannot be saved the topics still stand: the answer says so.
  let remembered = false
  if (remember) {
    const { error: saveError } = await db.from('sites').update({ article_schedule: schedule }).eq('id', site.id).eq('user_id', ws.accountId)
    if (saveError) console.error('[articles] keep keyword schedule', saveError.message)
    remembered = !saveError
  }
  return { articles: await Promise.all((data ?? []).map(r => getArticle(event, ws, r.id as string))), remembered }
}

/** Topic ideas from the brief and the website, without adding anything to the calendar. */
export async function suggestTopics(event: H3Event, ws: Workspace, domain: string, keywords: string[] = []): Promise<TopicIdea[]> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  const plan = await requireWriter(db, ws.accountId, { event, siteId: site.id })
  const trial = !plan.paid
  if (!(await loadSetup(db, site.id)).brief) throw createError({ statusCode: 409, message: 'Fill in your goals in the AI writer first.' })
  const owner: UsageOwner = { accountId: ws.accountId, siteId: site.id, feature: 'topics', paidWith: trial ? 'trial' : 'plan' }
  const noScan = () => noAnalysis(db, ws.accountId, site.id)
  if (!(await hasAnalysis(db, ws.accountId, domain, site.id))) throw await noScan()
  const { data: before } = await db.from('articles').select('topic').eq('site_id', site.id).order('created_at', { ascending: false }).limit(100)
  // One of the month's "Suggest topics" (a few for the whole trial, counted on the subscription as before). Counted
  // atomically, before anything is asked of the AI, and given back below if the AI could not answer.
  const taken = await takeAction(ws.accountId, 'topic_ideas', event)
  try {
    const ctx = await withUsage(owner, () => loadContext(db, ws.accountId, site.id, domain))
    if (!ctx) throw await noScan()
    const { topics } = await withUsage(owner, () => planTopics(ctx, keywords.length ? Math.min(6, Math.max(keywords.length, 3)) : 6, (before ?? []).map(b => b.topic as string), undefined, keywords))
    return topics.map(t => ({ ...t, topic: t.topic.slice(0, 300) }))
  } catch (err) {
    await giveBackAction(ws.accountId, 'topic_ideas', taken.period)
    if ((err as { statusCode?: number }).statusCode) throw err
    console.error('[articles] suggest', err)
    if (err instanceof AiUnavailableError) throw createError({ statusCode: 503, message: AI_OFF_MESSAGE })
    throw createError({ statusCode: 502, message: 'We could not come up with ideas just now. Please try again in a minute.' })
  }
}

// ---------- The work itself (also run by Autopilot, without a request) ----------

/**
 * `maxWrites`: only claim an article written fewer times than this, checked in the same step so two presses cannot both pass.
 * `paying`: what pays for this writing, saved in the same step: the month it is counted in, or an extra credit.
 */
async function claimForWriting(db: SupabaseClient, id: string, accountId?: string, maxWrites?: number, paying: { write_period?: string; paid_with?: 'credit' } = {}): Promise<boolean> {
  let q = db.from('articles').update({ status: 'writing', error: null, writing_started_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...paying })
    .eq('id', id).in('status', ['planned', 'failed', 'draft'])
  if (accountId) q = q.eq('user_id', accountId)
  if (maxWrites !== undefined) q = q.lt('writes', maxWrites)
  const { data, error } = await q.select('id')
  if (error) dbError(error, 'claim article')
  return data.length > 0
}

async function loadContext(db: SupabaseClient, accountId: string, siteId: string, domain: string): Promise<WritingContext | null> {
  const done = () => db.from('scans').select('id, created_at, report').eq('user_id', accountId).eq('domain', domain).eq('status', 'done')
  // The newest scan that has a written plan (keyword plan, writing guidelines). A quick scan (Autopilot's monthly
  // check-up, the "Quick refresh" button) writes none, so after one the writer still works from the last full scan.
  // `->>` (as text), not `->`: a scan without a plan stores `seo: null`, and the database only counts that as
  // missing in its text form.
  const planned = await done().not('report->analysis->>seo', 'is', null).order('created_at', { ascending: false }).limit(1)
  if (planned.error) dbError(planned.error, 'load analysis')
  let stored = planned.data[0] as { id: string; created_at: string; report: ScanReport } | undefined
  if (!stored) {
    // No scan of this website has a written plan: the newest scan, as before.
    const { data: scans, error } = await done().not('report->analysis->seo', 'is', null).order('created_at', { ascending: false }).limit(1)
    if (error) dbError(error, 'load analysis')
    stored = scans[0] as { id: string; created_at: string; report: ScanReport } | undefined
  }
  const [settings, sizes, reading] = await Promise.all([
    db.from('account_settings').select('business_name, brand_voice, industry, language, country').eq('account_id', accountId).maybeSingle(),
    accountSizes(db, accountId),
    siteReading(db, accountId, siteId)
  ])
  // Topics and articles are only written for the Target audience on a size of AI Content that includes it (see setupForPlan).
  const plan = contentSize(sizes)
  // A website AI Content works on without SEO & GEO Scan is written for from its content reading (see
  // content/reading.ts): the newer of the two is used. A website without a reading gets null here and works from
  // its scan, as before.
  const read = await readingToUse(db, reading, stored?.created_at, plan)
  if (!stored && !read) return null
  let rows: { url: string; title: string | null; description: string | null }[]
  let scan: { report: Pick<ScanReport, 'host' | 'brand'> & { facts: Pick<ScanReport['facts'], 'market'>; analysis: WritingAnalysis } }
  if (read) {
    rows = read.pages.map(p => ({ url: p.url, title: p.title, description: p.description }))
    scan = { report: { host: read.host, brand: read.brand, facts: { market: read.market }, analysis: read.analysis } }
  } else {
    const pages = await db.from('scan_pages').select('url, title:data->>title, description:data->>metaDescription').eq('scan_id', stored!.id).order('id').limit(40)
    // The writer works from the report as the account may read it (the size of SEO & GEO Scan), so its keyword plan is
    // that size too.
    scan = { report: reportForPlan(stored!.report, reportSize(sizes)) }
    rows = (pages.data ?? []) as { url: string; title: string | null; description: string | null }[]
  }
  const setup = setupForPlan(await loadSetup(db, siteId), plan)
  let profile = setup.profile
  if (!profile) {
    try {
      profile = setupForPlan({ ...setup, profile: await buildProfile(db, accountId, siteId, domain) }, plan).profile
    } catch (err) { console.warn('[articles] profile', (err as Error).message) }
  }
  return {
    profile, brief: setup.brief,
    host: scan.report.host, brand: scan.report.brand,
    market: { ...scan.report.facts.market, country: setup.business?.country || scan.report.facts.market.country || settings.data?.country || '' },
    industry: settings.data?.industry?.trim() ?? '', accountLanguage: settings.data?.language ?? '',
    businessName: settings.data?.business_name ?? '', brandVoice: settings.data?.brand_voice ?? '',
    homepageSummary: rows[0]?.description ?? null,
    pages: rows.map(p => ({ url: p.url, title: p.title })),
    analysis: { seo: scan.report.analysis.seo, geo: scan.report.analysis.geo }
  }
}

/**
 * Writes the article and its picture. Never throws: a problem is saved on the article for the person to see.
 * Every paid call is recorded against the article, and what it cost is kept on it whether the writing worked or not.
 */
export async function generateArticle(id: string, trigger: 'customer' | 'autopilot' | 'staff' = 'customer'): Promise<void> {
  const db = useAdminSupabase()
  const { data, error } = await db.from('articles').select(`${COLUMNS}, sites(domain)`).eq('id', id).single()
  if (error) { console.error('[articles] load', error.message); return }
  const a = data as unknown as ArticleRow & { sites: { domain: string } }
  await withUsage(
    { accountId: a.user_id, siteId: a.site_id, feature: 'article', refKind: 'article', refId: id, trigger, paidWith: a.paid_with },
    usage => writeArticleJob(db, a, usage, trigger)
  )
}

async function writeArticleJob(
  db: SupabaseClient, a: ArticleRow & { sites: { domain: string } }, usage: UsageScope,
  trigger: 'customer' | 'autopilot' | 'staff'
): Promise<void> {
  const id = a.id
  const costSoFar = () => Math.round((Number(a.cost_usd) + usage.spent) * 10000) / 10000
  try {
    const ctx = await loadContext(db, a.user_id, a.site_id, a.sites.domain)
    if (!ctx) throw new Refusal(await noAnalysisSentence(db, a.user_id, a.site_id))
    const keywords = a.keywords?.length ? a.keywords : a.keyword ? [a.keyword] : []
    const { data: earlier } = await db.from('articles').select('image_prompt').eq('site_id', a.site_id).neq('id', id).not('image_prompt', 'is', null).order('updated_at', { ascending: false }).limit(8)
    const earlierCovers = ((earlier ?? []) as { image_prompt: string | null }[]).map(r => r.image_prompt).filter((p): p is string => !!p?.trim())
    const written = await writeArticleContent(ctx, { ...a, keywords, earlierCovers })
    const slug = slugify(written.slug, 80) || slugify(keywords[0] ?? '', 80) || slugify(written.title, 80) || null
    // A cover that is already there is kept (a staff member writing a failed article again); the person changes it
    // with "Re-generate". Only a missing cover is made here.
    const options = (a.image_options ?? []).filter(p => !isPending(p))
    let imagePath = a.image_path
    let imageAlt = a.image_alt
    let note: string | null = null
    if (!imagePath && options.length < ARTICLE_IMAGE_LIMIT && ctx.brief?.createImages !== false) {
      try {
        const made = await makeCover(db, { ...a, slug, title: written.title }, written.imagePrompt, nextPictureNumber(options))
        options.push(made.path)
        imagePath = made.path
        imageAlt = written.imageAlt.trim()
      } catch (err) {
        console.warn('[articles] image', (err as Error).message)
        note = 'The article is ready, but its picture could not be made this time. Press "Make a cover picture" to try again.'
      }
    }
    const html = sanitizeArticleHtml(written.html)
    const score = scoreRow({ ...a, domain: a.sites.domain }, { title: written.title.trim(), meta: written.metaDescription.trim(), slug: slug ?? '', html, alt: imagePath ? imageAlt ?? '' : '', keywords, imagePath }, db)
    const { error: saveError } = await db.from('articles').update({
      status: 'draft', language: written.language, title: written.title.trim(), meta_description: written.metaDescription.trim(),
      slug, keywords, keyword: keywords[0] ?? null, seo_score: score,
      html, image_path: imagePath, image_alt: imagePath ? imageAlt : null,
      image_options: options, image_prompt: written.imagePrompt.trim(),
      error: note, cost_usd: costSoFar(), writes: (a.writes ?? 0) + 1, updated_at: new Date().toISOString()
    }).eq('id', id)
    if (saveError) throw new Error(saveError.message)
    // When it was written, for the daily and weekly report (see shared/utils/progressReport.ts). Saved by itself:
    // the article is safe already, and a report that misses one line is no reason to call the writing failed.
    const { error: stampError } = await db.from('articles').update({ written_at: new Date().toISOString() }).eq('id', id)
    if (stampError) console.warn('[articles] written_at', stampError.message)
  } catch (err) {
    console.warn('[articles] write failed', (err as Error).message)
    // Autopilot: when our AI account cannot be used (no credit, key refused, …), put the topic back to planned so
    // the next run tries again once it is fixed. A customer who pressed "Write it now" still sees Needs attention.
    const aiOff = err instanceof AiUnavailableError
    const status = aiOff && trigger === 'autopilot' ? 'planned' : 'failed'
    const message = err instanceof Refusal
      ? err.message
      : aiOff
        ? (trigger === 'autopilot' ? null : AI_OFF_MESSAGE)
        : 'We could not write this article. Press "Write it now" to try once more.'
    // A writing that failed is not counted: the article lets go of the month it held, and that month gets it back.
    // The next try takes it again. (How often a failing article can be tried is bounded by the hourly limit.)
    const { error: failError } = await db.from('articles').update({ status, error: message, cost_usd: costSoFar(), write_period: null, updated_at: new Date().toISOString() }).eq('id', id)
    if (failError) console.error('[articles] mark failed', failError.message)
    else await giveBackAction(a.user_id, 'article_write', a.write_period)
  }
}

/** How an article is sent to each kind of blog. Each one returns the address of the published post. */
const PUBLISHERS: Record<BlogPlatform, (login: BlogLogin, post: BlogPost) => Promise<string>> = {
  wordpress: publishWordPress, shopify: publishShopify, shopline: publishShopline, wix: publishWix, cafe24: publishCafe24
}

/** Sends a written article to the website's connected blog. Throws with a message for the person. */
export async function publishArticle(id: string, accountId?: string): Promise<void> {
  const db = useAdminSupabase()
  let q = db.from('articles').update({ status: 'publishing', updated_at: new Date().toISOString() }).eq('id', id).eq('status', 'draft')
  if (accountId) q = q.eq('user_id', accountId)
  const { data: claimed, error } = await q.select(`${COLUMNS}, html, sites(domain)`)
  if (error) dbError(error, 'claim article')
  const a = claimed[0] as unknown as (ArticleRow & { sites: { domain: string } }) | undefined
  if (!a) throw new Refusal(phrase('Only a written draft can be published.'))

  const back = (message: string) => db.from('articles').update({ status: 'draft', error: message, updated_at: new Date().toISOString() }).eq('id', id)
  // Getting the login can fail by itself: a Cafe24 shop's keys are renewed here, and the shop may have stopped
  // accepting them. The article goes back to a draft either way, never left as "publishing".
  let login: BlogLogin | null
  try {
    login = await getLogin(a.site_id)
  } catch (err) {
    const message = err instanceof BlogError ? err.message : phrase('We could not reach your blog. Please try again in a few minutes.')
    if (!(err instanceof BlogError)) console.warn('[articles] publish login', (err as Error).message)
    await back(message)
    throw new Error(message)
  }
  if (!login) {
    await back('Connect your blog on the Integrations page, then publish.')
    throw new Refusal(phrase('Connect your blog on the Integrations page first.'))
  }
  try {
    let image: BlogPost['image'] = null
    if (a.image_path) {
      const file = await db.storage.from(ARTICLE_BUCKET).download(a.image_path)
      if (file.data) {
        image = {
          data: Buffer.from(await file.data.arrayBuffer()), contentType: file.data.type || 'image/png', filename: `${a.slug || a.id}.${a.image_path.split('.').pop()}`, alt: a.image_alt ?? '',
          url: db.storage.from(ARTICLE_BUCKET).getPublicUrl(a.image_path).data.publicUrl
        }
      }
    }
    const url = webLink(await PUBLISHERS[login.platform](login, { title: a.title ?? a.topic, html: a.html ?? '', excerpt: a.meta_description ?? '', slug: a.slug ?? '', language: a.language, image }))
    await db.from('articles').update({ status: 'published', published_url: url, published_at: new Date().toISOString(), error: null, updated_at: new Date().toISOString() }).eq('id', id)
  } catch (err) {
    const message = err instanceof BlogError ? err.message : phrase('We could not reach your blog. Please try again in a few minutes.')
    if (!(err instanceof BlogError)) console.warn('[articles] publish', (err as Error).message)
    await back(message)
    throw new Error(message)
  }
}

/** What a planning run did: how many topics it added, and whether the AI was asked at all (so, whether it cost anything). */
interface PlanResult { added: number; asked: boolean }

/**
 * Plans this month's topics for the account's Autopilot websites (or only `onlySiteId`, when someone presses "Plan
 * my month"). Each website is planned up to its own number of articles and on its own schedule (see articleShares
 * and articleDates), so one website never takes what belongs to another.
 * `from`: only with "Plan my month". Today for the person who pressed it (see planNow).
 */
export function planMonth(accountId: string, onlySiteId?: string, picked: string[] = [], trigger: 'customer' | 'autopilot' = 'autopilot', from?: string): Promise<PlanResult> {
  return withUsage({ accountId, siteId: onlySiteId ?? null, feature: 'topics', trigger }, () => planMonthJob(accountId, onlySiteId, picked, trigger === 'autopilot', from))
}

/** The days a website's next `count` topics go on, from `from` to `to`: by its schedule, or spread evenly when it has none. */
async function planDates(db: SupabaseClient, site: PlanSite, from: string, to: string, count: number): Promise<string[]> {
  if (!site.schedule) return articleDates(null, { from, to, count })
  const [booked, last] = await Promise.all([
    db.from('articles').select('planned_for').eq('site_id', site.id).gte('planned_for', from).lte('planned_for', to),
    site.schedule.type === 'interval' ? lastArticleDay(db, site.id, from) : Promise.resolve(null)
  ])
  if (booked.error) dbError(booked.error, 'list booked days')
  return articleDates(site.schedule, { from, to, count, busy: booked.data.map(b => b.planned_for as string), last })
}

/**
 * Autopilot runs every hour, and a month that will not fill (the AI returns fewer topics than asked, or the owner
 * keeps deleting them) would otherwise be planned again every hour. So Autopilot asks the AI for one website's topics
 * at most once a day, counted in the database like the hourly limits. "Plan my month" is not held to this: it has
 * its own monthly allowance. Fails closed: if the count cannot be read, Autopilot does not plan this time.
 */
async function autopilotMayPlan(db: SupabaseClient, siteId: string): Promise<boolean> {
  const { data, error } = await db.rpc('take_rate', { p_key: `autopilot-plan:${siteId}`, p_limit: 1, p_seconds: AUTOPILOT_PLAN_EVERY_SECONDS })
  if (error) console.error('[autopilot] plan limit', error.message)
  return !error && data === true
}

/**
 * `daily`: an Autopilot run, held to one planning a day per website (see autopilotMayPlan).
 * `from`: a person pressed "Plan my month" on their day `from`. It names the month that is planned, and a schedule
 * may use it as its first day. Autopilot plans the server's month, from tomorrow.
 */
async function planMonthJob(accountId: string, onlySiteId: string | undefined, picked: string[], daily: boolean, from?: string): Promise<PlanResult> {
  const db = useAdminSupabase()
  const nothing: PlanResult = { added: 0, asked: false }
  const plan = await loadPlan(db, accountId)
  if (!plan.paid) return nothing
  const month = from ? from.slice(0, 7) : thisMonth()
  // Never more than the plan itself includes, even on a testing account with no limits: otherwise the AI is asked
  // for thousands of topics, every hour, and every one of them is then written.
  const quota = autopilotArticles(plan.plan, plan.quota)
  let remaining = quota - await countMonth(db, accountId, month)
  if (remaining <= 0) return nothing

  // Every website of the account is needed to work out the shares, also when only one of them is planned.
  const [sites, taken] = await Promise.all([planSites(db, accountId), takenBySite(db, accountId, month)])
  const shares = articleShares(quota, sites)
  const lastDay = lastDayOfMonth(month)
  const tomorrow = addDays(ymd(new Date()), 1)

  let added = 0
  let asked = false
  for (const s of sites) {
    if (onlySiteId ? s.id !== onlySiteId : !s.autopilot) continue
    // The website's own number, less what it already has this month, and never more than the account still has
    // free. A website that is not ready below keeps its part: no other website's planning takes it.
    const want = Math.min(shares.get(s.id)! - (taken.get(s.id) ?? 0), remaining)
    // First of all, so a website that has its articles uses neither its daily try nor any AI.
    if (want <= 0) continue
    // Topics follow the owner's goals, so Autopilot waits until the brief is filled in.
    if (!(await loadSetup(db, s.id)).brief) continue
    // The free checks come first, so the day's one try is not used up on a website that has no full scan yet...
    if (daily && !(await hasAnalysis(db, accountId, s.domain, s.id))) continue
    // ...or on one whose schedule has no day left in the month. A schedule starts on the person's today; the even
    // spread starts tomorrow, as it always did.
    const dates = await planDates(db, s, from && s.schedule ? from : tomorrow, lastDay, want)
    if (!dates.length) continue
    if (daily && !(await autopilotMayPlan(db, s.id))) continue
    const ctx = await withUsage({ siteId: s.id, feature: 'topics' }, () => loadContext(db, accountId, s.id, s.domain))
    if (!ctx) continue
    const { data: before } = await db.from('articles').select('topic').eq('site_id', s.id).order('created_at', { ascending: false }).limit(100)
    asked = true
    const { topics } = await withUsage({ siteId: s.id, feature: 'topics' }, () => planTopics(ctx, dates.length, (before ?? []).map(b => b.topic as string), { from: dates[0]!, to: dates.at(-1)! }, picked))
    // One topic per date: the AI can return fewer than asked, and is never given more dates than it was asked for.
    const rows = topics.slice(0, dates.length).map((t, i) => ({
      user_id: accountId, site_id: s.id, planned_for: dates[i], topic: t.topic.slice(0, 300), keyword: t.keyword || null, keywords: t.keyword ? [t.keyword] : [],
      language: t.language, source: 'autopilot', reason: t.reason?.slice(0, 500) || null
    }))
    if (!rows.length) continue
    const { error: insertError } = await db.from('articles').insert(rows)
    if (insertError) dbError(insertError, 'plan articles')
    added += rows.length
    remaining -= rows.length
  }
  return { added, asked }
}

/**
 * Autopilot publishes a draft on its date, and for this many days after it (the blog was down, or the run was busy).
 * A draft whose date passed longer ago waits for the person to press Publish: when a website is switched to
 * "publish on their date", the drafts left unpublished on purpose months ago must not all go live.
 * The Content page says this number too (AUTO_PUBLISH_LATE_DAYS in app/pages/app/content/index.vue): keep them the same.
 */
const AUTOPILOT_PUBLISH_LATE_DAYS = 3
/** Most articles Autopilot tries to publish in one hourly run, over all accounts. */
const AUTOPILOT_PUBLISHES_PER_RUN = 5
/** Most of those tries one website can take, so a website with many drafts due does not use up the whole run. */
const AUTOPILOT_PUBLISHES_PER_SITE = 2
/** How many due drafts one run reads to choose from. More than it publishes, so failing ones cannot fill the list. */
const AUTOPILOT_PUBLISH_CANDIDATES = 60
/**
 * The note the writer leaves on a draft whose picture could not be made (see writeArticleJob). It is the only text
 * in `error` of a draft that is not about publishing.
 */
const NO_PICTURE_NOTE_START = 'The article is ready, but its picture could not be made'
/**
 * A draft that Autopilot or the person already tried to publish, and it did not work: a failed publish puts the
 * article back to a draft with the reason in `error` (see publishArticle), and a publish that was cut off does the same.
 */
const publishFailedBefore = (r: Pick<ArticleRow, 'error'>) => !!r.error && !r.error.startsWith(NO_PICTURE_NOTE_START)

/**
 * Autopilot's article work for one run: unstick, plan, write what is due soon, publish what is due today or passed
 * in the last few days. `onPublished` is told about each article it published (the Social tab writes posts from it).
 * It must not throw.
 */
export async function runArticleAutopilot(onPublished?: (articleId: string) => Promise<unknown>): Promise<{ planned: number; written: number; published: number }> {
  const db = useAdminSupabase()
  const now = Date.now()
  await releaseStuckWriting(db)
  await db.from('articles').update({ status: 'draft', error: 'Publishing was interrupted. Press Publish to try again.' })
    .eq('status', 'publishing').lt('updated_at', new Date(now - PUBLISHING_TIMEOUT_MS).toISOString())

  const { data: sites, error } = await db.from('sites').select('id, user_id, auto_publish').eq('autopilot', true)
  if (error) dbError(error, 'list autopilot sites')
  const siteRows = sites as { id: string; user_id: string; auto_publish: boolean }[]
  const accounts = [...new Set(siteRows.map(s => s.user_id))]
  const paid = new Set<string>()
  for (const accountId of accounts) {
    if ((await loadPlan(db, accountId)).paid) paid.add(accountId)
  }
  // On an account sold in modules AI Content works on as many websites as its own size: a website it does not work
  // on gets nothing written and nothing published by Autopilot (and nothing planned: see planSites).
  // If that cannot be read, nothing is written unchecked: the next run tries again.
  let uncovered: Set<string>
  try {
    uncovered = await sitesNotCovered(db, [...paid], 'content', now)
  } catch (err) {
    console.warn('[autopilot] websites of AI Content', (err as Error).message)
    return { planned: 0, written: 0, published: 0 }
  }
  const live = siteRows.filter(s => paid.has(s.user_id) && !uncovered.has(s.id))
  if (!live.length) return { planned: 0, written: 0, published: 0 }

  let planned = 0
  for (const accountId of paid) {
    try { planned += (await planMonth(accountId)).added } catch (err) { console.warn('[autopilot] plan', accountId, (err as Error).message) }
  }

  // Written two days ahead, so there is time to read and edit before the date.
  const soon = ymd(new Date(now + 2 * 86400_000))
  const { data: due } = await db.from('articles').select('id, user_id, paid_with, write_period').eq('status', 'planned').lte('planned_for', soon)
    .in('site_id', live.map(s => s.id)).order('planned_for').limit(200)
  // A plan article takes one of the month's `article_write` uses, in the month it is written: the same count the
  // "Write it now" button draws from, so the button and Autopilot together never write more than the plan includes
  // in a month. Autopilot never spends an extra credit for it: an article that finds the month written out waits
  // for the next month. The plan's own number holds on a testing account with no limits too.
  const writtenOut = new Set<string>()
  let written = 0
  for (const a of (due ?? []) as Pick<ArticleRow, 'id' | 'user_id' | 'paid_with' | 'write_period'>[]) {
    if (written >= AUTOPILOT_WRITES_PER_RUN) break
    // An article paid for with an extra credit is outside the plan's monthly number.
    let period: string | null = null
    if (waitsForPlan(a)) {
      if (writtenOut.has(a.user_id)) continue
      try {
        const take = await tryTakeAction(a.user_id, 'article_write', { planLimitOnly: true })
        if (!take.ok) { writtenOut.add(a.user_id); continue }
        period = take.period
      } catch (err) {
        // The count could not be read: nothing is written unchecked. The next run tries again.
        console.warn('[autopilot] write allowance', a.user_id, (err as { message?: string }).message)
        writtenOut.add(a.user_id)
        continue
      }
    }
    let claimed = false
    try {
      claimed = await claimForWriting(db, a.id, undefined, undefined, period ? { write_period: period } : {})
    } finally {
      if (!claimed) await giveBackAction(a.user_id, 'article_write', period)
    }
    if (!claimed) continue
    await generateArticle(a.id, 'autopilot')
    written++
  }

  const wanted = live.filter(s => s.auto_publish).map(s => s.id)
  const { data: connected } = wanted.length ? await db.from('site_connections').select('site_id').in('site_id', wanted) : { data: [] }
  const autoSites = (connected ?? []).map(c => c.site_id as string)
  let published = 0
  if (autoSites.length) {
    // Only drafts whose date is today or passed a few days ago (see AUTOPILOT_PUBLISH_LATE_DAYS). Older ones wait
    // for the person.
    const today = ymd(new Date(now))
    const { data: ready } = await db.from('articles').select('id, site_id, error').eq('status', 'draft')
      .lte('planned_for', today).gte('planned_for', addDays(today, -AUTOPILOT_PUBLISH_LATE_DAYS))
      .in('site_id', autoSites).order('planned_for').limit(AUTOPILOT_PUBLISH_CANDIDATES)
    const rows = (ready ?? []) as Pick<ArticleRow, 'id' | 'site_id' | 'error'>[]
    // A publish that fails goes back to a draft, so it would be first in line again every hour and one broken blog
    // could hold up everyone. So the drafts never tried come first (oldest date first), then the ones that failed
    // before, and no website gets more than a few tries in one run.
    const line = [...rows.filter(r => !publishFailedBefore(r)), ...rows.filter(publishFailedBefore)]
    const triesBySite = new Map<string, number>()
    let tries = 0
    for (const a of line) {
      // Tries are counted, not successes: a blog that does not answer can take a long time to give up.
      if (tries >= AUTOPILOT_PUBLISHES_PER_RUN) break
      const siteTries = triesBySite.get(a.site_id) ?? 0
      if (siteTries >= AUTOPILOT_PUBLISHES_PER_SITE) continue
      triesBySite.set(a.site_id, siteTries + 1)
      tries++
      try { await publishArticle(a.id); published++ } catch (err) { console.warn('[autopilot] publish', a.id, (err as Error).message); continue }
      await onPublished?.(a.id)
    }
  }
  return { planned, written, published }
}
