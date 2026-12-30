import { chargeCentsWith } from '../../shared/utils/discounts'
import { formatUsd } from '../../shared/utils/displayCurrency'
import { MODULES, MODULES_ON_SALE, MODULE_PLANS_RELEASED, MODULE_RELEASE_DAY, cleanPick, pickName } from '../../shared/utils/modules'
import { PLAN_ANNOUNCEMENT_FROM, PLAN_NOTICE_FROM, SWITCH_OFFER_DAYS, noticeMoment, planMailDue, switchDeadline, switchOfferState, switchReminderDue, type SwitchReminder } from '../../shared/utils/planSwitch'
import { PLANS, chargeAmount, type PlanId } from '../../shared/utils/plans'
import { normalizeUiLanguage, pathInLanguage, uiLanguageTag, type UiLanguageCode } from '../../shared/utils/uiLanguages'
import { SWITCH_ANNOUNCEMENT_IN_DATABASE, SWITCH_IN_DATABASE, SWITCH_REMINDED_COLUMN, SWITCH_REMINDERS_IN_DATABASE } from '../utils/standing'
import { getUiLanguage } from './account.service'
import { receiptRecipient, stripeEmailOf } from './billing/fulfil'
import { broadcastUnsubscribeUrl } from './broadcast.service'
import { accountDiscount } from './discounts.service'
import { jobSiteUrl, sendPlanAnnouncementEmail, sendPlanNewsEmail, sendPlanNewsLiveEmail, sendPlanNoticeEmail, sendPlanReminderEmail, type PlanNewsMail, type PlanNoticeMail, type PlanPriceList } from './email.service'

/**
 * The notice about the new plans: "[Action required] Important notice: new module plans start on …". It goes once to
 * the owner of every account that is on one of the plans sold before the modules (Explore, Growth, Accelerate as one
 * plan), paying or in a free trial, each with the paragraph that fits them. The broadcast tool of the admin area
 * cannot pick its readers, which is why this is a sender of its own.
 *
 * The day an account's notice goes out starts its 30 days to switch (shared/utils/planSwitch.ts), and is written on
 * the account (`switch_notice_at`), so nobody is sent it twice. Staff start it from the admin area, on the day the
 * new plans are live, after the owner has tried the switch on the live website.
 *
 * After that the follow-ups go out by themselves (runSwitchReminders, further down): every 7 days to an account that
 * has not switched, and one very last time on the last day.
 */

/** Far more than the customers on an old plan. A run that did not reach everybody is simply started again. */
const PER_RUN = 500
/** The column that says when the early announcement went out (empty until the database has it). */
const ANNOUNCED_COLUMN = (SWITCH_ANNOUNCEMENT_IN_DATABASE ? ', switch_announced_at' : '') as ', switch_announced_at'
const COLUMNS = `user_id, plan, status, billing_cycle, cancel_at_period_end, current_period_end, trial_end, discount_code_id, discount_ends_at, provider, provider_customer_id${ANNOUNCED_COLUMN}` as const

interface Row {
  user_id: string; plan: string; status: PlanStatus; billing_cycle: string | null; cancel_at_period_end: boolean
  current_period_end: string | null; trial_end: string | null; discount_code_id: string | null; discount_ends_at: string | null
  provider: string | null; provider_customer_id: string | null
  /** When the early announcement went out to this account. Not read until the database has the column. */
  switch_announced_at?: string | null
}

/** One run: see AdminPlanNotices in shared/types/admin.ts. */
export type PlanNoticesResult = AdminPlanNotices

/** Which paragraph an account gets: paying or in a free trial, and whether it is set to end. */
const kindOf = (row: Pick<Row, 'status' | 'cancel_at_period_end'>): PlanNoticeMail['kind'] =>
  row.status === 'trialing' ? (row.cancel_at_period_end ? 'trial-ending' : 'trial') : (row.cancel_at_period_end ? 'paying-ending' : 'paying')

/**
 * The accounts on one of the plans sold before the modules. `told`: false for the ones that have not had the notice
 * yet (every one of them, before the database can remember it), true for the ones that have.
 */
