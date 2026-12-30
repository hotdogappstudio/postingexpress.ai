import type { User } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import type { Workspace } from '../utils/workspace'
import type { z } from 'zod'
import { articleLanguageCode } from '../../shared/utils/articleLanguage'
import { isModuleAccount } from '../../shared/utils/entitlements'
import { comingPick } from '../../shared/utils/modules'
import { coverOpensOn } from '../../shared/utils/planCover'
import { switchDeadline, switchOfferState } from '../../shared/utils/planSwitch'
import { scanRoutineOpen } from '../utils/routineOpen'
import { COVER_CHANGED_COLUMNS, COVER_IN_DATABASE, MODULE_BILLING_COLUMNS, SWITCH_IN_DATABASE, SWITCH_NOTICE_COLUMN, standingOf } from '../utils/standing'
import { modulesBuyable } from './billing/picks'
import { coverView } from './cover.service'
import { accountDiscount } from './discounts.service'
import { listSites } from './sites.service'
import { countSeats } from './team.service'

function nameFromEmail(email: string) {
  const first = email.split('@')[0]!.split(/[._\-+0-9]/).find(Boolean) || 'there'
  return first.charAt(0).toUpperCase() + first.slice(1)
}

// `switch_notice_at` (when the notice about the new plans went out) is read once the database has it.
const SUB_COLUMNS = `plan, status, billing_cycle, current_period_end, trial_end, grace_until, cancel_at_period_end, card_brand, card_last4, discount_code_id, discount_ends_at, pending_plan, pending_from${MODULE_BILLING_COLUMNS}${SWITCH_NOTICE_COLUMN}${COVER_CHANGED_COLUMNS}` as const

/**
 * The plan and billing state belong to the account (its owner's `subscriptions` row);
 * the name and email are the logged-in person's own.
 */
export async function getAccount(event: H3Event, ws: Workspace): Promise<Account> {
  const db = useServerSupabase(event)
  const [profile, sub] = await Promise.all([
    db.from('profiles').select('full_name').eq('id', ws.user.id).maybeSingle(),
    db.from('subscriptions').select(SUB_COLUMNS).eq('user_id', ws.accountId).maybeSingle()
  ])
  if (profile.error) dbError(profile.error, 'load profile')
  if (sub.error) dbError(sub.error, 'load subscription')

  const s = sub.data
  const standing = standingOf(s)
  const { access, graceEndsAt } = standing
  const plan = standing.account
  const email = ws.user.email ?? ''
  const unlimited = await isUnlimitedAccount(ws.accountId, event)
  // Only a running plan has a discount to show, and only while its next payment still gets it. The codes themselves
  // are server-only, so this is read with the server's own access.
  const discount = s?.discount_code_id && (access === 'full' || access === 'grace')
    ? await accountDiscount(s.discount_code_id, s.discount_ends_at, s.current_period_end)
    : null
  return {
    id: ws.accountId,
    email,
    name: profile.data?.full_name || nameFromEmail(email),
    plan,
    planName: PLANS[plan].name,
    modules: { scan: standing.scan, content: standing.content, social: standing.social },
    billingModel: isModuleAccount(s) ? 'modules' : 'plan',
    pendingModules: access === 'full' && isModuleAccount(s) ? comingPick(s) : null,
    status: s?.status ?? 'free',
    access,
    billingCycle: s?.billing_cycle ?? 'monthly',
    periodEnd: s?.current_period_end ?? ws.user.created_at,
    trialEnd: s?.trial_end ?? null,
    graceEndsAt,
    cancelAtPeriodEnd: !!s?.cancel_at_period_end,
    pendingPlan: access === 'full' && !isModuleAccount(s) ? comingPlan(s) : null,
    switchOffer: SWITCH_IN_DATABASE ? switchOfferState(s, modulesBuyable()) : 'none',
    switchDeadline: SWITCH_IN_DATABASE ? switchDeadline(s?.switch_notice_at) : null,
    card: s?.card_brand ? { brand: s.card_brand, last4: s.card_last4 ?? '' } : null,
    discount,
    billingProvider: useRuntimeConfig(event).billingProvider === 'stripe' ? 'stripe' : 'simulated',
    siteLimit: unlimited ? UNLIMITED : PLANS[plan].siteLimit,
    seatLimit: unlimited ? UNLIMITED : PLANS[plan].seatLimit,
    // A covered website can be taken off a plan once in each allowance month, once the database remembers when.
    coverOpensOn: COVER_IN_DATABASE && isModuleAccount(s) && !unlimited
      ? { scan: coverOpensOn(s?.scan_sites_changed_at), content: coverOpensOn(s?.content_sites_changed_at) }
      : null,
    earlyTabs: await isEarlyTabsAccount(ws.accountId, event)
  }
}

