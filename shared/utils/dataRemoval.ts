/**
 * The removal of a cancelled account's data after 90 days.
 *
 * The Cancellation Policy promises: "Your account data and reports are kept for 90 days in case you come back, then
 * deleted as described in our Privacy Policy." Decided by the owner on 29 December 2026: the sentence stays and the
 * deletion is built. This file holds the rules and nothing else: who is due, when, and which tables go. It reads no
 * database and removes nothing. The code that does is server/services/dataRemoval.service.ts, and it is switched off
 * (DATA_REMOVAL_ON in server/utils/standing.ts).
 *
 * A removal cannot be undone, and the local website and the live one share one database. So every rule here leans
 * one way: when something is not certain, the account is NOT due and the table is NOT touched.
 */

/** How long the data of an account is kept after its plan or trial ended. */
export const DATA_KEPT_DAYS = 90
/**
 * How long before its data is removed the owner of an account is written to. Decided by the owner on 29 December
 * 2026: "a customer gets an email some days before their data is removed." Nothing is ever removed without that
 * email: see removalStanding.
 */
export const DATA_REMOVAL_WARNING_DAYS = 14
/** How far ahead the admin page lists the accounts that come due. */
export const DATA_REMOVAL_AHEAD_DAYS = 30

/**
 * How much goes. Chosen by the owner, here, and nowhere else.
 *
 *  'work'  The account's working data: websites, scans and reports, articles with their pictures, content readings,
 *          Brand DNA and keywords, brands, social posts, every connection with its keys, the team. The login stays, so the
 *          person can sign in and start again, and so do the plan row and everything the books need.
 *  'all'   The same, and what says who the person is: the name on the profile, the login's email address and
 *          password, the business name, the account picture. The login is EMPTIED, not deleted: the billing history,
 *          the credits bought, the switch agreements and the plan row all hang on the login with "on delete cascade"
 *          and a column that may not be empty, so deleting it would delete the books with it.
 *
 * 'all' has only ever run against the stand-in database of scripts/test-data-removal.mjs. Before it is chosen, the
 * step that empties a login (auth.admin.updateUserById) has to be tried on a login made for that test: a person who
 * signed in with Google keeps a Google identity on the emptied login, which this code cannot take off.
 */
export type DataRemovalLevel = 'work' | 'all'
export const DATA_REMOVAL_LEVEL: DataRemovalLevel = 'work'
const LEVEL_RANK: Record<DataRemovalLevel, number> = { work: 1, all: 2 }

// ---------- When a plan ended ----------
//
// The `subscriptions` row says THAT a plan ended (`status` is 'canceled') but not WHEN: `current_period_end` is the
// end of the period that was paid for, which is the day of the end for a plan that ran out, but lies up to a year
// later for a plan that staff ended at once or that ended over a failed payment; `updated_at` is rewritten by every
// later change. The billing history does say when: every way a plan ends writes one entry at that moment, 'canceled'
// (the plan ran to the end it was set to, or staff ended it: syncSubscription in server/services/billing/fulfil.ts,
// adminCancel in server/services/admin/actions.ts, process_billing_renewals in the database) or 'expired' (the days
// of grace after a failed payment ran out). The admin's own numbers date a cancellation the same way. The history
// is only ever added to, and it is kept at both levels, so the date is there for accounts that ended long ago too.
//
// An entry that was written late (a notice from Stripe that arrived hours after the fact) dates the end late, never
// early: the data is then kept a little longer. An account that reads 'canceled' with no such entry, or with a plan
// that started after it, has no date anybody can trust. It is never due, and the admin page lists it for a person.

/** The entries of the billing history that say a plan ended. */
export const PLAN_END_EVENTS = ['canceled', 'expired'] as const
/** The entries that say a plan or a trial was running: one of these after the end means the account came back. */
export const PLAN_START_EVENTS = ['trial_started', 'subscribed', 'renewed'] as const

export interface PlanEvent { type: string; created_at: string }

const time = (at: string | null | undefined): number | null => {
  const t = at ? Date.parse(at) : NaN
  return Number.isFinite(t) ? t : null
}
const newest = (events: readonly PlanEvent[], types: readonly string[]): number | null =>
  events.reduce<number | null>((best, e) => {
    const t = types.includes(e.type) ? time(e.created_at) : null
    return t !== null && (best === null || t > best) ? t : best
  }, null)