async function oldPlanRows(told: boolean): Promise<Row[]> {
  if (told && !SWITCH_IN_DATABASE) return []
  let query = useAdminSupabase().from('subscriptions').select(COLUMNS).eq('billing_model', 'plan').in('status', ['trialing', 'active', 'past_due'])
  if (SWITCH_IN_DATABASE) query = told ? query.not('switch_notice_at', 'is', null) : query.is('switch_notice_at', null)
  // With real payments on, only customers who pay through Stripe: the test accounts of the simulated provider that
  // share the database are not customers.
  if (stripeEnabled()) query = query.eq('provider', 'stripe')
  const { data, error } = await query.order('user_id').limit(PER_RUN)
  if (error) throw new Error(`plan notices: ${error.message}`)
  return ((data ?? []) as unknown as Row[]).filter(row => isPlanId(row.plan))
}

const SWITCH_COLUMNS = 'id, user_id, agreed_email, agreed_at, from_plan, from_cycle, to_modules, to_cycle, trial, charge_cents, refund_cents, status, charged_cents, refunded_cents, error' as const

/**
 * What the admin area shows about the switch offer: whether the notice can be sent, how many accounts would get
 * which paragraph, how many have had it, and every switch so far (newest first). Sends nothing.
 */
export async function planSwitchBoard(): Promise<AdminSwitchBoard> {
  const [due, told, switches, announcement] = await Promise.all([oldPlanRows(false), oldPlanRows(true), switchRows(), announcementBoard()])
  const count: AdminSwitchBoard['due'] = { 'paying': 0, 'trial': 0, 'paying-ending': 0, 'trial-ending': 0 }
  for (const row of due) count[kindOf(row)]++
  const waiting = await waitingRows(Date.now())
  return {
    blocker: planNoticeBlocker(), due: count, notified: told.length, deadline: switchDeadline(noticeMoment(Date.now(), MODULE_RELEASE_DAY))!, switches,
    announcement, noticeFrom: PLAN_NOTICE_FROM,
    // Who is due one today cannot be said before the database remembers who has had which.
    followUps: { blocker: switchReminderBlocker(), waiting: waiting.length, dueNow: SWITCH_REMINDERS_IN_DATABASE ? waiting.filter(row => switchReminderDue(row)).length : 0 }
  }
}

async function switchRows(): Promise<AdminSwitchRow[]> {
  if (!SWITCH_IN_DATABASE) return []
  const { data, error } = await useAdminSupabase().from('plan_switches').select(SWITCH_COLUMNS).order('agreed_at', { ascending: false }).limit(200)
  if (error) throw new Error(`plan switches: ${error.message}`)
  return (data ?? []).map((s) => {
    return {
      id: s.id, accountId: s.user_id, email: s.agreed_email, agreedAt: s.agreed_at,
      from: `${isPlanId(s.from_plan) ? PLANS[s.from_plan].name : s.from_plan} ${s.from_cycle}`,
      to: `${pickName(cleanPick(s.to_modules)) || 'Unknown'} ${s.to_cycle}`,
      trial: s.trial === true, chargeCents: s.charge_cents ?? 0, refundCents: s.refund_cents ?? 0,
      chargedCents: s.charged_cents, refundedCents: s.refunded_cents ?? 0, error: s.error,
      // A switch takes seconds. One still open after ten minutes stopped halfway, and a person has to look at it.
      status: s.status === 'started' && Date.now() - new Date(s.agreed_at).getTime() > 10 * 60_000 ? 'stuck' : s.status
    }
  })
}

/** Why the notice cannot be sent yet, or null when it can. Said to staff, in plain English. */
export function planNoticeBlocker(): string | null {
  if (!SWITCH_IN_DATABASE) return 'The database change for the switch offer is not applied yet.'
  if (!MODULE_PLANS_RELEASED) return 'The new plans are not released on the live website yet, so the link in the email would not work. Release them first.'
  if (!jobSiteUrl()) return 'NUXT_SITE_URL is missing, so the email would have no link to the switch page.'
  return null
}

/**
 * Sends the notice to every account that is due it. An account is marked in the same step that takes it, and only
 * while nobody else has marked it, so two runs that overlap cannot both send. If the email then cannot be sent the
 * mark is taken off again, and the next run sends it.
 *
 * `dryRun` sends and marks nothing: it lists who would get the email and which paragraph. It works before the
 * release too (and before the database change: every account on an old plan is then due).
 */
