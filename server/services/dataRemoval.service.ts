import { randomBytes } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  AdminDataRemovalBoard, AdminDataRemovalCounts, AdminDataRemovalDone, AdminDataRemovalHeld, AdminDataRemovalRow, AdminDataRemovalRun
} from '../../shared/types/admin'
import {
  ARTICLE_FILES_BUCKET, AVATAR_FILES_BUCKET, BRAND_PICTURES_BUCKET, DATA_KEPT_DAYS, DATA_REMOVAL_AHEAD_DAYS, DATA_REMOVAL_LEVEL, DATA_REMOVAL_WARNING_DAYS, HELD_REASONS,
  PLAN_END_EVENTS, PLAN_START_EVENTS, daysSince, planEndedAt, removalStanding, removedEmail, tablesRemovedAt,
  type DataRemovalLevel, type PlanEvent, type RemovalAccount, type RemovalReason, type RemovalStanding
} from '../../shared/utils/dataRemoval'
import { normalizeUiLanguage, type UiLanguageCode } from '../../shared/utils/uiLanguages'
import { DATA_REMOVAL_ON } from '../utils/standing'
import { jobSiteUrl, sendDataRemovalWarningEmail } from './email.service'

/**
 * The removal of an ended account's data after 90 days (the Cancellation Policy). The rules, and what goes and what
 * stays, table by table, are in shared/utils/dataRemoval.ts. This file reads the database and, once it is switched
 * on, removes.
 *
 * IT IS SWITCHED OFF. A removal cannot be undone, and the local website and the live one share one database. Three
 * things stand between this code and a customer's data, and each holds by itself:
 *  1. DATA_REMOVAL_ON (server/utils/standing.ts) is false: removeAccountData and a real runDataRemoval stop at their
 *     first line.
 *  2. On a developer's computer a removal is refused whatever the switch says.
 *  3. Nothing starts it: the job account:dataRemove is in no timer, and no page has a button for it.
 * What works today is the list: dataRemovalList, which only reads (scripts/test-data-removal.mjs runs it against a
 * database that fails on any write).
 *
 * Nothing is removed before the owner of the account was written to: the warning email goes out 14 days ahead
 * (DATA_REMOVAL_WARNING_DAYS), and an account without it is never due. The warnings are sent by the same run, behind
 * the same locks: while the removal is switched off no warning goes out either (an email that announces a removal
 * which does not happen would be untrue), and none is ever sent from a developer's computer. It is the one email
 * this code sends. Stripe is never called: a plan that ended has nothing left there to end.
 */

const OFF = 'Data removal is switched off (DATA_REMOVAL_ON in server/utils/standing.ts). Nothing was removed.'
const ON_DEV = 'A removal is never run on a developer\'s computer: it shares its database with the live website. Nothing was removed.'
/** A run takes this many accounts at most. The rest wait for the next run: a mistake is then found after few accounts, not after all. */
const PER_RUN = 20
/** A run sends this many warning emails at most. The rest wait for the next run, and their data waits with them. */
const WARNINGS_PER_RUN = 50
/** Ended accounts read in one go. Beyond this the lists are marked as not complete. */
const ENDED_LIMIT = 5000
/** How many ids go into one question to the database (they travel in its address, which has a longest length). */
const IDS_PER_QUESTION = 50
const PAGE = 1000

type Db = SupabaseClient
type Answer = { data: unknown; error: { message: string } | null }
type Row = Record<string, unknown>

const chunks = <T>(list: readonly T[], size = IDS_PER_QUESTION): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))
const fail = (what: string, error: { message: string }): never => { throw new Error(`data removal: ${what}: ${error.message}`) }

/** Reads every row of an answer that may be longer than one page. `page` must ask in a fixed order. */
async function readAll(what: string, page: (from: number, to: number) => PromiseLike<Answer>, most = Infinity): Promise<Row[]> {
  const rows: Row[] = []
  for (let from = 0; rows.length < most; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) fail(what, error)
    const got = (data ?? []) as Row[]
    rows.push(...got)
    if (got.length < PAGE) break
  }
  return rows
}

/** Every row of `table` whose `column` is one of `ids`. */
async function readIn(db: Db, table: string, columns: string, column: string, ids: readonly string[], order: string, narrow?: (q: any) => any): Promise<Row[]> {
  const rows: Row[] = []
  for (const part of chunks(ids)) {
    rows.push(...await readAll(`read ${table}`, (from, to) => {
      const q = db.from(table).select(columns).in(column, part)
      return (narrow ? narrow(q) : q).order(order).range(from, to)
    }))
  }
  return rows
}