export async function getMe(event: H3Event, user: User): Promise<Me> {
  const ws = await requireWorkspace(event, user)
  const [account, sites, seatsUsed, saved, tourSeen] = await Promise.all([
    getAccount(event, ws), listSites(event, ws.accountId), countSeats(event, ws.accountId), getUiLanguage(event, ws.user.id),
    getTourSeen(event, ws.user.id)
  ])
  // A login with no language yet takes the one this browser is reading the website in (see rememberUiLanguage).
  const uiLanguage = saved ?? await rememberUiLanguage(event, ws.user.id)
  // Websites and people are counted per plan on an account sold in modules (see cover.service.ts). A plan sold
  // before the modules works on every website and for everyone: nothing more is read for it.
  const cover = account.billingModel === 'modules' ? await coverView(event, ws) : null
  return {
    account,
    sites: sites.map(s => ({ ...s, cover: cover?.sites.get(s.id) ?? { scan: true, content: true } })),
    member: { role: ws.role, isOwner: ws.isOwner, permissions: ws.permissions, seats: cover?.seats ?? { scan: true, content: true, social: true } },
    seatsUsed, uiLanguage, hasPassword: hasOwnPassword(user), tourSeen,
    scanRoutineOpen: scanRoutineOpen()
  }
}

// ---------- The first-login tour ----------

/**
 * Whether this person has finished or skipped the dashboard tour (app/components/dash/Tour.vue). It belongs to the
 * login, like the language: it is shown once, whichever device they use first.
 *
 * When we cannot tell (the database did not answer, or the login has no profile row to remember it on), the answer
 * is "seen": a tour that is missed does no harm, one that comes back at every login does.
 */
async function getTourSeen(event: H3Event, userId: string): Promise<boolean> {
  try {
    const { data, error } = await useAdminSupabase(event).from('profiles').select('tour_seen_at').eq('id', userId).maybeSingle()
    if (error) { console.warn('[account] tour', error.message); return true }
    return !data || !!data.tour_seen_at
  } catch (err) {
    console.warn('[account] tour', (err as Error).message)
    return true
  }
}

/** The person finished the tour or skipped it. Only the first time is kept. */
export async function markTourSeen(event: H3Event, userId: string): Promise<void> {
  const { error } = await useAdminSupabase(event).from('profiles')
    .update({ tour_seen_at: new Date().toISOString() }).eq('id', userId).is('tour_seen_at', null)
  if (error) dbError(error, 'save tour')
}

// ---------- The language a person reads the website in ----------

/**
 * The language saved on a login, or null when none is saved yet (or the saved one is no longer offered). Reading it
 * never stops a page: the website then follows the browser, as it does for a visitor.
 */
export async function getUiLanguage(event: H3Event | undefined, userId: string): Promise<UiLanguageCode | null> {
  const { data, error } = await useAdminSupabase(event).from('profiles').select('ui_language').eq('id', userId).maybeSingle()
  if (error) console.warn('[account] language', error.message)
  return normalizeUiLanguage(data?.ui_language)
}

/**
 * The language a new scan report should be written in for this account. Prefer the account owner's saved dashboard
 * language (one company language). If that is not set yet, fall back to the person who started the scan, then to the
 * language of this request (cookie / address), so a Traditional Chinese dashboard is not written in English only because the
 * profile row was still empty.
 */
export async function reportLanguageFor(
  event: H3Event | undefined,
  accountId: string,
  requestedBy?: string | null
): Promise<UiLanguageCode> {
  const owner = await getUiLanguage(event, accountId).catch(() => null)
  if (owner) return owner
  if (requestedBy && requestedBy !== accountId) {
    const seat = await getUiLanguage(event, requestedBy).catch(() => null)
    if (seat) return seat
  }
  if (event) {
    const fromRequest = requestUiLanguage(event)
    if (fromRequest !== UI_LANGUAGE_DEFAULT) return fromRequest
  }
  return UI_LANGUAGE_DEFAULT
}

/** Saves the language a person picked. It is theirs alone: other people on the same team keep their own. */
export async function saveUiLanguage(event: H3Event, userId: string, language: UiLanguageCode): Promise<void> {
  const { error } = await useAdminSupabase(event).from('profiles').update({ ui_language: language }).eq('id', userId)
  if (error) dbError(error, 'save language')
}

/** The staff pages and the requests they make. They are always English and say nothing about a customer's language. */
const isStaffRequest = (event: H3Event) => /^\/(api\/)?(admin|editor|staff)(-login)?(\/|\?|$)/.test(event.path)