export async function runPlanNotices(opts: { dryRun?: boolean } = {}): Promise<PlanNoticesResult> {
  const dryRun = opts.dryRun === true
  const now = Date.now()
  // The notice is the notice of the release day, also when it goes out a minute before that day begins in Hong Kong:
  // the day it names, and the 30 days to switch, are counted from the release day (see noticeMoment).
  const noticeAt = noticeMoment(now, MODULE_RELEASE_DAY)
  const deadlineAt = switchDeadline(noticeAt)!
  const result: PlanNoticesResult = { dryRun, due: 0, sent: 0, failed: 0, deadline: deadlineAt, emails: [] }
  if (!dryRun) {
    const blocker = planNoticeBlocker()
    if (blocker) throw createError({ statusCode: 409, message: blocker })
  }
  const due = await oldPlanRows(false)
  result.due = due.length
  const base = jobSiteUrl() ?? ''

  for (const row of due) {
    try {
      if (!dryRun && !await claim(row.user_id, noticeAt)) continue
      try {
        const [{ to, name }, language] = await Promise.all([
          receiptRecipient(row.user_id, await stripeEmailOf(row)),
          getUiLanguage(undefined, row.user_id).catch(() => null)
        ])
        const mail = await noticeFor(row, { to, name }, language, now, deadlineAt, `${base}/app/switch`, noticeAt)
        result.emails.push({ to, plan: mail.planName, kind: mail.kind, language: language ?? 'en' })
        if (dryRun) continue
        await sendPlanNoticeEmail(undefined, mail, language)
        result.sent++
      } catch (err) {
        if (!dryRun) await unclaim(row.user_id)
        throw err
      }
    } catch (err) {
      result.failed++
      console.error('[billing] plan notice', row.user_id, (err as Error).message)
    }
  }
  return result
}

/** What one account's notice says: its plan, the paragraph that fits it, and the dates and prices written its way. */
async function noticeFor(row: Row, who: { to: string; name: string | null }, language: UiLanguageCode | null, now: number, deadlineAt: string, switchUrl: string, noticeAt: string | number = now): Promise<PlanNoticeMail> {
  const tag = uiLanguageTag(language)
  const day = (at: string | number, timeZone?: string) => new Date(at).toLocaleDateString(tag, { day: 'numeric', month: 'short', year: 'numeric', timeZone })
  const plan = row.plan as PlanId
  const cycle: BillingCycle = row.billing_cycle === 'yearly' ? 'yearly' : 'monthly'
  const trial = row.status === 'trialing'
  const ends = (trial ? row.trial_end : null) ?? row.current_period_end ?? new Date(now).toISOString()
  // What the old plan's first payment comes to, for a trial: with its discount code, when it has one.
  const discount = trial ? await accountDiscount(row.discount_code_id, row.discount_ends_at, ends) : null
  return {
    ...who, planName: PLANS[plan].name, switchUrl,
    kind: kindOf(row),
    // The day the notice is of: the release day for the notice itself (and for the announcement before it), the day
    // written on the account for a follow-up. A date, the same one everywhere, like the last day.
    startDate: day(noticeAt, 'UTC'),
    // The last day is a date, the same one everywhere (see switchDeadline).
    deadline: day(deadlineAt, 'UTC'),
    endDate: day(ends),
    amount: formatUsd(chargeCentsWith(chargeAmount(plan, cycle) * 100, cycle, discount, ends) / 100, tag, { cents: true }),
    scanPrice: fromPrice('scan', tag), contentPrice: fromPrice('content', tag),
    priceList: priceListIn(tag),
    announced: !!row.switch_announced_at
  }
}

/** "from US$12 a month": the smallest size, as the public pages quote it (the price per month when paid yearly). */
const fromPrice = (module: 'scan' | 'content', tag: string) => formatUsd(Math.min(...Object.values(MODULES[module].yearly)), tag)

/** The plans on sale, each size with its price per month, read from the price list the website sells from. */
const priceListIn = (tag: string): PlanPriceList => MODULES_ON_SALE.map(id => ({
  name: MODULES[id].name, tagline: MODULES[id].tagline,
  sizes: (Object.keys(PLANS) as PlanId[]).map(size => ({ name: PLANS[size].name, monthly: formatUsd(MODULES[id].monthly[size], tag), yearly: formatUsd(MODULES[id].yearly[size], tag) }))
}))

/** Marks the account as told. False when another run got there first. */
async function claim(accountId: string, at: string): Promise<boolean> {
  const { data, error } = await useAdminSupabase().from('subscriptions').update({ switch_notice_at: at })
    .eq('user_id', accountId).eq('billing_model', 'plan').is('switch_notice_at', null).select('user_id')
  if (error) throw new Error(`claim plan notice: ${error.message}`)
  return data.length > 0
}