/**
 * The moment the account's plan or trial ended, read from its billing history: its newest 'canceled' or 'expired'
 * entry. Null when there is none, and null when a plan started at or after it (the history and the plan row then
 * disagree, and nothing is guessed). An account that came back and ended again is dated from its newest end.
 */
export function planEndedAt(events: readonly PlanEvent[]): string | null {
  const ended = newest(events, PLAN_END_EVENTS)
  if (ended === null) return null
  const started = newest(events, PLAN_START_EVENTS)
  if (started !== null && started >= ended) return null
  return new Date(ended).toISOString()
}

// ---------- Counting the days ----------
// By dates, in UTC: the hour of the day plays no part. A plan that ended on 1 October is due on 30 December, at
// whatever hour it ended and whatever hour the job runs.

const DAY = 86_400_000
const utcDay = (at: number) => Math.floor(at / DAY)

/** How many dates (UTC) lie between a moment and now. Null when the moment cannot be read. */
export function daysSince(at: string | null | undefined, now = Date.now()): number | null {
  const t = time(at)
  return t === null ? null : utcDay(now) - utcDay(t)
}

const dayText = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)

/**
 * The 90th date (UTC, 'YYYY-MM-DD') after a plan ended at `endedAt`: the data never goes before it. It may go later:
 * the warning email has to be 14 dates old as well (see `removeOn` in RemovalStanding for the date it really may go).
 */
export function removalDay(endedAt: string | null | undefined): string | null {
  const t = time(endedAt)
  return t === null ? null : dayText(utcDay(t) + DATA_KEPT_DAYS)
}

// ---------- Who is due ----------

/**
 * Why an account is, or is not, due.
 *
 *  due          its plan or trial ended 90 dates or more ago, the warning email went out 14 dates or more ago, and
 *               nothing holds it back
 *  kept-days    ended, fewer than 90 dates ago
 *  not-warned   ended 90 dates or more ago, and no warning email has gone out since that end: never due without it
 *  warned       ended 90 dates or more ago and warned, fewer than 14 dates ago
 *  removed      ended, and its data was already removed after that end (at this level or a fuller one)
 *
 * Never due, whatever the dates say:
 *  no-login     the login could not be read, so nothing says whether it is a staff or a testing account
 *  staff        the login's email address is one of the staff accounts of the admin area
 *  unlimited    a testing account without limits (NUXT_UNLIMITED_EMAILS, server/utils/unlimited.ts)
 *  member       the login sits in another account's team: only an account's own data goes, by its owner's standing
 *  test         real payments are on and the account never paid through Stripe: a test account of the simulated
 *               provider, which shares the database (the plan notices and the trial reminders leave these out too)
 *  no-plan      it never had a plan or a trial. In the code's terms two kinds: a login with no `subscriptions` row
 *               at all (a person who was invited into a team), and a row whose status is 'free' (signed up, perhaps
 *               ran the free scan, never started a trial; the first sign-ups, whose card-less trial was turned into
 *               'free' on 5 December 2026, are among them). The sentence in the policy is about cancelling: these
 *               are another subject and are left alone
 *  running      a trial or a paid plan that runs, one in its days of grace, or one set to end later
 *  not-ended    locked out, but nobody ended the plan: a failed payment whose days of grace are over while Stripe
 *               still tries the card, or a period that ran out without a renewal being written down
 *
 * Held back, though the dates say due (a person has to decide):
 *  no-end-date  the plan row says ended, and the billing history does not say when (see planEndedAt)
 *  suspended    staff locked the account: its data may be needed for a dispute
 *  early-cost   some of its scans or articles were made before the cost records began (`ai_usage`). The admin's
 *               Overview reads the AI cost of those days from the scans and articles themselves, so removing them
 *               would lower a cost number of a past month
 */
export type RemovalReason =
  | 'due' | 'kept-days' | 'not-warned' | 'warned' | 'removed'
  | 'no-login' | 'staff' | 'unlimited' | 'member' | 'test' | 'no-plan' | 'running' | 'not-ended'
  | 'no-end-date' | 'suspended' | 'early-cost'

/** The reasons that hold back an account whose dates say due: the admin page lists these for a person to decide. */
export const HELD_REASONS: readonly RemovalReason[] = ['no-end-date', 'suspended', 'early-cost']