// ---------- Reading what the rules need ----------

const PLAN_COLUMNS = 'user_id, status, current_period_end, grace_until, cancel_at_period_end, provider'

/** What the rules need to know about an account, the login left out (it is read last, one request each). */
type Facts = Omit<RemovalAccount, 'email' | 'staff' | 'unlimited'>

async function eventsOf(db: Db, ids: readonly string[]): Promise<Map<string, PlanEvent[]>> {
  const rows = await readIn(db, 'billing_events', 'id, user_id, type, created_at', 'user_id', ids, 'id',
    q => q.in('type', [...PLAN_END_EVENTS, ...PLAN_START_EVENTS]))
  const events = new Map<string, PlanEvent[]>()
  for (const r of rows) {
    const list = events.get(String(r.user_id)) ?? []
    list.push({ type: String(r.type), created_at: String(r.created_at) })
    events.set(String(r.user_id), list)
  }
  return events
}

/** The moment the cost records begin: before it, only the scans and articles themselves hold what they cost. Null when there are no records at all. */
async function costRecordsStart(db: Db): Promise<string | null> {
  const [calls, days] = await Promise.all([
    db.from('ai_usage').select('created_at').order('created_at', { ascending: true }).limit(1).maybeSingle(),
    db.from('ai_usage_daily').select('day').order('day', { ascending: true }).limit(1).maybeSingle()
  ])
  if (calls.error) fail('read the first cost record', calls.error)
  if (days.error) fail('read the first day of cost records', days.error)
  const times = [calls.data?.created_at, days.data?.day ? `${days.data.day}T00:00:00Z` : null]
    .map(at => (at ? Date.parse(String(at)) : NaN)).filter(Number.isFinite)
  return times.length ? new Date(Math.min(...times)).toISOString() : null
}

/** Everything but the plan row, the billing history and the login, for these accounts. */
async function restOf(db: Db, ids: readonly string[]): Promise<Map<string, Pick<Facts, 'member' | 'suspended' | 'earlyCostUsd' | 'removed' | 'warned'>>> {
  const start = await costRecordsStart(db)
  const [seats, locked, log, scans, articles] = await Promise.all([
    readIn(db, 'account_members', 'id, account_id, user_id', 'user_id', ids, 'id'),
    readIn(db, 'account_suspensions', 'account_id', 'account_id', ids, 'account_id'),
    // The removals that were made, and the warning emails that went out before them.
    readIn(db, 'admin_audit_log', 'id, target_user_id, action, detail, created_at', 'target_user_id', ids, 'id', q => q.in('action', ['data.removed', 'data.remove_warned'])),
    readIn(db, 'scans', 'id, user_id, cost_usd', 'user_id', ids, 'id', q => (start ? q.gt('cost_usd', 0).lt('created_at', start) : q.gt('cost_usd', 0))),
    readIn(db, 'articles', 'id, user_id, cost_usd', 'user_id', ids, 'id', q => (start ? q.gt('cost_usd', 0).lt('writing_started_at', start) : q.gt('cost_usd', 0)))
  ])
  const rest = new Map(ids.map(id => [id, { member: false, suspended: false, earlyCostUsd: 0, removed: null as Facts['removed'], warned: null as Facts['warned'] }]))
  for (const s of seats) if (s.account_id !== s.user_id) rest.get(String(s.user_id))!.member = true
  for (const l of locked) rest.get(String(l.account_id))!.suspended = true
  for (const r of [...scans, ...articles]) rest.get(String(r.user_id))!.earlyCostUsd += Number(r.cost_usd) || 0
  for (const l of log) {
    const of = rest.get(String(l.target_user_id))!
    if (l.action === 'data.remove_warned') {
      // The newest warning whose email announced at least what a removal would take at the level in force, with
      // the level it was written for. (One written for 'work' said "your login stays": it never stands in front of
      // one written for 'all'.) Whether it counts, that is, whether it went out after the plan ended, is for the
      // rules to say. With no such warning, the newest of any level, so the page can show that one went out.
      const warnedFor: DataRemovalLevel = (l.detail as Row | null)?.level === 'all' ? 'all' : 'work'
      const enough = (level: DataRemovalLevel | undefined) => level === 'all' || DATA_REMOVAL_LEVEL === 'work'
      const newer = !of.warned || Date.parse(String(l.created_at)) > Date.parse(of.warned.at)
      if (!of.warned || (enough(warnedFor) && !enough(of.warned.level)) || (enough(warnedFor) === enough(of.warned.level) && newer)) of.warned = { at: String(l.created_at), level: warnedFor }
      continue
    }
    // Only a line that says the data was removed is read as a removal: a line of another kind counts for nothing.
    if (l.action !== 'data.removed') continue
    const level: DataRemovalLevel = (l.detail as Row | null)?.level === 'all' ? 'all' : 'work'
    if (!of.removed || Date.parse(String(l.created_at)) > Date.parse(of.removed.at)) of.removed = { at: String(l.created_at), level }
  }
  return rest
}

