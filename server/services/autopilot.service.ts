import type { SupabaseClient } from '@supabase/supabase-js'
import type { ReportReader } from '../../shared/utils/progressReport'
import type { SubscriptionRow } from '../utils/access'
import { STANDING_COLUMNS, standingOf, type Standing } from '../utils/standing'
import { runArticleAutopilot } from './articles.service'
import { sitesNotCoveredOf } from './cover.service'
import { autopilotSocialPosts } from './social/posts.service'
import { escapeHtml, jobSiteUrl } from './email.service'
import { deliverReport, loadReportReaders, reportButton, reportDate, reportFooter, reportHtml, type ReportRun } from './reportMail'
import { runScan } from './scan/run'

/**
 * Autopilot. For each website with Autopilot on, on a paid plan:
 * - Articles: the month is planned, written and (if allowed) published, every hour, by the `autopilot:run` task.
 *   See articles.service.ts.
 * - Monthly check-up: in the first days of each month a quick refresh runs, at our own cost: it is not counted in
 *   the customer's allowance. When it is done, and it is 8:00 or later where the account is, the people on the
 *   account get an email with the result and what to fix. Started and sent by the `reports:send` task, every 15
 *   minutes (see reports.service.ts). The rules are in shared/utils/progressReport.ts.
 * - Scan routine: the quick refreshes a customer asked for (twice a month, every 10 days, weekly) are not here but
 *   in scanRoutine.service.ts. Those are the customer's own and are counted; the check-up above is not.
 */

export interface AutopilotSite {
  id: string; user_id: string; domain: string
  /** When the website's last check-up started, which scan that was, and which scan the last email was about. */
  autopilot_checked_at: string | null; autopilot_scan_id: string | null; autopilot_emailed_scan_id: string | null
}

const PAGE = 1000
/** How many ids one question to the database names at most, so its address stays short. */
const IDS_PER_QUESTION = 100

const inGroups = <T>(list: T[], size: number): T[][] => {
  const groups: T[][] = []
  for (let i = 0; i < list.length; i += size) groups.push(list.slice(i, i + size))
  return groups
}

/** Every website with Autopilot on. */
export async function autopilotSites(db: SupabaseClient): Promise<AutopilotSite[]> {
  const sites: AutopilotSite[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from('sites').select('id, user_id, domain, autopilot_checked_at, autopilot_scan_id, autopilot_emailed_scan_id')
      .eq('autopilot', true).order('id').range(from, from + PAGE - 1)
    if (error) throw new Error(`autopilot sites: ${error.message}`)
    sites.push(...(data as AutopilotSite[]))
    if (data.length < PAGE) break
  }
  return sites
}

/** The time zone saved in each account's Settings. An account that is not in the result is on UTC. */
export async function accountTimeZones(db: SupabaseClient, accountIds: string[]): Promise<Map<string, string>> {
  const zones = new Map<string, string>()
  for (const ids of inGroups([...new Set(accountIds)], IDS_PER_QUESTION)) {
    const { data, error } = await db.from('account_settings').select('account_id, timezone').in('account_id', ids)
    if (error) throw new Error(`time zones: ${error.message}`)
    for (const row of data ?? []) zones.set(row.account_id as string, cleanTimeZone(row.timezone as string))
  }
  return zones
}

/**
 * The accounts among these that pay for SEO & GEO Scan: the monthly check-up is a scan, so it belongs to that module.
 * A trial's scans are for the person to use, so Autopilot only runs on paid plans.
 */
async function paidAccounts(db: SupabaseClient, accountIds: string[]): Promise<Map<string, Standing>> {
  const paid = new Map<string, Standing>()
  for (const ids of inGroups([...new Set(accountIds)], IDS_PER_QUESTION)) {
    const { data, error } = await db.from('subscriptions').select(`user_id, ${STANDING_COLUMNS}`).in('user_id', ids)
    if (error) throw new Error(`plans: ${error.message}`)
    for (const sub of data ?? []) {
      const standing = standingOf(sub as SubscriptionRow)
      if (standing.paid && standing.scan !== null) paid.set(sub.user_id as string, standing)
    }
  }
  return paid
}

/**
 * The most check-ups one run starts. They run side by side and the run waits for them, so they must all fit in the
 * server's time limit. A website that does not get its turn is checked by the next run, 15 minutes later.
 */