/**
 * A login that has no language saved yet takes the one its browser is reading the website in (the cookie that
 * remembers it), the first time the account is loaded after logging in or signing up. From then on our emails are
 * written in it, and the person's other devices follow it. Returns the language it saved, or null when there was
 * nothing to save.
 *
 * It only ever fills in an empty language: one that was picked is never written over (the database is asked to
 * change the row only while it is still empty). If saving fails, the page loads all the same and it is tried again
 * next time.
 */
async function rememberUiLanguage(event: H3Event, userId: string): Promise<UiLanguageCode | null> {
  if (isStaffRequest(event)) return null
  const reading = normalizeUiLanguage(getCookie(event, UI_LANGUAGE_COOKIE))
  if (!reading) return null
  try {
    const { data, error } = await useAdminSupabase(event).from('profiles')
      .update({ ui_language: reading }).eq('id', userId).is('ui_language', null).select('id')
    if (error) console.warn('[account] remember language', error.message)
    return data?.length ? reading : null
  } catch (err) {
    console.warn('[account] remember language', (err as Error).message)
    return null
  }
}

export async function updateAccount(event: H3Event, ws: Workspace, input: UpdateAccountInput): Promise<Account> {
  const { error } = await useServerSupabase(event).from('profiles').update({ full_name: input.name }).eq('id', ws.user.id)
  if (error) dbError(error, 'update profile')
  const { error: seatError } = await useAdminSupabase(event).from('account_members').update({ name: input.name }).eq('user_id', ws.user.id)
  if (seatError) dbError(seatError, 'update seat name')
  return getAccount(event, ws)
}

// ---------- Account settings ----------

// The table also has `require_approval`, from when an account chose how its new websites start. Nothing reads it
// now: every new website starts on "wait for my approval" (see addSite in sites.service.ts).
const SETTINGS_COLUMNS = 'business_name, industry, country, language, timezone, brand_voice, autopilot_default, report_recipients, notifications'

const DEFAULT_SETTINGS: AccountSettings = {
  businessName: '', industry: '', country: '', language: 'en', timezone: 'UTC', brandVoice: '',
  autopilotDefault: true, reportRecipients: [],
  notifications: { scanDone: true, rankingDrops: true, newReviews: true, paymentAlerts: true }
}
type Notifications = AccountSettings['notifications']
/** Only the alerts there are today: a row saved earlier can still hold one that is gone (the weekly report tick box). */
const cleanNotifications = (saved: unknown): Notifications => {
  const s = saved && typeof saved === 'object' ? saved as Record<string, unknown> : {}
  const clean = { ...DEFAULT_SETTINGS.notifications }
  for (const key of Object.keys(clean) as (keyof Notifications)[]) {
    const value = s[key]
    if (typeof value === 'boolean') clean[key] = value
  }
  return clean
}

export async function getSettings(event: H3Event, ws: Workspace): Promise<AccountSettings> {
  const { data, error } = await useAdminSupabase(event).from('account_settings').select(SETTINGS_COLUMNS).eq('account_id', ws.accountId).maybeSingle()
  if (error) dbError(error, 'load settings')
  if (!data) return DEFAULT_SETTINGS
  return {
    businessName: data.business_name, industry: data.industry, country: cleanCountry(data.country), language: articleLanguageCode(data.language), timezone: data.timezone,
    brandVoice: data.brand_voice, autopilotDefault: data.autopilot_default,
    reportRecipients: data.report_recipients, notifications: cleanNotifications(data.notifications)
  }
}

export async function updateSettings(event: H3Event, ws: Workspace, input: z.output<typeof settingsSchema>): Promise<AccountSettings> {
  const { error } = await useAdminSupabase(event).from('account_settings').upsert({
    account_id: ws.accountId, business_name: input.businessName, industry: input.industry, country: input.country,
    language: articleLanguageCode(input.language), timezone: input.timezone, brand_voice: input.brandVoice, autopilot_default: input.autopilotDefault,
    report_recipients: input.reportRecipients, notifications: input.notifications,
    // A time zone picked here is the account's choice from now on: the dashboard no longer fills it in (see
    // fillAccountTimeZone). UTC is what every account starts with, so saving it says nothing.
    ...(input.timezone !== 'UTC' ? { timezone_chosen: true } : {}),
    updated_at: new Date().toISOString()
  })
  if (error) dbError(error, 'save settings')
  return getSettings(event, ws)
}