async function staffEmails(db: Db): Promise<Set<string>> {
  const rows = await readAll('read staff accounts', (from, to) => db.from('staff_accounts').select('email').order('email').range(from, to))
  return new Set(rows.map(r => String(r.email).toLowerCase()))
}

/** The email address of a login. Null when it cannot be read: the account is then never due. */
async function loginEmail(db: Db, id: string): Promise<string | null> {
  try {
    const { data, error } = await db.auth.admin.getUserById(id)
    return error ? null : data.user?.email ?? null
  } catch {
    return null
  }
}

const withLogin = (facts: Facts, email: string | null, staff: Set<string>): RemovalAccount => ({
  ...facts, email, staff: !!email && staff.has(email.toLowerCase()), unlimited: isUnlimitedEmail(email)
})

/** One account, read fresh, with what the rules say about it at this moment and the email address of its login. */
async function accountNow(db: Db, accountId: string, now: number): Promise<{ standing: RemovalStanding; email: string | null }> {
  const { data, error } = await db.from('subscriptions').select(PLAN_COLUMNS).eq('user_id', accountId).maybeSingle()
  if (error) fail('read the plan', error)
  const [events, rest, staff, email] = await Promise.all([eventsOf(db, [accountId]), restOf(db, [accountId]), staffEmails(db), loginEmail(db, accountId)])
  const facts: Facts = { row: data as Facts['row'], events: events.get(accountId) ?? [], realPayments: stripeEnabled(), ...rest.get(accountId)! }
  return { standing: removalStanding(withLogin(facts, email, staff), now, DATA_REMOVAL_LEVEL), email }
}

/** One account, read fresh, with what the rules say about it at this moment. */
async function standingNow(db: Db, accountId: string, now: number): Promise<RemovalStanding> {
  return (await accountNow(db, accountId, now)).standing
}

// ---------- The list (reads only) ----------

const count = async (what: string, q: PromiseLike<{ count: number | null; error: { message: string } | null }>): Promise<number> => {
  const { count, error } = await q
  if (error) fail(what, error)
  return count ?? 0
}
const head = (db: Db, table: string, column: string, id: string) => db.from(table).select(column, { count: 'exact', head: true }).eq(column, id)

/** The pictures of articles and social posts that the account's rows name. Only those in the account's own folder. */
async function namedFiles(db: Db, accountId: string): Promise<string[]> {
  const [articles, posts] = await Promise.all([
    readAll('read article pictures', (from, to) => db.from('articles').select('id, image_path, image_options, image_uploads').eq('user_id', accountId).order('id').range(from, to)),
    readAll('read post pictures', (from, to) => db.from('social_posts').select('id, image_path').eq('user_id', accountId).not('image_path', 'is', null).order('id').range(from, to))
  ])
  const paths = new Set<string>()
  for (const r of [...articles, ...posts]) {
    for (const p of [r.image_path, ...((r.image_options as unknown[] | null) ?? []), ...((r.image_uploads as unknown[] | null) ?? [])]) {
      if (typeof p === 'string' && p.startsWith(`${accountId}/`)) paths.add(p)
    }
  }
  return [...paths]
}

/** What a removal would take from one account. Counted, nothing is read out. */
async function countsOf(db: Db, accountId: string): Promise<AdminDataRemovalCounts> {
  const [websites, reports, articles, google, blogs, social, places, people, files] = await Promise.all([
    count('count websites', head(db, 'sites', 'user_id', accountId)),
    count('count reports', head(db, 'scans', 'user_id', accountId)),
    count('count articles', head(db, 'articles', 'user_id', accountId)),
    count('count Google connections', head(db, 'google_connections', 'user_id', accountId)),
    count('count blog connections', head(db, 'site_connections', 'user_id', accountId)),
    count('count social connections', head(db, 'social_accounts', 'user_id', accountId)),
    count('count business locations', head(db, 'site_business_locations', 'user_id', accountId)),
    count('count team seats', head(db, 'account_members', 'account_id', accountId).neq('role', 'owner')),
    namedFiles(db, accountId)
  ])
  return { websites, reports, articles, files: files.length, connections: google + blogs + social + places, people }
}