const MAX_CHECKUPS_PER_RUN = 5
/** A scan that started less than this long ago is still running: the check-up waits for it instead of scanning beside it. */
const BUSY_MS = 30 * 60_000

/** Only the run that changes the website's row starts its check-up, so two servers at work never start it twice. */
async function claimCheckup(db: SupabaseClient, site: AutopilotSite, now: number): Promise<boolean> {
  const claim = db.from('sites').update({ autopilot_checked_at: new Date(now).toISOString() }).eq('id', site.id)
  const { data, error } = await (site.autopilot_checked_at ? claim.eq('autopilot_checked_at', site.autopilot_checked_at) : claim.is('autopilot_checked_at', null)).select('id')
  if (error) console.warn('[autopilot] claim check-up', site.domain, error.message)
  return !!data?.length
}

/**
 * Starts the monthly check-ups that are due and returns them still running: the caller waits for them. The domains
 * are added to `run.checkups`. In a trial run nothing is started: the domains are only listed.
 */
export async function startCheckups(db: SupabaseClient, sites: AutopilotSite[], zones: Map<string, string>, run: ReportRun): Promise<Promise<void>[]> {
  // The first look leaves in every website that may be due, also one whose check-up of this month could not finish.
  const maybe = sites.filter(s => checkupDue(run.now, zones.get(s.user_id), s.autopilot_checked_at, true))
  if (!maybe.length) return []
  const paid = await paidAccounts(db, maybe.map(s => s.user_id))
  // On an account sold in modules SEO & GEO Scan works on as many websites as its own size. The check-up is a scan,
  // so a website the plan does not work on gets none (see shared/utils/planCover.ts).
  const uncovered = await sitesNotCoveredOf(db, paid, 'scan')
  const again = maybe.filter(s => paid.has(s.user_id) && s.autopilot_scan_id && !checkupDue(run.now, zones.get(s.user_id), s.autopilot_checked_at))
  const failed = new Set<string>()
  for (const ids of inGroups(again.map(s => s.autopilot_scan_id!), IDS_PER_QUESTION)) {
    const { data } = await db.from('scans').select('id').in('id', ids).eq('status', 'failed')
    for (const scan of data ?? []) failed.add(scan.id as string)
  }

  const jobs: Promise<void>[] = []
  for (const site of maybe) {
    if (jobs.length >= MAX_CHECKUPS_PER_RUN) break
    if (!paid.has(site.user_id) || uncovered.has(site.id)) continue
    if (!checkupDue(run.now, zones.get(site.user_id), site.autopilot_checked_at, !!site.autopilot_scan_id && failed.has(site.autopilot_scan_id))) continue
    const { data: scans } = await db.from('scans').select('id, status, created_at').eq('user_id', site.user_id).eq('domain', site.domain)
      .neq('status', 'failed').order('created_at', { ascending: false }).limit(1)
    const last = scans?.[0]
    // The check-up compares with an earlier report, so the first scan is always the person's own.
    if (!last) continue
    if ((last.status === 'queued' || last.status === 'running') && run.now - new Date(last.created_at).getTime() < BUSY_MS) continue
    if (run.dryRun) {
      run.checkups.push(site.domain)
      jobs.push(Promise.resolve())
      continue
    }
    if (!await claimCheckup(db, site, run.now)) continue
    // Paid by us: `internal` keeps it out of the customer's allowance and puts its cost with our own (see scan/run.ts).
    const { data: scan, error } = await db.from('scans').insert({ user_id: site.user_id, site_id: site.id, domain: site.domain, level: 'lite', paid_with: 'internal' }).select('id').single()
    if (error) {
      console.warn('[autopilot] scan', site.domain, error.message)
      await db.from('sites').update({ autopilot_checked_at: site.autopilot_checked_at }).eq('id', site.id)
      continue
    }
    await db.from('sites').update({ autopilot_scan_id: scan.id }).eq('id', site.id)
    run.checkups.push(site.domain)
    jobs.push(runScan(scan.id, site.domain, 'lite', undefined, 'autopilot').catch(err => console.error('[autopilot] scan job', err)))
  }
  return jobs
}