/** Takes the mark off again, after an email that could not be sent. */
async function unclaim(accountId: string): Promise<void> {
  const { error } = await useAdminSupabase().from('subscriptions').update({ switch_notice_at: null }).eq('user_id', accountId)
  if (error) console.error('[billing] plan notice mark', accountId, error.message)
}

// ---------- The early announcement, and the emails of the release day that go out by themselves ----------
//
// Decided by the owner on 30 December 2026 (when each goes out is in shared/utils/planSwitch.ts, planMailDue; the
// timed job is server/tasks/billing/planMail.ts):
//
// - Before the release, everybody is told once what happens on the day the new plans start. A customer on an old
//   plan gets the announcement with the paragraph that fits them (sendPlanAnnouncementEmail). Everybody else with a
//   login gets the same news without that paragraph (sendPlanNewsEmail): no plan and no trial, never had one or it
//   ended. A customer whose plan or trial is set to end before the release day gets that one too: "you can switch
//   from 1 January" would not be true for them. Someone who joins before the release gets theirs within minutes.
// - On the release day the customers on an old plan get the notice with the link (runPlanNotices, above), and
//   everybody who had the announcement and has no plan gets a short email with a button to the price cards
//   (sendPlanNewsLiveEmail).
//
// Who "everybody else" is: the logins a broadcast goes to (the database's own `broadcast_audience`: a confirmed
// address, an account that is not suspended, not unsubscribed, no bounce, no spam complaint), and of those the ones
// that own an account. A customer's announcement is about the plan they pay for, so it goes out whatever they chose
// about news.
//
// Nobody gets an email twice: the account is marked in the same step that takes it (`switch_announced_at` for the
// announcement; `switch_notice_at` for the emails of the release day), and the mark is taken off again when the
// email could not be sent.

const RUNNING: readonly string[] = ['trialing', 'active', 'past_due']
/** The mail service takes two emails a second: a pause after each one keeps a run under that. */
const PAUSE_MS = 600
/** A run stops taking new accounts after this long. The job runs every minute, so the next run goes on. */
const RUN_MS = 45_000
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
const chunks = <T>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))

/** One run: see AdminPlanAnnouncements in shared/types/admin.ts. */
export type PlanAnnouncementsResult = AdminPlanAnnouncements

/** A `subscriptions` row as the announcement reads it. */
interface AnnounceRow extends Row { billing_model: string | null; switch_notice_at?: string | null }

/** Someone with a login and no plan, as an email to them needs it. */
interface Reader { userId: string; to: string; name: string | null; language: UiLanguageCode | null; unsubscribeUrl: string | null }

/** Why the announcement is not going out, or null when it is. Said to staff, in plain English. */
export function planAnnouncementBlocker(now = Date.now()): string | null {
  if (!SWITCH_ANNOUNCEMENT_IN_DATABASE) return 'The database change for the early announcement is not applied yet.'
  if (MODULE_PLANS_RELEASED) return 'The new plans are released: the early announcement is over.'
  if (now < new Date(PLAN_ANNOUNCEMENT_FROM).getTime()) return 'It is not time yet: the early announcement goes out from 18:00 on 30 December 2026 (Hong Kong).'
  if (!planMailDue(now, MODULE_PLANS_RELEASED, MODULE_RELEASE_DAY).announce) return 'The day the new plans start has begun: the early announcement is over.'
  if (!jobSiteUrl()) return 'NUXT_SITE_URL is missing, so the emails would have no unsubscribe link.'
  return null
}

/** Why the short email with the button to the price cards is not going out, or null when it is. */
export function planNewsLiveBlocker(now = Date.now()): string | null {
  if (!SWITCH_ANNOUNCEMENT_IN_DATABASE) return 'The database change for the early announcement is not applied yet.'
  const blocker = planNoticeBlocker()
  if (blocker) return blocker
  if (!planMailDue(now, MODULE_PLANS_RELEASED, MODULE_RELEASE_DAY).notice) return 'It is not time: the emails of the release day go out from 23:59 on 31 December 2026 (Hong Kong), for three days.'
  return null
}