/**
 * The accounts whose data is due today, those that come due within 30 days, and those a person has to decide about.
 * It only reads. It is the list the owner reads before the removal is ever switched on, and the list a run works
 * from: what it shows as due is exactly what a run would take, and the accounts it marks `warn` are exactly the
 * ones a run would send the warning email to. An account that waits for its warning, or for the 14 days after it,
 * is listed with the accounts that come due, with the date its data may really go.
 */
export async function dataRemovalList(now = Date.now()): Promise<AdminDataRemovalBoard> {
  const db = useAdminSupabase()
  const level = DATA_REMOVAL_LEVEL
  const board: AdminDataRemovalBoard = {
    on: DATA_REMOVAL_ON, level, keptDays: DATA_KEPT_DAYS, aheadDays: DATA_REMOVAL_AHEAD_DAYS,
    due: [], soon: [], held: [], ended: 0, waiting: 0, removed: 0, leftAlone: [], neverHadPlan: 0, cut: false,
    warningDays: DATA_REMOVAL_WARNING_DAYS
  }

  // Only a plan row that says ended can be due: nothing else is read.
  const ended = await readAll('read ended plans', (from, to) => db.from('subscriptions').select(PLAN_COLUMNS).eq('status', 'canceled').order('user_id').range(from, to), ENDED_LIMIT)
  board.cut = ended.length >= ENDED_LIMIT
  board.ended = ended.length
  board.neverHadPlan = await count('count accounts without a plan', db.from('subscriptions').select('user_id', { count: 'exact', head: true }).eq('status', 'free'))

  const ids = ended.map(r => String(r.user_id))
  const events = await eventsOf(db, ids)
  // An account that ended too recently to be listed is only counted: nothing more is read about it.
  const near = ended.filter((r) => {
    const left = DATA_KEPT_DAYS - (daysSince(planEndedAt(events.get(String(r.user_id)) ?? []), now) ?? Infinity)
    return !(left > DATA_REMOVAL_AHEAD_DAYS)
  })
  board.waiting = ended.length - near.length
  const nearIds = near.map(r => String(r.user_id))
  const [rest, staff] = await Promise.all([restOf(db, nearIds), staffEmails(db)])

  const alone = new Map<RemovalReason, number>()
  const listed: { id: string; email: string | null; standing: RemovalStanding; earlyCostUsd: number }[] = []
  const LISTED: readonly RemovalReason[] = ['due', 'kept-days', 'not-warned', 'warned', ...HELD_REASONS]
  for (const part of chunks(near, 10)) {
    await Promise.all(part.map(async (row) => {
      const id = String(row.user_id)
      const facts: Facts = { row: row as Facts['row'], events: events.get(id) ?? [], realPayments: stripeEnabled(), ...rest.get(id)! }
      // The login is read last, and only for an account the page would list: one request each.
      const first = removalStanding({ ...facts, email: 'not-read-yet', staff: false, unlimited: false }, now, level)
      const email = LISTED.includes(first.reason) ? await loginEmail(db, id) : null
      const standing = LISTED.includes(first.reason) ? removalStanding(withLogin(facts, email, staff), now, level) : first
      if (standing.reason === 'removed') board.removed++
      else if (LISTED.includes(standing.reason)) listed.push({ id, email, standing, earlyCostUsd: facts.earlyCostUsd })
      else alone.set(standing.reason, (alone.get(standing.reason) ?? 0) + 1)
    }))
  }
  board.leftAlone = [...alone].map(([reason, accounts]) => ({ reason, accounts })).sort((a, b) => b.accounts - a.accounts)

  for (const part of chunks(listed, 10)) {
    await Promise.all(part.map(async ({ id, email, standing, earlyCostUsd }) => {
      if (HELD_REASONS.includes(standing.reason)) {
        const held: AdminDataRemovalHeld = { accountId: id, email, reason: standing.reason, endedAt: standing.endedAt, removeOn: standing.removeOn, earlyCostUsd }
        board.held.push(held)
        return
      }
      const row: AdminDataRemovalRow = {
        accountId: id, email, endedAt: standing.endedAt!, removeOn: standing.removeOn!, daysLeft: standing.daysLeft!, counts: await countsOf(db, id),
        reason: standing.reason, warnedAt: standing.warnedAt, warn: standing.warn
      }
      ;(standing.due ? board.due : board.soon).push(row)
    }))
  }
  const byDay = (a: { removeOn: string | null; accountId: string }, b: { removeOn: string | null; accountId: string }) =>
    (a.removeOn ?? '').localeCompare(b.removeOn ?? '') || a.accountId.localeCompare(b.accountId)
  board.due.sort(byDay)
  board.soon.sort(byDay)
  board.held.sort(byDay)
  return board
}