/** Only the run that marks the scan as told about writes its emails, so two servers at work never send them twice. */
async function claimCheckupEmail(db: SupabaseClient, site: AutopilotSite, scanId: string): Promise<boolean> {
  const claim = db.from('sites').update({ autopilot_emailed_scan_id: scanId }).eq('id', site.id).eq('autopilot_scan_id', scanId)
  const { data, error } = await (site.autopilot_emailed_scan_id ? claim.eq('autopilot_emailed_scan_id', site.autopilot_emailed_scan_id) : claim.is('autopilot_emailed_scan_id', null)).select('id')
  if (error) console.warn('[autopilot] claim email', site.domain, error.message)
  return !!data?.length
}

interface CheckupScan { id: string; domain: string; level: ScanLevel; scores: ScanScores; report: ScanReport; created_at: string; finished_at: string | null }
interface EarlierScan { level: ScanLevel; scores: ScanScores | null; created_at: string; paid_with: string | null }

/**
 * The monthly check-up's email for one reader. It holds two things: the result (website health and AI readiness,
 * each against the check-up before) and what to fix (the fixes that help most and are not ticked as done).
 */
function checkupMail(reader: ReportReader, scan: CheckupScan, earlier: EarlierScan | null, done: string[], zone: string) {
  const lang = reader.language
  const scores = scan.scores
  const prev = earlier?.scores ?? null
  // A readiness score and one that includes AI answers measure different things, so only like is compared with like.
  // The same goes for two scores worked out by different rules (see SCORE_RULES): the difference would be the rules',
  // not the website's.
  const geoComparable = !!earlier && !!prev && aiMeasured({ level: earlier.level, scores: prev }) === aiMeasured({ level: scan.level, scores }) && scoreRules(prev) === scoreRules(scores)
  const since = earlier ? reportDate(earlier.created_at, lang, zone) : ''
  // One whole sentence for each case (with or without a change since last time), so every language can put the
  // words in its own order.
  const health = { domain: scan.domain, score: scores.seo, change: prev ? scoreChange(scores.seo, prev.seo) : '', date: since }
  const ai = { score: scores.geo, change: geoComparable ? scoreChange(scores.geo, prev!.geo) : '', date: since }
  const result = [
    prev ? stIn(lang, 'Website health (SEO): {score}/100 ({change} since {date})', health) : stIn(lang, 'Website health (SEO): {score}/100', health),
    geoComparable ? stIn(lang, 'AI readiness (GEO): {score}/100 ({change} since {date})', ai) : stIn(lang, 'AI readiness (GEO): {score}/100', ai)
  ]

  const view = { id: scan.id, domain: scan.domain, level: scan.level, locked: false, status: 'done', queuePosition: null, progress: 100, stage: null, live: null, scores, report: scan.report, error: null, createdAt: scan.created_at, finishedAt: scan.finished_at, pages: [] } as ScanView
  const { top, more } = fixesToList(buildFixPack(view, sayIn(lang)), done)
  const moreLine = !more
    ? ''
    : more === 1
      ? stIn(lang, '{count} more fix is waiting in your fix pack.', { count: more })
      : stIn(lang, '{count} more fixes are waiting in your fix pack.', { count: more })
  const nothing = stIn(lang, 'Nothing new to fix this month. Well done!')

  const base = jobSiteUrl()
  const link = base ? `${base}/app/report/${scan.id}#level1` : null
  const title = stIn(lang, 'Your monthly check-up')
  const checked = stIn(lang, 'Autopilot checked {domain} this month.', { domain: scan.domain })
  const resultTitle = stIn(lang, 'The result')
  const fixTitle = stIn(lang, 'What to fix')
  const footer = reportFooter(reader)
  const heading = (text: string) => `<h2 style="font-size:15px;margin:0 0 8px">${escapeHtml(text)}</h2>`
  return {
    subject: prev
      ? stIn(lang, 'Your monthly check-up for {domain}: health {score} ({change})', health)
      : stIn(lang, 'Your monthly check-up for {domain}: health {score}', health),
    text: [
      checked,
      '',
      `1. ${resultTitle}`,
      ...result.map(l => `- ${l}`),
      '',
      `2. ${fixTitle}`,
      ...(top.length ? top.map(f => `- ${f.title}${f.why ? `\n  ${f.why}` : ''}`) : [nothing]),
      ...(moreLine ? [moreLine] : []),
      ...(link ? ['', stIn(lang, 'See the report: {link}', { link })] : []),
      '',
      footer.text
    ].join('\n'),
    html: reportHtml({
      title,
      intro: checked,
      body: `${heading(`1. ${resultTitle}`)}
  <ul style="font-size:15px;line-height:1.7;padding-left:18px;margin:0 0 20px">${result.map(l => `<li>${escapeHtml(l)}</li>`).join('')}</ul>
  ${heading(`2. ${fixTitle}`)}
  ${top.length
    ? `<ul style="font-size:15px;line-height:1.5;padding-left:18px;margin:0 0 12px">${top.map(f => `<li style="margin:0 0 8px"><b>${escapeHtml(f.title)}</b>${f.why ? `<br><span style="font-size:13px;color:#6b7280">${escapeHtml(f.why)}</span>` : ''}</li>`).join('')}</ul>`
    : `<p style="font-size:15px;line-height:1.6;margin:0 0 12px">${escapeHtml(nothing)}</p>`}
  ${moreLine ? `<p style="font-size:14px;line-height:1.6;margin:0 0 18px">${escapeHtml(moreLine)}</p>` : ''}
  ${link ? reportButton(stIn(lang, 'See the report'), link) : ''}`,
      footer: footer.html
    })
  }
}

