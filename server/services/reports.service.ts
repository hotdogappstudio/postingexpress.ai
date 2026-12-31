import type { SupabaseClient } from '@supabase/supabase-js'
import type { ReportArticle, ReportReader, ReportSite, ReportWindow, WrapUpKind, WrapUpSite } from '../../shared/utils/progressReport'
import { accountTimeZones, autopilotSites, sendCheckupEmails, startCheckups } from './autopilot.service'
import { escapeHtml, jobSiteUrl } from './email.service'
import { deliverReport, newReportRun, reportButton, reportFooter, reportHtml, loadReportReaders, type ReportPreview, type ReportRun } from './reportMail'

/**
 * The reports a customer gets by email, sent by the `reports:send` task every 15 minutes. The rules (when, to whom,
 * what counts) are in shared/utils/progressReport.ts.
 *
 * - Daily and weekly report: the article work done on the account. Written here. They call no AI.
 * - Monthly check-up: a quick refresh at our cost, then an email with the result. See autopilot.service.ts.
 */

const PAGE = 1000
/** One run stops starting new accounts after this long. The accounts it did not reach are handled by the next run. */
const RUN_BUDGET_MS = 8 * 60_000

interface MorningRow { account_id: string; timezone: string; report_checked_at: string | null }

/** The accounts where it is morning (8:00 to 12:00 in their own time zone) and this morning was not looked at yet. */
async function morningAccounts(db: SupabaseClient, now: number): Promise<MorningRow[]> {
  // An account that was looked at in the last 12 hours had its morning already, whatever its time zone.
  const before = new Date(now - 12 * 3600_000).toISOString()
  const due: MorningRow[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from('account_settings').select('account_id, timezone, report_checked_at')
      .or(`report_checked_at.is.null,report_checked_at.lt.${before}`).order('account_id').range(from, from + PAGE - 1)
    if (error) throw new Error(`morning accounts: ${error.message}`)
    due.push(...(data as MorningRow[]).filter(r => reportDue(now, r.timezone, r.report_checked_at)))
    if (data.length < PAGE) break
  }
  return due
}

/** Marks the account's morning as looked at. Only the run that changes the row goes on, so two servers at work never send a report twice. */
async function claimMorning(db: SupabaseClient, row: MorningRow, now: number): Promise<boolean> {
  const claim = db.from('account_settings').update({ report_checked_at: new Date(now).toISOString() }).eq('account_id', row.account_id)
  const { data, error } = await (row.report_checked_at ? claim.eq('report_checked_at', row.report_checked_at) : claim.is('report_checked_at', null)).select('account_id')
  if (error) console.warn('[reports] claim', row.account_id, error.message)
  return !!data?.length
}

const ARTICLE_COLUMNS = 'id, site_id, topic, title, status, created_at, updated_at, written_at, published_at, published_url'

/** The account's article work since `from`, website by website, for each report that may be due this morning. */
async function accountWork(db: SupabaseClient, accountId: string, windows: Partial<Record<WrapUpKind, ReportWindow>>): Promise<Partial<Record<WrapUpKind, WrapUpSite[]>>> {
  const from = Math.min(...Object.values(windows).map(w => w.from))
  // Everything a report tells about (a new topic, a written article, a published one, a failed one) also changed the
  // article's `updated_at`, so one question finds them all.
  const { data: articles, error } = await db.from('articles').select(ARTICLE_COLUMNS).eq('user_id', accountId)
    .gte('updated_at', new Date(from).toISOString()).order('updated_at').limit(1000)
  if (error) throw new Error(`articles of ${accountId}: ${error.message}`)
  if (!articles.length) return {}
  const [{ data: sites }, { data: blogs }] = await Promise.all([
    db.from('sites').select('id, domain, auto_publish').eq('user_id', accountId).order('created_at'),
    db.from('site_connections').select('site_id').eq('user_id', accountId)
  ])
  const connected = new Set((blogs ?? []).map(b => b.site_id as string))
  // Full autopilot: the website publishes by itself and has a blog to publish to (see runArticleAutopilot).
  const list: ReportSite[] = (sites ?? []).map(s => ({ id: s.id as string, domain: s.domain as string, fullAutopilot: !!s.auto_publish && connected.has(s.id as string) }))
  const work: Partial<Record<WrapUpKind, WrapUpSite[]>> = {}
  for (const [kind, window] of Object.entries(windows) as [WrapUpKind, ReportWindow][]) {
    const items = wrapUpItems(list, articles as ReportArticle[], window)
    if (items.length) work[kind] = items
  }
  return work
}

const isWebAddress = (url: string | null): url is string => !!url && /^https?:\/\//i.test(url)