// ---------- The removal (switched off) ----------

/** Writes one line into the admin log. Unlike a staff action, a removal never goes on without its line. */
async function logRemoval(db: Db, action: string, accountId: string, detail: Row): Promise<void> {
  const { error } = await db.from('admin_audit_log').insert({
    actor_id: null, actor_email: 'Data removal (automatic)', actor_role: 'system', action, target_user_id: accountId, detail
  })
  if (error) fail(`write ${action} into the admin log`, error)
}

/**
 * Whether a team member's login must stay when its seat goes: it was not made for this team (a login made by an
 * invitation carries the account it was invited to), or it holds something of its own that deleting the login would
 * take with it.
 */
async function loginMustStay(db: Db, userId: string, accountId: string): Promise<boolean> {
  const { data, error } = await db.auth.admin.getUserById(userId)
  if (error || data.user?.user_metadata?.invited_to !== accountId) return true
  const held = await Promise.all([
    count('check a member\'s plan', head(db, 'subscriptions', 'user_id', userId)),
    count('check a member\'s review', head(db, 'site_reviews', 'user_id', userId)),
    count('check a member\'s consent', head(db, 'site_code_consent', 'agreed_by', userId)),
    count('check a member\'s switch agreement', head(db, 'plan_switches', 'agreed_by', userId)),
    count('check a member\'s email opt-out', head(db, 'email_optouts', 'user_id', userId))
  ])
  return held.some(n => n > 0)
}

/** Every file in the account's folder of a bucket: `<account id>/<article or brand id>/<file>`. */
async function filesInFolder(db: Db, name: string, accountId: string): Promise<string[]> {
  const bucket = db.storage.from(name)
  const list = async (folder: string) => {
    const names: { name: string; id: string | null }[] = []
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await bucket.list(folder, { limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } })
      if (error) fail('list pictures', error)
      names.push(...(data ?? []))
      if ((data ?? []).length < PAGE) return names
    }
  }
  const paths: string[] = []
  for (const entry of await list(accountId)) {
    // An entry without an id is a folder (one per article, or per brand).
    if (entry.id) paths.push(`${accountId}/${entry.name}`)
    else for (const file of await list(`${accountId}/${entry.name}`)) if (file.id) paths.push(`${accountId}/${entry.name}/${file.name}`)
  }
  return paths
}

/**
 * Removes the data of one account, at the level chosen in shared/utils/dataRemoval.ts. It cannot be undone.
 *
 * It refuses unless the account is due at this very moment, from a fresh read: what a list said earlier counts for
 * nothing. Due means, among the rest, that the warning email went out 14 dates ago or more and is written in the
 * admin log. The order is chosen so that half an account can never be read or used by someone else:
 *  1. a line in the admin log (if that cannot be written, nothing is removed)
 *  2. the team: members lose their way in first, so from here on only the owner can sign in
 *  3. the keys: Google, blogs, shops, social networks, so nothing can be read or published with them any more
 *  4. due is asked again, from a fresh read: an owner who came back in these seconds keeps everything they made
 *  5. the pictures (they are public files), then posts and articles, readings, Brand DNA, AI PR, reports, and the
 *     websites last
 *  6. at 'all' only: what says who the person is
 *  7. a second line in the admin log, with what went. Until it is written the account stays due, and a run that was
 *     cut short is simply done again: every step asks for the account's rows by its id and finds what is left.
 * A table that is not in tablesRemovedAt(level) is never written to.
 */