/** True for a customer on an old plan, as the notice counts them (see oldPlanRows). */
const onOldPlan = (row: AnnounceRow) =>
  RUNNING.includes(row.status) && row.billing_model === 'plan' && isPlanId(row.plan) && (!stripeEnabled() || row.provider === 'stripe')
/** The plan or the trial is set to end before the release day begins in Hong Kong. */
const endsBeforeRelease = (row: AnnounceRow) => {
  const ends = (row.status === 'trialing' ? row.trial_end : null) ?? row.current_period_end
  return row.cancel_at_period_end && !!ends && new Date(ends).getTime() < new Date(`${MODULE_RELEASE_DAY}T00:00:00+08:00`).getTime()
}

/**
 * The accounts that have not had the announcement, in the two groups it is written for: `customers` (on an old
 * plan that is still running on the release day) and `others` (no running plan, or one that ends before that day).
 * An account on the new plans already, or with a plan that is not paid through Stripe, is in neither.
 */
async function unannounced(): Promise<{ customers: AnnounceRow[]; others: AnnounceRow[] }> {
  const { data, error } = await useAdminSupabase().from('subscriptions').select(`${COLUMNS}, billing_model`)
    .is('switch_announced_at', null).order('user_id').limit(PER_RUN * 4)
  if (error) throw new Error(`plan announcements: ${error.message}`)
  const rows = (data ?? []) as unknown as AnnounceRow[]
  return {
    customers: rows.filter(row => onOldPlan(row) && !endsBeforeRelease(row)),
    others: rows.filter(row => !RUNNING.includes(row.status) || (onOldPlan(row) && endsBeforeRelease(row)))
  }
}

/**
 * The people behind these accounts that may be sent news, each with their address, name, language and their own
 * unsubscribe link. An account whose owner is not among the logins a broadcast goes to is left out.
 */
async function readersOf(accountIds: string[], site: string): Promise<Reader[]> {
  if (!accountIds.length) return []
  const db = useAdminSupabase()
  const { data: audience, error } = await db.rpc('broadcast_audience')
  if (error) throw new Error(`broadcast_audience: ${error.message}`)
  const wanted = new Set(accountIds)
  const people = ((audience ?? []) as { user_id: string; email: string; ui_language: string | null }[]).filter(p => wanted.has(p.user_id))
  const names = new Map<string, string | null>()
  const tokens = new Map<string, string>()
  for (const ids of chunks(people.map(p => p.user_id), 60)) {
    const [{ data: profiles, error: noNames }, { data: links, error: noLinks }] = await Promise.all([
      db.from('profiles').select('id, full_name').in('id', ids),
      // The newest broadcast email a person was sent carries their unsubscribe secret: the same link works here.
      db.from('email_broadcast_recipients').select('user_id, token, sent_at').in('user_id', ids).eq('status', 'sent').order('sent_at', { ascending: false })
    ])
    if (noNames) throw new Error(`profiles: ${noNames.message}`)
    if (noLinks) throw new Error(`email_broadcast_recipients: ${noLinks.message}`)
    for (const p of (profiles ?? []) as { id: string; full_name: string | null }[]) names.set(p.id, p.full_name?.trim() || null)
    for (const l of (links ?? []) as { user_id: string | null; token: string }[]) if (l.user_id && !tokens.has(l.user_id)) tokens.set(l.user_id, l.token)
  }
  return people.map((p) => {
    const token = tokens.get(p.user_id)
    return { userId: p.user_id, to: p.email, name: names.get(p.user_id) ?? null, language: normalizeUiLanguage(p.ui_language), unsubscribeUrl: token ? broadcastUnsubscribeUrl(site, token) : null }
  })
}