/** What the server knows about one account, read fresh. */
export interface RemovalAccount {
  /** The email address of the account's login. Null when the login could not be read. */
  email: string | null
  /** The account's `subscriptions` row. Null when it has none. */
  row: {
    status: string | null
    current_period_end?: string | null
    grace_until?: string | null
    cancel_at_period_end?: boolean | null
    provider?: string | null
  } | null
  /** The account's billing history: at least its newest end entry and its newest start entry. */
  events: readonly PlanEvent[]
  /** The login's email address is on the list of testing accounts without limits. */
  unlimited: boolean
  /** The login's email address belongs to a staff account. */
  staff: boolean
  /** The login has a seat in another account's team. */
  member: boolean
  /** Staff locked the account. */
  suspended: boolean
  /** Real payments (Stripe) are on. */
  realPayments: boolean
  /** The cost, in dollars, that only the account's own scans and articles hold (made before the cost records began). */
  earlyCostUsd: number
  /** The newest removal written in the admin log for this account, if any. */
  removed: { at: string; level: DataRemovalLevel } | null
  /**
   * The newest warning email written in the admin log for this account ('data.remove_warned'), if any, with the
   * level it was written for: the email says what goes and what stays at that level.
   */
  warned: { at: string; level?: DataRemovalLevel } | null
}

export interface RemovalStanding {
  due: boolean
  reason: RemovalReason
  /** When the plan or trial ended. Null when it did not, or when nothing says when. */
  endedAt: string | null
  /**
   * The first date (UTC, 'YYYY-MM-DD') on which the data may really go: the later of the 90th date after the end and
   * the 14th date after the warning email. While no warning has gone out: the later of the 90th date after the end
   * and the 14th date from today, which is the earliest it could be if the warning went out today.
   */
  removeOn: string | null
  /** Dates left until then: 0 or less once the day has come. */
  daysLeft: number | null
  /** When the warning email went out. Null when none has gone out since the plan ended. */
  warnedAt: string | null
  /**
   * The warning email should go out now: the plan ended, no warning has gone out since, the 90th date is 14 dates
   * away or fewer (or past), and nothing else holds the account back. An account that is left alone, held for a
   * person to decide, or already removed is never warned: an email that announces a removal which does not happen
   * would be untrue.
   */
  warn: boolean
}

const NOT_ENDED: Omit<RemovalStanding, 'reason'> = { due: false, endedAt: null, removeOn: null, daysLeft: null, warnedAt: null, warn: false }
// The same two hours the rest of the server allows a renewal to be written down (server/utils/access.ts).
const RENEWAL_WINDOW_MS = 2 * 3_600_000

/**
 * Whether an account's data is due to be removed at this moment, and why or why not. `level` is the level a removal
 * would run at: an account whose data was already removed at that level after its plan ended is not due again.
 */