/** The daily or weekly report for one reader, in their language. */
function wrapUpMail(kind: WrapUpKind, window: ReportWindow, sites: WrapUpSite[], reader: ReportReader) {
  const lang = reader.language
  // A line of the report: the sentence with the article's title in it. In the email the title is a link when the
  // article is live. The sentence is escaped before the title goes in, so the link itself stays a link.
  const line = (sentence: string, title: string, url?: string | null) => ({
    text: `${fillPhrase(sentence, { title })}${isWebAddress(url ?? null) ? `\n  ${url}` : ''}`,
    html: fillPhrase(escapeHtml(sentence), {
      title: isWebAddress(url ?? null) ? `<a href="${escapeHtml(url!)}" style="color:#6c47ff">${escapeHtml(title)}</a>` : escapeHtml(title)
    })
  })
  const plain = (sentence: string) => ({ text: sentence, html: escapeHtml(sentence) })
  const andMore = (more: number) => (more ? [plain(stIn(lang, 'and {count} more', { count: more }))] : [])

  const blocks = sites.map((site) => {
    const published = shortList(site.published)
    const written = shortList(site.written)
    const failed = shortList(site.failed)
    return {
      domain: site.domain,
      lines: [
        ...published.shown.map(a => line(stIn(lang, 'Published “{title}”'), a.title, a.url)),
        ...andMore(published.more),
        ...written.shown.map(a => line(a.waits
          ? stIn(lang, 'Wrote “{title}”. It waits in your calendar for you to press Publish.')
          : stIn(lang, 'Wrote “{title}”. Full autopilot publishes it on its date.'), a.title)),
        ...andMore(written.more),
        ...(site.planned
          ? [plain(site.planned === 1
              ? stIn(lang, 'Added {count} new article topic to your calendar', { count: site.planned })
              : stIn(lang, 'Added {count} new article topics to your calendar', { count: site.planned }))]
          : []),
        ...failed.shown.map(a => line(stIn(lang, 'Could not write “{title}”. Open your calendar to try again.'), a.title)),
        ...andMore(failed.more)
      ]
    }
  })

  const weekly = kind === 'weekly'
  const title = weekly ? stIn(lang, 'Your weekly report') : stIn(lang, 'Your daily report')
  const intro = weekly
    ? stIn(lang, 'Here is what was done on your account in the last 7 days.')
    : window.sinceLast
      ? stIn(lang, 'Here is what was done on your account since your last report.')
      : stIn(lang, 'Here is what was done on your account in the last 24 hours.')
  const base = jobSiteUrl()
  const calendar = base ? `${base}/app/content` : null
  const footer = reportFooter(reader)
  return {
    subject: weekly ? stIn(lang, 'Your weekly report from PostingExpress.ai') : stIn(lang, 'Your daily report from PostingExpress.ai'),
    text: [
      intro,
      ...blocks.flatMap(b => ['', b.domain, ...b.lines.map(l => `- ${l.text}`)]),
      ...(calendar ? ['', stIn(lang, 'Open your calendar: {link}', { link: calendar })] : []),
      '',
      footer.text
    ].join('\n'),
    html: reportHtml({
      title,
      intro,
      body: `${blocks.map(b => `<h2 style="font-size:15px;margin:0 0 6px">${escapeHtml(b.domain)}</h2>
  <ul style="font-size:15px;line-height:1.6;padding-left:18px;margin:0 0 20px">${b.lines.map(l => `<li style="margin:0 0 4px">${l.html}</li>`).join('')}</ul>`).join('\n  ')}
  ${calendar ? reportButton(stIn(lang, 'Open your calendar'), calendar) : ''}`,
      footer: footer.html
    })
  }
}

/**
 * One account's morning: the weekly report on Monday, the daily one on the other days, to each person who has that
 * report on, and only when something was done. Returns how many emails it wrote.
 */
async function accountMorning(db: SupabaseClient, row: MorningRow, run: ReportRun): Promise<number> {
  const local = localMoment(run.now, row.timezone)
  const windows: Partial<Record<WrapUpKind, ReportWindow>> = { daily: wrapUpWindow('daily', run.now, row.report_checked_at) }
  if (local.weekday === 1) windows.weekly = wrapUpWindow('weekly', run.now, row.report_checked_at)
  // Stamped before anything is sent: if the server stops half-way, the morning is not sent a second time.
  if (!run.dryRun && !await claimMorning(db, row, run.now)) return 0
  const work = await accountWork(db, row.account_id, windows)
  if (!work.daily && !work.weekly) return 0

  let written = 0
  for (const reader of await loadReportReaders(db, row.account_id)) {
    const kind = wrapUpFor(local, reader.switches)
    const sites = kind && work[kind]
    if (!kind || !sites) continue
    const mail = wrapUpMail(kind, windows[kind]!, sites, reader)
    await deliverReport(run, { kind, accountId: row.account_id, to: reader.email, language: reader.language, ...mail })
    written++
  }
  return written
}

export interface ReportsResult {
  dryRun: boolean
  /** Accounts whose morning was looked at. */
  mornings: number
  /** Daily and weekly reports written. */
  wrapUps: number
  /** Monthly check-ups started (in a trial run: that would have been started), by website. */
  checkups: string[]
  /** Monthly check-up emails written. */
  checkupEmails: number
  sent: number
  failed: number
  /** Only in a trial run: the emails that would have been sent. */
  emails?: ReportPreview[]
}

/**
 * One run of the reports. With `dryRun` nothing is sent, nothing is saved and no scan is started: the result lists
 * the emails that would have gone out and the check-ups that would have started. `now` is the moment to look at
 * (for trying a morning that is not now, in a trial run).
 */
export async function runReports(options: { dryRun?: boolean; now?: number } = {}): Promise<ReportsResult> {
  const started = Date.now()
  const db = useAdminSupabase()
  const run = newReportRun(!!options.dryRun, options.now ?? started)

  // The check-ups first: they run while the reports are written, and the run only ends once they have finished.
  const sites = await autopilotSites(db)
  const zones = await accountTimeZones(db, sites.map(s => s.user_id))
  const checkups = await startCheckups(db, sites, zones, run)

  let mornings = 0
  let wrapUps = 0
  for (const row of await morningAccounts(db, run.now)) {
    if (Date.now() - started > RUN_BUDGET_MS) break
    try {
      wrapUps += await accountMorning(db, row, run)
      mornings++
    } catch (err) {
      console.warn('[reports] account', row.account_id, (err as Error).message)
    }
  }

  const checkupEmails = await sendCheckupEmails(db, sites, zones, run)
  await Promise.all(checkups)
  return {
    dryRun: run.dryRun, mornings, wrapUps, checkups: run.checkups, checkupEmails, sent: run.sent, failed: run.failed,
    ...(run.dryRun ? { emails: run.emails } : {})
  }
}