export async function removeAccountData(accountId: string): Promise<AdminDataRemovalDone> {
  if (!DATA_REMOVAL_ON) throw new Error(OFF)
  if (import.meta.dev) throw new Error(ON_DEV)

  const db = useAdminSupabase()
  const level = DATA_REMOVAL_LEVEL
  const allowed = new Set(tablesRemovedAt(level))
  const stillDue = async (): Promise<RemovalStanding> => {
    const standing = await standingNow(db, accountId, Date.now())
    if (!standing.due || !standing.endedAt) throw new Error(`data removal: account ${accountId} is not due (${standing.reason}). Nothing more was removed.`)
    return standing
  }
  const standing = await stillDue()
  const done: AdminDataRemovalDone = { accountId, level, endedAt: standing.endedAt!, rows: {}, files: 0, loginsDeleted: 0, seatsTurnedOff: 0 }
  const took = (table: string, rows: number | null) => { done.rows[table] = (done.rows[table] ?? 0) + (rows ?? 0) }
  /** The one way a table is written to: a table outside the chosen level stops everything. */
  const table = (name: string) => {
    if (!allowed.has(name)) throw new Error(`data removal: ${name} is not removed at level '${level}'.`)
    return db.from(name)
  }
  const remove = async (name: string, column: string, value: string) => {
    const { error, count: rows } = await table(name).delete({ count: 'exact' }).eq(column, value)
    if (error) fail(`remove ${name}`, error)
    took(name, rows)
  }
  const removeIn = async (name: string, column: string, ids: readonly string[]) => {
    for (const part of chunks(ids)) {
      const { error, count: rows } = await table(name).delete({ count: 'exact' }).in(column, part)
      if (error) fail(`remove ${name}`, error)
      took(name, rows)
    }
  }
  const idsOf = async (name: string, column: string, ids: readonly string[]) => (await readIn(db, name, 'id', column, ids, 'id')).map(r => String(r.id))

  await logRemoval(db, 'data.remove_started', accountId, { level, endedAt: standing.endedAt, removeOn: standing.removeOn })

  // 2. The team. The owner's own seat stays: it is what lets the owner sign in.
  const seats = await readAll('read the team', (from, to) => db.from('account_members').select('id, user_id, role').eq('account_id', accountId).order('id').range(from, to))
  for (const seat of seats) {
    const userId = seat.user_id ? String(seat.user_id) : null
    if (seat.role === 'owner' || userId === accountId) continue
    if (!userId) {
      // An invitation nobody accepted.
      const { error, count: rows } = await table('account_members').delete({ count: 'exact' }).eq('id', String(seat.id)).eq('account_id', accountId)
      if (error) fail('remove an invitation', error)
      took('account_members', rows)
    } else if (await loginMustStay(db, userId, accountId)) {
      // The login was not made for this team, or holds something of its own: it stays, and the seat is turned off
      // (the person is told so at sign-in).
      const { error } = await table('account_members').update({ status: 'disabled' }).eq('id', String(seat.id)).eq('account_id', accountId)
      if (error) fail('turn off a seat', error)
      done.seatsTurnedOff++
    } else {
      // A login that was made for this team and for nothing else goes with its seat, as "Remove" on the team page does it.
      const { error } = await db.auth.admin.deleteUser(userId)
      if (error) fail('delete a member\'s login', error)
      done.loginsDeleted++
      took('account_members', 1)
      const picture = await db.storage.from(AVATAR_FILES_BUCKET).remove([userId])
      if (picture.error) console.error('[data removal] member picture', userId, picture.error.message)
    }
  }

  // 3. The keys.
  for (const name of ['google_connections', 'site_connections', 'social_accounts', 'site_business_locations']) await remove(name, 'user_id', accountId)

  // 4. Still due? An owner who started a plan again in these seconds keeps what they made. The log says what is
  // already gone (the team and the connections), so staff can tell them.
  try {
    await stillDue()
  } catch (err) {
    await logRemoval(db, 'data.remove_stopped', accountId, { level, why: (err as Error).message, rows: done.rows, loginsDeleted: done.loginsDeleted, seatsTurnedOff: done.seatsTurnedOff })
      .catch(problem => console.error('[data removal]', accountId, (problem as Error).message))
    throw err
  }

  // 5. The pictures first, while the rows still name them; then the rows, children before parents.
  const files = [...new Set([...await namedFiles(db, accountId), ...await filesInFolder(db, ARTICLE_FILES_BUCKET, accountId)])]
  for (const [bucket, paths] of [[ARTICLE_FILES_BUCKET, files], [BRAND_PICTURES_BUCKET, await filesInFolder(db, BRAND_PICTURES_BUCKET, accountId)]] as const) {
    for (const part of chunks(paths, 100)) {
      const { data, error } = await db.storage.from(bucket).remove(part)
      if (error) fail('remove pictures', error)
      done.files += data?.length ?? 0
    }
  }
  await remove('social_posts', 'user_id', accountId)
  await remove('articles', 'user_id', accountId)
  await remove('content_readings', 'user_id', accountId)
  await remove('site_content_profiles', 'user_id', accountId)
  // The brands go, the empty workspace stays (see dataRemoval.ts).
  const workspaceIds = (await readAll('read workspaces', (from, to) => db.from('workspaces').select('id').eq('account_id', accountId).order('id').range(from, to))).map(r => String(r.id))
  for (const table of ['brand_profiles', 'brand_facts', 'brand_rules', 'brand_posts', 'campaign_photos', 'campaign_network_pictures', 'campaign_templates', 'campaigns', 'brand_pictures', 'brand_markets', 'brand_suggestions', 'brand_ai_jobs', 'brands']) await removeIn(table, 'workspace_id', workspaceIds)

  const siteIds = (await readAll('read websites', (from, to) => db.from('sites').select('id').eq('user_id', accountId).order('id').range(from, to))).map(r => String(r.id))
  const opportunityIds = await idsOf('pr_opportunities', 'site_id', siteIds)
  await removeIn('mention_checks', 'opportunity_id', opportunityIds)
  await removeIn('pr_outreach_drafts', 'opportunity_id', opportunityIds)
  await removeIn('pr_opportunities', 'site_id', siteIds)
  await removeIn('ai_citation_sources', 'site_id', siteIds)

  const scanIds = (await readAll('read reports', (from, to) => db.from('scans').select('id').eq('user_id', accountId).order('id').range(from, to))).map(r => String(r.id))
  await removeIn('scan_pages', 'scan_id', scanIds)
  await removeIn('ai_mentions', 'scan_id', scanIds)
  await remove('scans', 'user_id', accountId)
  await remove('site_fix_status', 'user_id', accountId)
  await remove('site_insights', 'account_id', accountId)
  await remove('sites', 'user_id', accountId)

  // 6. Who the person is. The rows stay, and so does the login: the books hang on it (see DataRemovalLevel).
  if (level === 'all') {
    const emptied = async (name: string, column: string, patch: Row) => {
      const { error, count: rows } = await table(name).update(patch, { count: 'exact' }).eq(column, accountId)
      if (error) fail(`empty ${name}`, error)
      took(name, rows)
    }
    const email = removedEmail(accountId)
    await emptied('profiles', 'id', { full_name: null })
    await emptied('account_settings', 'account_id', { business_name: '', brand_voice: '', report_recipients: [] })
    await emptied('workspaces', 'account_id', { name: 'My workspace' })
    const seat = await table('account_members').update({ email, name: null }).eq('account_id', accountId).eq('user_id', accountId)
    if (seat.error) fail('empty the owner\'s seat', seat.error)
    const picture = await db.storage.from(AVATAR_FILES_BUCKET).remove([accountId])
    if (picture.error) fail('remove the account picture', picture.error)
    // No address, no password anybody knows, no name, and no way in.
    const login = await db.auth.admin.updateUserById(accountId, {
      email, email_confirm: true, password: randomBytes(32).toString('base64url'), user_metadata: {}, ban_duration: '876000h'
    })
    if (login.error) fail('empty the login', login.error)
  }

  await logRemoval(db, 'data.removed', accountId, { level, endedAt: done.endedAt, rows: done.rows, files: done.files, loginsDeleted: done.loginsDeleted, seatsTurnedOff: done.seatsTurnedOff })
  return done
}