export function removalStanding(account: RemovalAccount, now = Date.now(), level: DataRemovalLevel = DATA_REMOVAL_LEVEL): RemovalStanding {
  const not = (reason: RemovalReason): RemovalStanding => ({ ...NOT_ENDED, reason })
  if (!account.email) return not('no-login')
  if (account.staff) return not('staff')
  if (account.unlimited) return not('unlimited')
  if (account.member) return not('member')

  const row = account.row
  const status = row?.status ?? null
  if (!row || !status || status === 'free') return not('no-plan')
  if (account.realPayments && row.provider !== 'stripe') return not('test')
  if (status === 'trialing' || status === 'active') {
    const periodEnd = time(row.current_period_end)
    return not(periodEnd !== null && periodEnd + RENEWAL_WINDOW_MS > now ? 'running' : 'not-ended')
  }
  if (status === 'past_due') {
    const graceEnd = time(row.grace_until)
    return not(graceEnd !== null && graceEnd > now ? 'running' : 'not-ended')
  }
  // Only this one status says a plan ended. Anything else, a status nobody knows included, is never due.
  if (status !== 'canceled') return not('not-ended')

  const endedAt = planEndedAt(account.events)
  if (!endedAt) return not('no-end-date')
  const ended = Date.parse(endedAt)
  const today = utcDay(now)
  /** The 90th date after the end. */
  const keptUntil = utcDay(ended) + DATA_KEPT_DAYS

  // The warning email. Only one that went out after this end counts: a warning from before the account came back
  // and ended again announced another removal, and counts for nothing. One that cannot be read counts for nothing
  // either. And a warning counts only for what it announced: an email written for 'work' said "your login stays",
  // so once the level is raised to 'all' it counts for nothing, and the account is written to again, in the words
  // of 'all', before anything more goes. (A warning for 'all' covers 'work'. One whose level is not written down
  // is taken as 'work', the lesser announcement.)
  const warnedTime = account.warned ? time(account.warned.at) : null
  const warnedFor: DataRemovalLevel = account.warned?.level === 'all' ? 'all' : 'work'
  const warned = warnedTime !== null && warnedTime >= ended && LEVEL_RANK[warnedFor] >= LEVEL_RANK[level] ? warnedTime : null
  /** The first date the data may really go (see `removeOn`). */
  const firstDay = Math.max(keptUntil, (warned !== null ? utcDay(warned) : today) + DATA_REMOVAL_WARNING_DAYS)

  const removedAt = account.removed ? time(account.removed.at) : null
  const removed = removedAt !== null && removedAt >= ended && LEVEL_RANK[account.removed!.level] >= LEVEL_RANK[level]
  // Held accounts are looked at here too: inside the 90 dates the reason reads 'kept-days', and an account that
  // will be held on the 90th date must not be told its data is about to go.
  const held = account.suspended || account.earlyCostUsd > 0
  const warn = warned === null && !removed && !held && keptUntil - today <= DATA_REMOVAL_WARNING_DAYS
  const at = (reason: RemovalReason): RemovalStanding => ({
    due: reason === 'due', reason, endedAt, removeOn: dayText(firstDay), daysLeft: firstDay - today,
    warnedAt: warned === null ? null : new Date(warned).toISOString(), warn
  })

  if (removed) return at('removed')
  if (keptUntil > today) return at('kept-days')
  if (account.suspended) return at('suspended')
  if (account.earlyCostUsd > 0) return at('early-cost')
  // Never due without the warning email, and never before it is 14 dates old.
  if (warned === null) return at('not-warned')
  if (utcDay(warned) + DATA_REMOVAL_WARNING_DAYS > today) return at('warned')
  return at('due')
}

// ---------- What goes and what stays ----------
//
// Every table of the database, with how its rows hang on an account and what the database does to them when their
// parent is deleted. The groups:
//
//  work    removed at 'work' and at 'all'
//  all     touched only at 'all' (emptied, never deleted: see each one)
//  kept    never touched by a removal: the books, the numbers of the admin area, and staff's own records
//  unsure  holds something of the customer and fits neither list. Never touched: each is a question for the owner
//
// A new table must be added here, or scripts/test-data-removal.mjs fails: nobody may forget to decide.

export type TableGroup = 'work' | 'all' | 'kept' | 'unsure'

export interface TableRule {
  table: string
  group: TableGroup
  /** The column that ties a row to the account (`sites.id` and `scans.id` mean: through that parent). */
  by: string
  /** What the database does when the parent (the login, the website, the scan) is deleted. */
  onDelete: 'cascade' | 'set null' | 'no link'
  why: string
}