/**
 * The email about one website's finished check-up, to everyone on the account who has the monthly report on.
 * Returns how many emails it wrote. Nothing is written while the scan is still running (the next run looks again),
 * or for a check-up that could not finish.
 */
async function checkupEmail(db: SupabaseClient, site: AutopilotSite, scanId: string, zone: string, run: ReportRun): Promise<number> {
  const { data: scan } = await db.from('scans').select('id, domain, level, status, scores, report, created_at, finished_at').eq('id', scanId).maybeSingle()
  const over = !scan || scan.status === 'failed'
  if (!over && (scan.status !== 'done' || !scan.report || !scan.scores)) return 0
  if (!run.dryRun && !await claimCheckupEmail(db, site, scanId)) return 0
  if (over) return 0

  const readers = (await loadReportReaders(db, site.user_id)).filter(r => r.switches.monthly)
  if (!readers.length) return 0
  const [{ data: before }, { data: ticks }] = await Promise.all([
    db.from('scans').select('level, scores, created_at, paid_with').eq('user_id', site.user_id).eq('domain', site.domain).eq('status', 'done')
      .lt('created_at', scan.created_at).order('created_at', { ascending: false }).limit(30),
    db.from('site_fix_status').select('fix_key').eq('user_id', site.user_id).eq('domain', site.domain)
  ])
  // Compared with the check-up of the month before. The first check-up has none: it is compared with the last scan.
  const scans = ((before ?? []) as EarlierScan[]).filter(s => !!s.scores)
  const earlier = scans.find(s => s.paid_with === 'internal') ?? scans[0] ?? null
  const done = (ticks ?? []).map(t => t.fix_key as string)
  for (const reader of readers) {
    const mail = checkupMail(reader, scan as CheckupScan, earlier, done, zone)
    await deliverReport(run, { kind: 'monthly', accountId: site.user_id, to: reader.email, language: reader.language, ...mail })
  }
  return readers.length
}

/**
 * Writes the emails of the check-ups that are done and were not told about yet, once it is 8:00 or later where the
 * account is. Returns how many emails it wrote.
 */
export async function sendCheckupEmails(db: SupabaseClient, sites: AutopilotSite[], zones: Map<string, string>, run: ReportRun): Promise<number> {
  let written = 0
  for (const site of sites) {
    const scanId = site.autopilot_scan_id
    if (!scanId || scanId === site.autopilot_emailed_scan_id) continue
    const zone = cleanTimeZone(zones.get(site.user_id))
    if (!checkupEmailDue(run.now, zone)) continue
    try {
      written += await checkupEmail(db, site, scanId, zone, run)
    } catch (err) {
      console.warn('[autopilot] check-up email', site.domain, (err as Error).message)
    }
  }
  return written
}

/** Autopilot's hourly work: the articles. */
export async function runAutopilot() {
  // Each article Autopilot publishes is turned into social posts, where the website asked for that.
  return runArticleAutopilot(autopilotSocialPosts)
}