/** What the two emails to someone without a plan say, written their way. */
function newsFor(reader: Reader, site: string): PlanNewsMail {
  const tag = uiLanguageTag(reader.language)
  return {
    to: reader.to, name: reader.name,
    startDate: new Date(`${MODULE_RELEASE_DAY}T00:00:00Z`).toLocaleDateString(tag, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
    scanPrice: fromPrice('scan', tag), contentPrice: fromPrice('content', tag), priceList: priceListIn(tag),
    pricingUrl: `${site}${reader.language ? pathInLanguage('/pricing', reader.language) : '/pricing'}`,
    unsubscribeUrl: reader.unsubscribeUrl
  }
}

/** Marks the account as announced to. False when another run got there first. */
async function claimAnnounced(accountId: string, at: string): Promise<boolean> {
  const { data, error } = await useAdminSupabase().from('subscriptions').update({ switch_announced_at: at })
    .eq('user_id', accountId).is('switch_announced_at', null).select('user_id')
  if (error) throw new Error(`claim plan announcement: ${error.message}`)
  return data.length > 0
}
/** Takes the mark off again, after an email that could not be sent. */
async function unclaimAnnounced(accountId: string, at: string): Promise<void> {
  const { error } = await useAdminSupabase().from('subscriptions').update({ switch_announced_at: null }).eq('user_id', accountId).eq('switch_announced_at', at)
  if (error) console.error('[billing] plan announcement mark', accountId, error.message)
}

/**
 * Sends the early announcement to everybody who has not had it. `dryRun` sends and marks nothing: it lists who would
 * get which email, also before it is time. A real run stops after RUN_MS and says how many are `left`: the job runs
 * every minute and goes on.
 */
export async function runPlanAnnouncements(opts: { dryRun?: boolean } = {}): Promise<PlanAnnouncementsResult> {
  const dryRun = opts.dryRun === true
  const now = Date.now()
  const result: PlanAnnouncementsResult = { dryRun, skipped: planAnnouncementBlocker(now), customers: 0, others: 0, sent: 0, failed: 0, left: 0, emails: [] }
  // Without the column nothing says who has had it: not even a list can be made.
  if (!SWITCH_ANNOUNCEMENT_IN_DATABASE || (!dryRun && result.skipped)) return result
  const site = jobSiteUrl() ?? ''
  const due = await unannounced()
  const readers = await readersOf(due.others.map(row => row.user_id), site)
  result.customers = due.customers.length
  result.others = readers.length
  const at = new Date(now).toISOString()
  const releaseAt = `${MODULE_RELEASE_DAY}T00:00:00Z`
  const deadlineAt = switchDeadline(releaseAt)!
  const outOfTime = () => !dryRun && Date.now() - now > RUN_MS

  /** One account: marked, written to, and unmarked again when the email could not be sent. */
  const one = async (accountId: string, send: () => Promise<PlanAnnouncementsResult['emails'][number] | null>) => {
    if (outOfTime()) { result.left++; return }
    try {
      if (!dryRun && !await claimAnnounced(accountId, at)) return
      try {
        const line = await send()
        if (line) result.emails.push(line)
        if (dryRun) return
        result.sent++
        await wait(PAUSE_MS)
      } catch (err) {
        if (!dryRun) await unclaimAnnounced(accountId, at)
        throw err
      }
    } catch (err) {
      result.failed++
      console.error('[billing] plan announcement', accountId, (err as Error).message)
    }
  }

  for (const row of due.customers) {
    await one(row.user_id, async () => {
      const [{ to, name }, language] = await Promise.all([
        receiptRecipient(row.user_id, await stripeEmailOf(row)),
        getUiLanguage(undefined, row.user_id).catch(() => null)
      ])
      const mail = await noticeFor(row, { to, name }, language, now, deadlineAt, `${site}/app/switch`, releaseAt)
      if (!dryRun) await sendPlanAnnouncementEmail(undefined, mail, language)
      return { to, plan: mail.planName, kind: mail.kind, language: language ?? 'en' }
    })
  }
  for (const reader of readers) {
    await one(reader.userId, async () => {
      if (!dryRun) await sendPlanNewsEmail(undefined, newsFor(reader, site), reader.language)
      return { to: reader.to, plan: null, kind: 'no-plan', language: reader.language ?? 'en' }
    })
  }
  return result
}

/**
 * The short email with the button to the price cards, on the release day: to everybody who had the announcement and
 * has no running plan when it goes out (they never had one, or it has ended since). Marked in `switch_notice_at`,
 * which for an account without an old plan means nothing else. `dryRun` sends and marks nothing.
 */
export async function runPlanNewsLive(opts: { dryRun?: boolean } = {}): Promise<PlanAnnouncementsResult> {
  const dryRun = opts.dryRun === true
  const now = Date.now()
  const result: PlanAnnouncementsResult = { dryRun, skipped: planNewsLiveBlocker(now), customers: 0, others: 0, sent: 0, failed: 0, left: 0, emails: [] }
  if (!SWITCH_ANNOUNCEMENT_IN_DATABASE || !SWITCH_IN_DATABASE || (!dryRun && result.skipped)) return result
  const site = jobSiteUrl() ?? ''
  const db = useAdminSupabase()
  const { data, error } = await db.from('subscriptions').select('user_id, status')
    .not('switch_announced_at', 'is', null).is('switch_notice_at', null).order('user_id').limit(PER_RUN * 4)
  if (error) throw new Error(`plan news: ${error.message}`)
  const rows = ((data ?? []) as { user_id: string; status: string }[]).filter(row => !RUNNING.includes(row.status))
  const readers = await readersOf(rows.map(row => row.user_id), site)
  result.others = readers.length
  const at = noticeMoment(now, MODULE_RELEASE_DAY)

  for (const reader of readers) {
    if (!dryRun && Date.now() - now > RUN_MS) { result.left++; continue }
    try {
      if (!dryRun) {
        // Only while the account still has no running plan: someone who started one a moment ago is a customer now.
        const { data: taken, error: failed } = await db.from('subscriptions').update({ switch_notice_at: at })
          .eq('user_id', reader.userId).is('switch_notice_at', null).not('status', 'in', `(${RUNNING.join(',')})`).select('user_id')
        if (failed) throw new Error(`claim plan news: ${failed.message}`)
        if (!taken.length) continue
      }
      try {
        result.emails.push({ to: reader.to, plan: null, kind: 'no-plan', language: reader.language ?? 'en' })
        if (dryRun) continue
        await sendPlanNewsLiveEmail(undefined, newsFor(reader, site), reader.language)
        result.sent++
        await wait(PAUSE_MS)
      } catch (err) {
        if (!dryRun) {
          const { error: kept } = await db.from('subscriptions').update({ switch_notice_at: null }).eq('user_id', reader.userId).eq('switch_notice_at', at)
          if (kept) console.error('[billing] plan news mark', reader.userId, kept.message)
        }
        throw err
      }
    } catch (err) {
      result.failed++
      console.error('[billing] plan news', reader.userId, (err as Error).message)
    }
  }
  return result
}

/** What the admin area shows about the early announcement: whether it is going out, who is still due, how many had it. */
async function announcementBoard(): Promise<AdminSwitchBoard['announcement']> {
  const blocker = planAnnouncementBlocker()
  const empty = { blocker, from: PLAN_ANNOUNCEMENT_FROM, customersDue: 0, othersDue: 0, sent: 0 }
  if (!SWITCH_ANNOUNCEMENT_IN_DATABASE) return empty
  const [due, had] = await Promise.all([
    unannounced(),
    useAdminSupabase().from('subscriptions').select('user_id', { count: 'exact', head: true }).not('switch_announced_at', 'is', null)
  ])
  if (had.error) throw new Error(`plan announcements: ${had.error.message}`)
  const readers = await readersOf(due.others.map(row => row.user_id), jobSiteUrl() ?? '')
  return { ...empty, customersDue: due.customers.length, othersDue: readers.length, sent: had.count ?? 0 }
}

// ---------- The follow-ups ----------
//
// Decided by the owner on 29 December 2026: "if we do not receive any action from the customer, we send a follow up
// email every 7 days. until the last day we will send a very last email to remind the user to act." Which one is due
// when is in shared/utils/planSwitch.ts (switchReminderDue). A timed job runs this a few times a day
// (server/tasks/billing/switchRemind.ts).
//
// Who has acted, and is left alone: an account that switched (it is no longer on an old plan), one whose plan has
// ended, and one whose plan is set to end (the customer has decided to leave, and the notice already told them
// that a switch keeps the account running).

const DAY = 86400_000

/** An account that has had the notice. */
interface ToldRow extends Row {
  switch_notice_at: string
  /** When its newest follow-up went out. Not read until the database has the column. */
  switch_reminded_at?: string | null
}

/** One run: see AdminSwitchReminders in shared/types/admin.ts. */
export type SwitchRemindersResult = AdminSwitchReminders

/**
 * The accounts that have had the notice, are still on their old plan with no end set, and can still switch: the
 * ones the follow-ups are for.
 */
async function waitingRows(now: number): Promise<ToldRow[]> {
  if (!SWITCH_IN_DATABASE) return []
  let query = useAdminSupabase().from('subscriptions').select(`${COLUMNS}, switch_notice_at${SWITCH_REMINDED_COLUMN}`)
    .eq('billing_model', 'plan').in('status', ['trialing', 'active', 'past_due']).eq('cancel_at_period_end', false)
    // A notice older than this has no day of its offer left.
    .gte('switch_notice_at', new Date(now - (SWITCH_OFFER_DAYS + 2) * DAY).toISOString())
  if (stripeEnabled()) query = query.eq('provider', 'stripe')
  const { data, error } = await query.order('user_id').limit(PER_RUN)
  if (error) throw new Error(`switch reminders: ${error.message}`)
  return ((data ?? []) as unknown as ToldRow[]).filter(row => isPlanId(row.plan) && switchOfferState(row, true, now) === 'open')
}

/** Why no follow-up can be sent yet, or null when they can. Said to staff, in plain English. */
export function switchReminderBlocker(): string | null {
  if (!SWITCH_REMINDERS_IN_DATABASE) return 'The database change for the follow-up emails is not applied yet.'
  return planNoticeBlocker()
}

/**
 * Sends the follow-up to every account that is due one right now. An account is marked in the same step that takes
 * it, and only while its mark is still the one that was read, so two runs that overlap cannot both send. If the
 * email then cannot be sent the mark is put back as it was, and the next run tries again.
 *
 * `dryRun` sends and marks nothing: it lists who would get which follow-up.
 */
export async function runSwitchReminders(opts: { dryRun?: boolean } = {}): Promise<SwitchRemindersResult> {
  const dryRun = opts.dryRun === true
  const now = Date.now()
  const result: SwitchRemindersResult = { dryRun, skipped: switchReminderBlocker(), waiting: 0, due: 0, sent: 0, failed: 0, emails: [] }
  // Without the column nothing says who has already had which follow-up: not even a list can be made.
  if (!SWITCH_REMINDERS_IN_DATABASE || (!dryRun && result.skipped)) return result
  const waiting = await waitingRows(now)
  result.waiting = waiting.length
  const due = waiting.flatMap((row) => {
    const reminder = switchReminderDue(row, now)
    return reminder ? [{ row, reminder }] : []
  })
  result.due = due.length
  const base = jobSiteUrl() ?? ''
  const at = new Date(now).toISOString()

  for (const { row, reminder } of due) {
    try {
      if (!dryRun && !await claimReminder(row, at)) continue
      try {
        const [{ to, name }, language] = await Promise.all([
          receiptRecipient(row.user_id, await stripeEmailOf(row)),
          getUiLanguage(undefined, row.user_id).catch(() => null)
        ])
        const deadlineAt = switchDeadline(row.switch_notice_at)!
        const mail = await noticeFor(row, { to, name }, language, now, deadlineAt, `${base}/app/switch`, row.switch_notice_at)
        result.emails.push({ to, plan: mail.planName, kind: mail.kind, language: language ?? 'en', day: reminder.day, last: reminder.last, deadline: deadlineAt })
        if (dryRun) continue
        await sendPlanReminderEmail(undefined, { ...mail, last: reminder.last }, language)
        result.sent++
      } catch (err) {
        if (!dryRun) await unclaimReminder(row, at)
        throw err
      }
    } catch (err) {
      result.failed++
      console.error('[billing] switch reminder', row.user_id, (err as Error).message)
    }
  }
  return result
}

/**
 * Marks the account as written to now. False when another run got there first, or when the account acted meanwhile
 * (it switched, or its plan was set to end).
 */
async function claimReminder(row: ToldRow, at: string): Promise<boolean> {
  const update = useAdminSupabase().from('subscriptions').update({ switch_reminded_at: at })
    .eq('user_id', row.user_id).eq('billing_model', 'plan').eq('cancel_at_period_end', false).eq('switch_notice_at', row.switch_notice_at)
  const { data, error } = await (row.switch_reminded_at ? update.eq('switch_reminded_at', row.switch_reminded_at) : update.is('switch_reminded_at', null)).select('user_id')
  if (error) throw new Error(`claim switch reminder: ${error.message}`)
  return data.length > 0
}

/** Puts the mark back as it was, after an email that could not be sent. */
async function unclaimReminder(row: ToldRow, at: string): Promise<void> {
  const { error } = await useAdminSupabase().from('subscriptions').update({ switch_reminded_at: row.switch_reminded_at ?? null })
    .eq('user_id', row.user_id).eq('switch_reminded_at', at)
  if (error) console.error('[billing] switch reminder mark', row.user_id, error.message)
}