export const ACCOUNT_TABLES: readonly TableRule[] = [
  // ----- work: the team -----
  // Invitations are deleted. A person who joined had a login made for the team: it is deleted with the seat, as
  // "Remove" on the team page does it (removeMember in server/services/team.service.ts), unless that login does not
  // say it was made for this team, or holds something of its own (a plan row, a review of us, an agreement it
  // gave, a wish not to be emailed): then the seat is only turned off and the login stays.
  // The owner's own seat stays: it is what lets the owner sign in. At 'all' its name and email address are emptied.
  { table: 'account_members', group: 'work', by: 'account_id', onDelete: 'cascade', why: 'team seats and invitations' },

  // ----- work: connections and their keys (removed first, so nothing can be read or published with them) -----
  { table: 'google_connections', group: 'work', by: 'user_id', onDelete: 'cascade', why: 'the Google connection and its refresh token' },
  { table: 'site_connections', group: 'work', by: 'user_id', onDelete: 'cascade', why: 'blog and shop connections with their secrets' },
  { table: 'social_accounts', group: 'work', by: 'user_id', onDelete: 'cascade', why: 'social network connections with their secrets' },
  { table: 'site_business_locations', group: 'work', by: 'user_id', onDelete: 'cascade', why: 'the Google Business Profile location of a website' },

  // ----- work: what was made -----
  { table: 'social_posts', group: 'work', by: 'user_id', onDelete: 'cascade', why: 'social posts, drafts and scheduled ones' },
  // Counted by the admin Overview ("Articles written") and summed for its AI cost of the days before the cost
  // records began: see 'early-cost'. The pictures are files in the bucket `article-images`.
  { table: 'articles', group: 'work', by: 'user_id', onDelete: 'cascade', why: 'articles; their pictures are files in storage' },
  { table: 'content_readings', group: 'work', by: 'user_id', onDelete: 'cascade', why: 'the content reading of a website: pages, keywords, keyword plan' },
  { table: 'site_content_profiles', group: 'work', by: 'user_id', onDelete: 'cascade', why: 'Brand DNA and the content brief' },
  { table: 'brand_profiles', group: 'work', by: 'brands.id', onDelete: 'cascade', why: 'Brand Brain: who a brand is for, its voice and sample posts' },
  { table: 'brand_facts', group: 'work', by: 'brands.id', onDelete: 'cascade', why: 'Brand Brain: products and facts' },
  { table: 'brand_rules', group: 'work', by: 'brands.id', onDelete: 'cascade', why: 'Brand Brain: rules' },
  { table: 'brand_markets', group: 'work', by: 'brands.id', onDelete: 'cascade', why: 'Brand Brain: the markets and how the brand speaks there' },
  { table: 'brand_posts', group: 'work', by: 'campaigns.id', onDelete: 'cascade', why: 'the posts of a campaign, for each market and network' },
  { table: 'campaign_photos', group: 'work', by: 'campaigns.id', onDelete: 'cascade', why: 'which pictures are the product photos of a campaign' },
  { table: 'campaign_network_pictures', group: 'work', by: 'campaigns.id', onDelete: 'cascade', why: 'which networks of a campaign have a picture of their own' },
  { table: 'campaign_templates', group: 'work', by: 'brands.id', onDelete: 'cascade', why: 'campaigns kept to be used again, with their texts' },
  { table: 'campaigns', group: 'work', by: 'brands.id', onDelete: 'cascade', why: 'campaigns: what the brand wants to post about, and the ideas' },
  { table: 'brand_pictures', group: 'work', by: 'brands.id', onDelete: 'cascade', why: 'the pictures of a brand (the files are in the bucket brand-pictures)' },
  { table: 'brand_suggestions', group: 'work', by: 'brands.id', onDelete: 'cascade', why: 'what the AI read on the website of a brand and nobody answered yet' },
  { table: 'brand_ai_jobs', group: 'work', by: 'brands.id', onDelete: 'cascade', why: 'the jobs the AI did for a brand' },
  { table: 'brands', group: 'work', by: 'workspaces.id', onDelete: 'cascade', why: 'the brands of the workspace, archived ones too' },
  // AI PR: the pages AI assistants cited for a website, and what was made of them. They hang on the website only.
  { table: 'mention_checks', group: 'work', by: 'pr_opportunities.id', onDelete: 'cascade', why: 'AI PR: checks of a listing' },
  { table: 'pr_outreach_drafts', group: 'work', by: 'pr_opportunities.id', onDelete: 'cascade', why: 'AI PR: drafted emails' },
  { table: 'pr_opportunities', group: 'work', by: 'sites.id', onDelete: 'cascade', why: 'AI PR: what to do about a cited page' },
  { table: 'ai_citation_sources', group: 'work', by: 'sites.id', onDelete: 'cascade', why: 'AI PR: pages AI assistants cited' },
  // Scans are the reports. A scan outlives its website (`site_id` is only emptied), so it is removed by account.
  // Counted and summed by the admin Overview like the articles: see 'early-cost'.
  { table: 'scan_pages', group: 'work', by: 'scans.id', onDelete: 'cascade', why: 'the pages a scan read' },
  { table: 'ai_mentions', group: 'work', by: 'scans.id', onDelete: 'cascade', why: 'what AI assistants answered in a scan' },
  { table: 'scans', group: 'work', by: 'user_id', onDelete: 'cascade', why: 'scans and their reports' },
  { table: 'site_fix_status', group: 'work', by: 'user_id', onDelete: 'cascade', why: 'which fixes of a report were ticked as done' },
  // The kind of business a website is. The database removes it with the website in any case; the admin's "by
  // category" counts say what customers have today, not a past month's revenue or cost.
  { table: 'site_insights', group: 'work', by: 'account_id', onDelete: 'cascade', why: 'the category of a website, goes with it' },
  // Last: whatever still hangs on a website goes with it, and every table above that hangs on the website alone
  // (AI PR) has been emptied by then, so a removal that stops halfway can always be finished.
  { table: 'sites', group: 'work', by: 'user_id', onDelete: 'cascade', why: 'websites, with their keywords and settings' },

  // ----- all: who the person is (emptied, the row stays) -----
  { table: 'profiles', group: 'all', by: 'id', onDelete: 'cascade', why: 'the name on the profile: emptied' },
  // The country, industry, language and time zone stay: the admin's sales numbers by country read them.
  { table: 'account_settings', group: 'all', by: 'account_id', onDelete: 'cascade', why: 'business name, brand voice and report recipients: emptied' },

  // The empty workspace stays at 'work': it is made once, with the owner's seat, and a person who signs in and starts
  // again needs it to add a brand.
  { table: 'workspaces', group: 'all', by: 'account_id', onDelete: 'cascade', why: 'the name of the workspace: set back to the standard one' },

  // ----- kept: the books -----
  { table: 'subscriptions', group: 'kept', by: 'user_id', onDelete: 'cascade', why: 'the plan row, with the Stripe customer and subscription' },
  { table: 'billing_events', group: 'kept', by: 'user_id', onDelete: 'cascade', why: 'billing history: payments, invoices, refunds, and the day the plan ended' },
  { table: 'credit_ledger', group: 'kept', by: 'user_id', onDelete: 'cascade', why: 'credits bought, spent and refunded' },
  { table: 'credit_balances', group: 'kept', by: 'user_id', onDelete: 'cascade', why: 'credits the customer paid for and still holds' },
  { table: 'plan_switches', group: 'kept', by: 'user_id', onDelete: 'cascade', why: 'the agreements to switch plans, with charge and refund' },
  { table: 'discount_redemptions', group: 'kept', by: 'user_id', onDelete: 'no link', why: 'which discount code an account used (one per customer)' },
  { table: 'stripe_balance_txns', group: 'kept', by: 'user_id', onDelete: 'no link', why: 'accounting: every movement of money at Stripe' },
  // ----- kept: what the admin's cost and sales pages are built from -----
  { table: 'ai_usage', group: 'kept', by: 'account_id', onDelete: 'no link', why: 'every AI call and its cost' },
  { table: 'ai_usage_daily', group: 'kept', by: 'account_id', onDelete: 'no link', why: 'the same, added up per day' },
  { table: 'ai_cost_alerts', group: 'kept', by: 'account_id', onDelete: 'no link', why: 'cost alerts staff were sent' },
  { table: 'cancel_feedback', group: 'kept', by: 'account_id', onDelete: 'cascade', why: 'why a customer cancelled: the churn numbers' },
  { table: 'account_insights', group: 'kept', by: 'account_id', onDelete: 'cascade', why: 'where a sign-up came from: the marketing numbers' },
  { table: 'plan_surveys', group: 'kept', by: 'account_id', onDelete: 'set null', why: 'plan survey answers and what was taken' },
  { table: 'action_uses', group: 'kept', by: 'account_id', onDelete: 'cascade', why: 'monthly allowance counters: numbers only' },
  { table: 'ai_pr_quota_uses', group: 'kept', by: 'account_id', onDelete: 'no link', why: 'AI PR allowance counter: numbers only' },
  // ----- kept: staff's own records -----
  { table: 'admin_audit_log', group: 'kept', by: 'target_user_id', onDelete: 'no link', why: 'what staff did, and every removal made by this code' },
  { table: 'customer_remarks', group: 'kept', by: 'account_id', onDelete: 'cascade', why: 'staff notes about a customer' },
  { table: 'account_suspensions', group: 'kept', by: 'account_id', onDelete: 'cascade', why: 'an account staff locked' },
  { table: 'health_events', group: 'kept', by: 'account_id', onDelete: 'set null', why: 'the log of failed scans (it names the website address)' },
  { table: 'email_optouts', group: 'kept', by: 'user_id', onDelete: 'cascade', why: 'the person asked not to be emailed: must outlive everything' },
  { table: 'email_broadcast_recipients', group: 'kept', by: 'user_id', onDelete: 'set null', why: 'which product emails went to whom' },

  // ----- unsure: never touched, a question for the owner each -----
  { table: 'site_reviews', group: 'unsure', by: 'account_id', onDelete: 'cascade', why: 'the review of us a customer wrote, perhaps shown on the public website, with photos or a video in storage' },
  { table: 'support_tickets', group: 'unsure', by: 'user_id', onDelete: 'set null', why: 'Inbox: what a customer wrote to support, with name and email address' },
  { table: 'support_ticket_replies', group: 'unsure', by: 'support_tickets.id', onDelete: 'cascade', why: 'Inbox: the answers' },
  { table: 'support_ticket_forwards', group: 'unsure', by: 'support_tickets.id', onDelete: 'cascade', why: 'Inbox: forwarded conversations' },
  { table: 'support_ticket_translations', group: 'unsure', by: 'support_tickets.id', onDelete: 'cascade', why: 'Inbox: translations' },
  { table: 'support_ticket_attachments', group: 'unsure', by: 'support_tickets.id', onDelete: 'cascade', why: 'Inbox: attached files, in storage' },
  { table: 'site_code_consent', group: 'unsure', by: 'user_id', onDelete: 'cascade', why: 'proof that the customer agreed to code being put on their website' },
  { table: 'audit_log', group: 'unsure', by: 'account_id', onDelete: 'cascade', why: 'the account\'s own activity list (who did what, with email addresses)' },
  { table: 'signup_reminders', group: 'unsure', by: 'account_id', onDelete: 'cascade', why: 'the website address typed at sign-up, for the sign-up reminder' }
]