// ---------- The warning email (switched off with the removal) ----------
//
// Decided by the owner on 29 December 2026: a customer gets an email some days before their data is removed. The
// rules are in shared/utils/dataRemoval.ts: the email is due from 14 dates before the 90th date after the end of the
// plan, only to an account nothing holds back, and the data is never due before that email is 14 dates old.
// What says an account was warned is one line in the admin log ('data.remove_warned'), read by restOf above.

const NOT_WARNED = 'No warning email was sent.'

/**
 * The owner's name, and the language saved on the owner's login: the language the account's other automatic emails
 * are written in (getUiLanguage in server/services/account.service.ts reads the same column). None saved: English.
 */
async function ownerOf(db: Db, accountId: string): Promise<{ name: string | null; language: UiLanguageCode | null }> {
  const { data, error } = await db.from('profiles').select('full_name, ui_language').eq('id', accountId).maybeSingle()
  // Not guessed: a warning nobody can read is no warning. The next run tries again, and the data waits.
  if (error) fail('read the owner\'s name and language', error)
  const name = typeof data?.full_name === 'string' && data.full_name.trim() ? data.full_name.trim() : null
  return { name, language: normalizeUiLanguage(data?.ui_language) }
}

/**
 * Sends the warning email to the owner of one account, and writes down that it went out.
 *
 * It goes to the email address of the owner's login, whether or not that person asked to get no product emails
 * (`email_optouts`): this is a notice about their own data, like the notices about their plan, not news.
 *
 * The order matters. The account is read fresh and must be due the warning at this very moment. Then the email is
 * SENT, and only when it went out is the line written into the admin log:
 *  - the email cannot be sent: nothing is written, and the next run tries again;
 *  - the email went out and the line cannot be written: the next run sends a second email. That is the lesser harm.
 *    The other way round (the line first, then an email that fails) would let data go that nobody was warned about.
 * Either way the data waits: it is never due before a warning that is written down is 14 dates old.
 */