/**
 * Every account starts on UTC, where "8:00 in the morning" would be the afternoon in Hong Kong. So the first time
 * the owner opens the dashboard, their browser's time zone becomes the account's, and the reports arrive at their
 * 8:00 (see shared/utils/progressReport.ts). It only fills in a time zone nobody chose: one picked in Settings, or
 * filled in before, is never written over (the database is asked to change the row only while none is chosen).
 * Answers 'saved' when it saved the time zone, 'kept' when there is nothing to do (one was chosen already), and
 * 'failed' when the database could not be reached, so the dashboard asks again another time. Never throws.
 */
export async function fillAccountTimeZone(event: H3Event, accountId: string, timezone: string): Promise<'saved' | 'kept' | 'failed'> {
  // Only a time zone this server knows: it is what the reports' clock is read with.
  if (cleanTimeZone(timezone) !== timezone) return 'kept'
  try {
    const db = useAdminSupabase(event)
    const { data, error } = await db.from('account_settings').update({ timezone, timezone_chosen: true, updated_at: new Date().toISOString() })
      .eq('account_id', accountId).eq('timezone_chosen', false).select('account_id')
    if (error) { console.warn('[account] time zone', error.message); return 'failed' }
    if (data.length) return 'saved'
    // No row changed: a time zone was chosen already, or the account has no settings yet. Making the row only works
    // in the second case, since an account has one row (the database answers 23505 in the first).
    const { error: newRowError } = await db.from('account_settings').insert({ account_id: accountId, timezone, timezone_chosen: true })
    if (!newRowError) return 'saved'
    if (newRowError.code === '23505') return 'kept'
    console.warn('[account] time zone', newRowError.message)
    return 'failed'
  } catch (err) {
    console.warn('[account] time zone', (err as Error).message)
    return 'failed'
  }
}

// ---------- The reports a person gets by email ----------

/**
 * The person's own switches for the daily, weekly and monthly report. They belong to their seat: other people on the
 * same team keep their own. If they cannot be read, the page shows all three on, which is what a seat starts with.
 */
export async function getReportSwitches(event: H3Event, ws: Workspace): Promise<ReportSwitches> {
  const { data, error } = await useAdminSupabase(event).from('account_members').select('reports').eq('user_id', ws.user.id).maybeSingle()
  if (error) console.warn('[account] report switches', error.message)
  return cleanReportSwitches(data?.reports)
}

export async function saveReportSwitches(event: H3Event, ws: Workspace, switches: ReportSwitches): Promise<ReportSwitches> {
  const { data, error } = await useAdminSupabase(event).from('account_members').update({ reports: switches }).eq('user_id', ws.user.id).select('id')
  if (error) dbError(error, 'save report switches')
  if (!data?.length) throw createError({ statusCode: 404, message: 'We could not find your seat on this account. Please log in again.' })
  return switches
}

/**
 * The first country an owner picks for one of their websites also becomes the account's country in Settings.
 * A country already set there is left alone. Never stops the scan that asked.
 */
export async function fillAccountCountry(accountId: string, country: string) {
  try {
    const db = useAdminSupabase()
    const { data } = await db.from('account_settings').select('country').eq('account_id', accountId).maybeSingle()
    if (isCountry(data?.country)) return
    const { error } = await db.from('account_settings').upsert({ account_id: accountId, country, updated_at: new Date().toISOString() })
    if (error) console.warn('[account] country', error.message)
  } catch (err) {
    console.warn('[account] country', (err as Error).message)
  }
}

export async function listActivity(event: H3Event, ws: Workspace): Promise<ActivityItem[]> {
  const { data, error } = await useAdminSupabase(event).from('audit_log')
    .select('id, actor_email, action, detail, created_at').eq('account_id', ws.accountId).order('created_at', { ascending: false }).limit(100)
  if (error) dbError(error, 'list activity')
  return data.map(r => ({ id: r.id, actor: r.actor_email ?? 'Someone', action: r.action, detail: r.detail, createdAt: r.created_at }))
}

/** Like getMe, but a person whose seat was turned off is signed out and treated as logged out. */
export async function getMeOrSignOut(event: H3Event, user: User): Promise<Me | null> {
  try {
    return await getMe(event, user)
  } catch (err) {
    if ((err as { statusCode?: number }).statusCode !== 403) throw err
    await useServerSupabase(event).auth.signOut()
    event.context.user = null
    return null
  }
}

/** For log in and sign up: if the seat is turned off, end the new session before reporting why. */
export async function getMeOrReject(event: H3Event, user: User): Promise<Me> {
  try {
    return await getMe(event, user)
  } catch (err) {
    await useServerSupabase(event).auth.signOut()
    event.context.user = null
    throw err
  }
}