/**
 * Tables that hold nothing of a customer's account: the public website's own content, staff, visitors without a
 * login, and totals. Listed so that every table of the database has been looked at.
 */
export const OTHER_TABLES: readonly string[] = [
  // Staff and the admin area.
  'staff_accounts', 'staff_sessions', 'staff_password_links', 'security_events', 'marketing_spend', 'discount_codes',
  // The public website: pages, pictures, Learn guides, product emails.
  'site_media_folders', 'site_media', 'site_page_content', 'site_page_history', 'site_slots', 'site_page_translations',
  'editor_articles', 'email_broadcasts', 'email_broadcast_footer',
  // Visitors without a login (an email address or a website address they typed, never an account).
  'newsletter_subscribers', 'scan_leads', 'scan_previews',
  // Totals and machinery.
  'web_visits', 'web_visit_sources', 'signup_steps', 'rate_counters', 'provider_bills', 'openrouter_activity',
  'stripe_events', 'stripe_payouts', 'stripe_disputes', 'stripe_sync_state'
]

/**
 * The storage buckets. `article-images` holds every picture of an account's articles and social posts, in the
 * folder `<account id>/<article id>/`: emptied at 'work'. `account-avatars` holds one picture per login, named by
 * the login's id: a team member's goes with their login at 'work', the owner's at 'all'. `brand-pictures` holds the
 * pictures of the brands, in the folder `<account id>/<brand id>/`: emptied at 'work'. The other buckets are
 * never touched: `site-reviews` and `inbox-attachments` go with the unsure tables above, `site-media` is the
 * public website's own.
 */
export const ARTICLE_FILES_BUCKET = 'article-images'
export const BRAND_PICTURES_BUCKET = 'brand-pictures'
export const AVATAR_FILES_BUCKET = 'account-avatars'
export const UNTOUCHED_BUCKETS: readonly string[] = ['site-reviews', 'inbox-attachments', 'site-media']

/** The tables a removal at this level may write to. Every other table is out of its reach. */
export function tablesRemovedAt(level: DataRemovalLevel): string[] {
  return ACCOUNT_TABLES.filter(t => t.group === 'work' || (level === 'all' && t.group === 'all')).map(t => t.table)
}

/** The email address an emptied login is given at 'all': it names nobody, and no mail can reach it. */
export const removedEmail = (accountId: string) => `removed-${accountId}@removed.invalid`