async function warnAccount(accountId: string, billingUrl: string): Promise<void> {
  if (!DATA_REMOVAL_ON) throw new Error(`${OFF} ${NOT_WARNED}`)
  if (import.meta.dev) throw new Error(`${ON_DEV} ${NOT_WARNED}`)

  const db = useAdminSupabase()
  const level = DATA_REMOVAL_LEVEL
  const { standing, email } = await accountNow(db, accountId, Date.now())
  if (!standing.warn || !standing.endedAt || !standing.removeOn || !email) throw new Error(`data removal: account ${accountId} is not due a warning (${standing.reason}). ${NOT_WARNED}`)
  const { name, language } = await ownerOf(db, accountId)

  await sendDataRemovalWarningEmail(undefined, { to: email, name, level, endedAt: standing.endedAt, removeOn: standing.removeOn, keptDays: DATA_KEPT_DAYS, billingUrl }, language)
  try {
    await logRemoval(db, 'data.remove_warned', accountId, { level, endedAt: standing.endedAt, removeOn: standing.removeOn, language: language ?? 'en' })
  } catch (err) {
    console.error(`[data removal] THE WARNING EMAIL WENT OUT TO ACCOUNT ${accountId} BUT COULD NOT BE WRITTEN INTO THE ADMIN LOG. The next run sends it a second time. The data of this account is kept until a warning is written down and 14 days old.`, (err as Error).message)
    throw err
  }
}

/**
 * One run of the job: first sends the warning email to the accounts that are due it, then removes the data of the
 * accounts that are due, a few at a time. An account that is warned by a run is never removed by it: its data is
 * due 14 dates later at the earliest. A trial run (`dryRun`) only reads, sends nothing, and answers with the
 * accounts a real run would warn and the accounts it would take. A real run does nothing while the removal is
 * switched off, and never anything on a developer's computer: no warning email either.
 */
export async function runDataRemoval(opts: { dryRun?: boolean } = {}): Promise<AdminDataRemovalRun> {
  if (opts.dryRun !== true && !DATA_REMOVAL_ON) return { dryRun: false, skipped: OFF, due: 0, removed: 0, failed: 0, accounts: [], done: [], warnDue: 0, warned: 0, warnFailed: 0, warnings: [] }
  if (opts.dryRun !== true && import.meta.dev) return { dryRun: false, skipped: ON_DEV, due: 0, removed: 0, failed: 0, accounts: [], done: [], warnDue: 0, warned: 0, warnFailed: 0, warnings: [] }

  const dryRun = opts.dryRun === true
  const board = await dataRemovalList()
  // Who is due the warning email. They are listed with the accounts that come due, never with the ones that are due.
  const toWarn = board.soon.filter(row => row.warn)
  const result: AdminDataRemovalRun = {
    dryRun, skipped: null, due: board.due.length, removed: 0, failed: 0, accounts: dryRun ? board.due : [], done: [],
    warnDue: toWarn.length, warned: 0, warnFailed: 0, warnings: dryRun ? toWarn : []
  }
  if (dryRun) return result

  // The warnings. The button in the email leads to Plan & billing, the one page an account whose plan has ended can
  // still open: without the website's address the email would have no way back in it, so none is sent.
  const base = jobSiteUrl()
  const batch = toWarn.slice(0, WARNINGS_PER_RUN)
  if (!base && batch.length) {
    result.warnFailed = batch.length
    console.error(`[data removal] NUXT_SITE_URL is missing, so the warning email would have no link to start a plan again. ${NOT_WARNED}`)
  }
  for (const row of base ? batch : []) {
    try {
      // What the list said is not trusted: warnAccount reads the account again and refuses one that is no longer due a warning.
      await warnAccount(row.accountId, `${base}/app/billing`)
      result.warnings.push(row)
      result.warned++
    } catch (err) {
      result.warnFailed++
      console.error('[data removal] warning', row.accountId, (err as Error).message)
    }
  }

  for (const row of board.due.slice(0, PER_RUN)) {
    try {
      // What the list said is not trusted: removeAccountData reads the account again and refuses one that is no longer due.
      result.done.push(await removeAccountData(row.accountId))
      result.accounts.push(row)
      result.removed++
    } catch (err) {
      result.failed++
      console.error('[data removal]', row.accountId, (err as Error).message)
    }
  }
  return result
}
