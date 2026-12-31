import type { SupabaseClient } from '@supabase/supabase-js'
import { jobSiteUrl } from './email.service'

/**
 * Broadcast emails: one email from staff to every registered login (a seasonal greeting, an announcement).
 *
 * Staff write it in the admin Inbox under Broadcasts (server/services/admin/broadcasts.ts). Here is what happens
 * after that, with nobody logged in:
 *   - putting the email together for one reader: the words in their language, their own unsubscribe link;
 *   - the timed job that hands the emails to the mail service (Resend), a hundred at a time;
 *   - the unsubscribe link, and "Undo" on the page it opens; the email preferences page;
 *   - what the mail service tells us afterwards: an email bounced, or was marked as spam.
 *
 * How the text becomes an email, and every limit, is in shared/utils/broadcast.ts.
 */

const HELLO = STAFF_INBOXES.find(i => i.id === 'hello')!.email
/** A broadcast is sent in the company's name, and an answer to it lands in the Sales mailbox of the admin Inbox. */
export const BROADCAST_FROM = `PostingExpress.ai <${HELLO}>`
export const BROADCAST_REPLY_TO = HELLO

// ---------- One email ----------

/** What is needed of a broadcast to write its emails. */
export interface BroadcastContent {
  id: string
  texts: BroadcastTexts
  cover: { url: string; alt: string } | null
}

export interface BroadcastMail { subject: string; html: string; text: string }

/** Where a reader's unsubscribe link leads. It works with one click, without logging in. */
export const broadcastUnsubscribeUrl = (site: string, token: string) => `${site.replace(/\/+$/, '')}/api/email/unsubscribe?token=${token}`
/** Where a reader chooses which of our emails they get. The secret in the link says who it is: no login is needed. */
export const broadcastPreferencesUrl = (site: string, token: string) => `${site.replace(/\/+$/, '')}${BROADCAST_PREFERENCES_PAGE}?token=${token}`

/** Where the two personal links of an email lead (the unsubscribe link, and the one to the email preferences). */
export interface BroadcastLinks { unsubscribeUrl: string; preferencesUrl: string }
/** The links of the real emails, with BROADCAST_TOKEN_MARK where each reader's own secret goes. */
export const broadcastLinks = (site: string, token: string = BROADCAST_TOKEN_MARK): BroadcastLinks =>
  ({ unsubscribeUrl: broadcastUnsubscribeUrl(site, token), preferencesUrl: broadcastPreferencesUrl(site, token) })

/**
 * The email in one language: the version written in it, or the English when there is none. `links` is where
 * the unsubscribe link and the link to the email preferences lead. For the real emails they hold
 * BROADCAST_TOKEN_MARK where each reader's own secret goes (see personalBroadcastMail), so the email is put
 * together once per language, not once per person.
 *
 * "{name}" in the words is the reader's first name. With `named` the email has a mark where it goes
 * (fillBroadcastName puts each reader's in). Without, it is the email for readers with no name saved: the sign is
 * taken out, so "Hi {name}," reads "Hi,".
 */
export function buildBroadcastMail(content: BroadcastContent, lang: string, site: string, links: BroadcastLinks, named = false): BroadcastMail {
  const code = broadcastLanguageFor(lang, broadcastVersions(content.texts))
  const words = content.texts[code] ?? broadcastEnglish(content.texts)
  const put = named ? broadcastWithNameMark : broadcastWithoutName
  const subject = put(words.subject)
  const { html, text } = renderBroadcastEmail({
    lang: code, subject, body: put(words.body), footer: put(words.footer),
    cover: content.cover, site, ...links, say: sayIn(code)
  })
  return { subject, html, text }
}

/**
 * The email as the mail service takes it, for one reader: their address, their unsubscribe link, their name where
 * the words greet them by it, and the headers. The secret goes in first: nothing in a name can stand in for it.
 */
function personalBroadcastMail(mail: BroadcastMail, site: string, to: string, token: string, name: string) {
  const own = fillBroadcastName({
    subject: mail.subject,
    html: mail.html.replaceAll(BROADCAST_TOKEN_MARK, token),
    text: mail.text.replaceAll(BROADCAST_TOKEN_MARK, token)
  }, name)
  return {
    from: BROADCAST_FROM,
    to: [to],
    reply_to: BROADCAST_REPLY_TO,
    subject: own.subject,
    html: own.html,
    text: own.text,
    // Gmail and Yahoo show their own "Unsubscribe" button next to the sender's name from these two lines, and ask
    // for them from anyone who writes to many people at once. Their button calls the address with POST.
    headers: {
      'List-Unsubscribe': `<${broadcastUnsubscribeUrl(site, token)}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
    }
  }
}

// ---------- Talking to the mail service ----------

type ResendAnswer = { ok: true; ids: string[] } | { ok: false; kind: BroadcastFailure; why: string }

/** One call to Resend. Never throws: an answer that is not a yes says what kind of no it is. */
async function callResend(key: string, path: '/emails' | '/emails/batch', body: unknown, name: string): Promise<ResendAnswer> {
  let status = 0
  let problem = ''
  let why = ''
  try {
    debugLog('resend', `POST https://api.resend.com${path} (${name})`)
    const res = await fetch(`https://api.resend.com${path}`, {
      method: 'POST',
      // The same name for the same emails: a call whose answer got lost can be made again and nothing is sent twice.
      headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': name },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000)
    })
    status = res.status
    const answer = await res.json().catch(() => null) as { id?: unknown; data?: unknown; name?: unknown; message?: unknown } | null
    if (res.ok) {
      const list = Array.isArray(answer?.data) ? answer.data as { id?: unknown }[] : [{ id: answer?.id }]
      return { ok: true, ids: list.map(d => (typeof d?.id === 'string' ? d.id : '')) }
    }
    problem = typeof answer?.name === 'string' ? answer.name : ''
    why = typeof answer?.message === 'string' ? answer.message : ''
  } catch (err) {
    why = (err as Error).message
  }
  const kind = broadcastFailureKind(status, problem)
  debugError('resend', 'status', status, problem, why)
  return { ok: false, kind, why: `${status || 'no answer'}${problem ? ` ${problem}` : ''}${why ? `: ${why}` : ''}`.slice(0, 300) }
}

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

/** A call that is made once more, a moment later, when the mail service says we are calling too fast. */
async function callResendPaced(key: string, path: '/emails' | '/emails/batch', body: unknown, name: string): Promise<ResendAnswer> {
  const first = await callResend(key, path, body, name)
  if (first.ok || first.kind !== 'rate') return first
  await wait(1500)
  return callResend(key, path, body, name)
}

// ---------- The timed job ----------

/** Why a run stopped early, as staff read it on the broadcast's page. */
const HELD_UP: Record<'quota' | 'setup' | 'rate' | 'site' | 'key', string> = {
  quota: 'The mail service (Resend) has reached the number of emails our plan allows for today or this month. The rest goes out by itself as soon as there is room again. To send it sooner, raise the plan in Resend.',
  setup: 'The mail service (Resend) refuses our key or the sending address hello@postingexpress.ai. Nothing is lost: the rest goes out as soon as that is fixed in Resend.',
  rate: 'The mail service (Resend) is asking us to slow down. The rest goes out in the next minutes.',
  site: 'Emails cannot be written: NUXT_SITE_URL is missing on the server, so their links would lead nowhere.',
  key: 'Emails cannot be sent: the Resend key is missing on the server.'
}

export interface BroadcastSendResult {
  /** People this run took from the line. */
  claimed: number
  sent: number
  /** Given up on: the mail service refused the email itself, or it could not be handed over after several tries. */
  failed: number
  /** Went wrong this time and will be tried again by a later run. */
  retried: number
  /** Put back in line untouched: no time left, the broadcast was stopped, or the mail service's limit was reached. */
  released: number
  /** Broadcasts whose last email was handled in this run. */
  finished: number
  /** Why the run stopped early. Empty when it did not. */
  heldUp: string
}

interface Claimed { r_id: string; r_broadcast: string; r_batch: number; r_solo: boolean; r_email: string; r_lang: string; r_token: string }
interface BroadcastRow { id: string; status: string; texts: unknown; cover_url: string | null; cover_alt: string; note: string }

/**
 * What each of these readers is called in a greeting, by their place in the line: the first name saved on their
 * account (Settings). Someone with no name saved is not in the answer. Null when the database could not say.
 */
async function readerNames(db: SupabaseClient, rows: Claimed[]): Promise<Map<string, string> | null> {
  const { data: who, error } = await db.from('email_broadcast_recipients').select('id, user_id').in('id', rows.map(r => r.r_id))
  if (error) { console.error('[broadcast] reader names:', error.message); return null }
  const people = ((who ?? []) as { id: string; user_id: string | null }[]).filter(p => p.user_id)
  const names = new Map<string, string>()
  if (!people.length) return names
  const { data: saved, error: failed } = await db.from('profiles').select('id, full_name').in('id', [...new Set(people.map(p => p.user_id!))])
  if (failed) { console.error('[broadcast] reader names:', failed.message); return null }
  const byUser = new Map(((saved ?? []) as { id: string; full_name: string | null }[]).map(p => [p.id, broadcastFirstName(p.full_name)]))
  for (const p of people) {
    const name = byUser.get(p.user_id!)
    if (name) names.set(p.id, name)
  }
  return names
}

const rpc = async (db: SupabaseClient, fn: string, args: Record<string, unknown>) => {
  const { error } = await db.rpc(fn, args)
  if (error) console.error(`[broadcast] ${fn}:`, error.message)
}

/**
 * One run of the job (every minute, see server/tasks/broadcast/send.ts): takes the next groups of people from the
 * line and hands their emails to the mail service. Most minutes there is nothing to send, and that costs one small
 * question to the database.
 *
 * Nobody gets an email twice: the people a run takes are marked in the database in the same step, a group is
 * always the same hundred people, and each call carries a name of its own (the broadcast and the group), which the
 * mail service remembers. A call that is repeated under the same name sends nothing again.
 */
export async function runBroadcastSend(): Promise<BroadcastSendResult> {
  const result: BroadcastSendResult = { claimed: 0, sent: 0, failed: 0, retried: 0, released: 0, finished: 0, heldUp: '' }
  const db = useAdminSupabase()

  const going = await db.from('email_broadcasts').select('id', { count: 'exact', head: true }).eq('status', 'sending')
  if (going.error) throw new Error(`email_broadcasts: ${going.error.message}`)
  if (!going.count) return result

  const holdUp = async (why: string, ids?: string[]) => {
    result.heldUp = why
    const change = db.from('email_broadcasts').update({ note: why }).eq('status', 'sending')
    const { error } = await (ids ? change.in('id', ids) : change)
    if (error) console.error('[broadcast] note:', error.message)
  }

  const key = useRuntimeConfig().resend.apiKey as string
  const site = jobSiteUrl()
  if (!key) { await holdUp(HELD_UP.key); return result }
  if (!site) { await holdUp(HELD_UP.site); return result }

  const started = Date.now()
  const timeLeft = () => Date.now() - started < BROADCAST_SEND.runSeconds * 1000
  const { data, error } = await db.rpc('claim_broadcast_recipients', { p_batches: BROADCAST_SEND.batchesPerRun })
  if (error) throw new Error(`claim_broadcast_recipients: ${error.message}`)
  const claimed = (data ?? []) as Claimed[]
  result.claimed = claimed.length

  // The groups in the order they were taken: the broadcast that was sent first goes first.
  const groups = new Map<string, Claimed[]>()
  for (const row of claimed) {
    const name = `${row.r_broadcast}:${row.r_batch}`
    groups.set(name, [...(groups.get(name) ?? []), row])
  }

  const mails = new Map<string, BroadcastMail>()
  const moved = new Set<string>()
  let stopped = false

  const release = async (rows: Claimed[]) => {
    if (!rows.length) return
    result.released += rows.length
    await rpc(db, 'broadcast_release', { p_ids: rows.map(r => r.r_id) })
  }
  /** `max` 1: the email itself was refused, so trying again would not help. */
  const again = async (rows: Claimed[], why: string, max: number = BROADCAST_SEND.maxTries) => {
    if (!rows.length) return
    if (max === 1) result.failed += rows.length
    else result.retried += rows.length
    await rpc(db, 'broadcast_retry', { p_ids: rows.map(r => r.r_id), p_error: why, p_max: max })
  }
  const done = async (rows: Claimed[], ids: string[]) => {
    result.sent += rows.length
    await rpc(db, 'broadcast_mark_sent', { p_ids: rows.map(r => r.r_id), p_resend_ids: rows.map((_, i) => ids[i] ?? '') })
  }
  /** The mail service will not take anything more right now: the run ends and says why on the broadcast's page. */
  const stop = async (kind: 'quota' | 'setup' | 'rate', broadcast: string, rows: Claimed[]) => {
    stopped = true
    await release(rows)
    await holdUp(HELD_UP[kind], [broadcast])
  }

  let first = true
  for (const rows of groups.values()) {
    const broadcast = rows[0]!.r_broadcast
    if (stopped || !timeLeft()) { await release(rows); continue }

    // Read again for every group: staff may have pressed Stop a moment ago.
    const { data: found, error: failed } = await db.from('email_broadcasts').select('id, status, texts, cover_url, cover_alt, note').eq('id', broadcast).maybeSingle()
    const row = found as BroadcastRow | null
    if (failed || !row || row.status !== 'sending') { await release(rows); continue }

    const content: BroadcastContent = {
      id: row.id, texts: readBroadcastTexts(row.texts),
      cover: row.cover_url ? { url: row.cover_url, alt: row.cover_alt } : null
    }
    if (broadcastSendProblem(content.texts)) { await again(rows, 'The broadcast has no text to send.', 1); continue }
    // Only a broadcast that greets by name asks for the names. When they cannot be read, the group waits for a
    // later run: better late than "Hi," to someone whose name we know.
    const names = broadcastUsesName(content.texts) ? await readerNames(db, rows) : new Map<string, string>()
    if (!names) { await again(rows, 'The names of the readers could not be read.'); continue }
    const mailFor = (r: Claimed) => {
      const called = names.get(r.r_id) ?? ''
      const name = `${broadcast}:${r.r_lang}:${called ? 'named' : 'plain'}`
      let mail = mails.get(name)
      if (!mail) mails.set(name, mail = buildBroadcastMail(content, r.r_lang, site, broadcastLinks(site), !!called))
      return personalBroadcastMail(mail, site, r.r_email, r.r_token, called)
    }

    if (!first) await wait(BROADCAST_SEND.pauseMs)
    first = false

    let solo = rows.some(r => r.r_solo)
    if (!solo) {
      const answer = await callResendPaced(key, '/emails/batch', rows.map(mailFor), `broadcast-${broadcast}-${rows[0]!.r_batch}`)
      if (answer.ok) { await done(rows, answer.ids); moved.add(broadcast); continue }
      if (answer.kind === 'retry') { await again(rows, answer.why); continue }
      if (answer.kind === 'quota' || answer.kind === 'setup' || answer.kind === 'rate') { await stop(answer.kind, broadcast, rows); continue }
      // The group was refused as a whole, most often for one address in it. Its people are sent one by one from
      // now on, so the one email that is wrong fails alone.
      console.warn(`[broadcast] ${broadcast} group ${rows[0]!.r_batch} refused (${answer.why}): sending one by one`)
      const { error: marked } = await db.from('email_broadcast_recipients').update({ solo: true }).in('id', rows.map(r => r.r_id))
      if (marked) console.error('[broadcast] solo:', marked.message)
      solo = true
    }

    for (let i = 0; i < rows.length; i++) {
      const one = rows[i]!
      if (!timeLeft()) { await release(rows.slice(i)); break }
      if (i) await wait(BROADCAST_SEND.pauseMs)
      const answer = await callResendPaced(key, '/emails', mailFor(one), `broadcast-${one.r_id}`)
      if (answer.ok) { await done([one], answer.ids); moved.add(broadcast); continue }
      if (answer.kind === 'retry') { await again([one], answer.why); continue }
      if (answer.kind === 'quota' || answer.kind === 'setup' || answer.kind === 'rate') { await stop(answer.kind, broadcast, rows.slice(i)); break }
      await again([one], answer.why, 1)
    }
  }

  // What held a broadcast up before is over once its emails go out again.
  if (!stopped && moved.size) {
    const { error: cleared } = await db.from('email_broadcasts').update({ note: '' }).in('id', [...moved]).neq('note', '')
    if (cleared) console.error('[broadcast] note:', cleared.message)
  }
  const { data: finished, error: notFinished } = await db.rpc('finish_broadcasts')
  if (notFinished) console.error('[broadcast] finish_broadcasts:', notFinished.message)
  result.finished = ((finished ?? []) as unknown[]).length
  return result
}

// ---------- Unsubscribing ----------

/**
 * Someone used the unsubscribe link of a broadcast email: their login gets no more broadcasts. False when the
 * link is not one of ours. Receipts, password links and answers to their own questions still reach them.
 */
export async function unsubscribeFromBroadcasts(token: string): Promise<boolean> {
  if (!isBroadcastToken(token)) return false
  const { data, error } = await useAdminSupabase().rpc('broadcast_unsubscribe', { p_token: token })
  if (error) throw new Error(`broadcast_unsubscribe: ${error.message}`)
  return data === true
}

/** "Undo" on the page the unsubscribe link opens. False when the link is not one of ours. */
export async function resubscribeToBroadcasts(token: string): Promise<boolean> {
  if (!isBroadcastToken(token)) return false
  const { data, error } = await useAdminSupabase().rpc('broadcast_resubscribe', { p_token: token })
  if (error) throw new Error(`broadcast_resubscribe: ${error.message}`)
  return data === true
}

// ---------- Email preferences ----------

/**
 * What the email preferences page shows for the person a link belongs to:
 *   `found`   the link is one of ours, and the login it was sent to still exists;
 *   `news`    they get broadcasts (greetings and news);
 *   `locked`  they do not, and cannot switch them on here: an email to them bounced, or they marked one as spam;
 *   `email`   their address with most of it hidden, so they can tell which account this is.
 */
export interface EmailPreferences { found: boolean; news: boolean; locked: boolean; email: string }
const NO_PREFERENCES: EmailPreferences = { found: false, news: false, locked: false, email: '' }

/** "jo•••@example.com": enough to recognise one's own address, not enough to learn someone else's. */
const hiddenEmail = (email: string) => {
  const at = email.lastIndexOf('@')
  return at < 1 ? '' : `${email.slice(0, Math.min(2, at))}•••${email.slice(at)}`
}

export async function emailPreferences(token: string): Promise<EmailPreferences> {
  if (!isBroadcastToken(token)) return NO_PREFERENCES
  const db = useAdminSupabase()
  const { data: who, error } = await db.from('email_broadcast_recipients').select('user_id, email').eq('token', token).maybeSingle()
  if (error) throw new Error(`email_broadcast_recipients: ${error.message}`)
  const person = who as { user_id: string | null; email: string } | null
  if (!person?.user_id) return NO_PREFERENCES
  const { data: out, error: failed } = await db.from('email_optouts').select('reason').eq('user_id', person.user_id).maybeSingle()
  if (failed) throw new Error(`email_optouts: ${failed.message}`)
  const reason = (out as { reason: string } | null)?.reason ?? ''
  return { found: true, news: !reason, locked: !!reason && reason !== 'unsubscribed', email: hiddenEmail(person.email) }
}

/** The switch on the email preferences page: broadcasts on or off for the person the link belongs to. */
export async function setEmailPreferences(token: string, news: boolean): Promise<EmailPreferences> {
  const done = news ? await resubscribeToBroadcasts(token) : await unsubscribeFromBroadcasts(token)
  return done ? emailPreferences(token) : NO_PREFERENCES
}

// ---------- What the mail service tells us afterwards ----------

/** The events of Resend's webhook that concern a broadcast (see server/api/resend/webhook.post.ts). */
export const BROADCAST_WEBHOOK_EVENTS: readonly string[] = ['email.bounced', 'email.complained']

/**
 * An email bounced or was marked as spam. When it was one of a broadcast, that person counts as failed (a bounce),
 * and gets no later broadcast (a complaint, or an address that does not exist). Returns what was done, for the log.
 */
export async function broadcastFeedback(type: string, data: unknown): Promise<'bounce' | 'complaint' | 'ignored'> {
  const d = data && typeof data === 'object' ? data as { email_id?: unknown; bounce?: { type?: unknown; message?: unknown } } : {}
  const id = typeof d.email_id === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(d.email_id) ? d.email_id : ''
  const kind = type === 'email.bounced' ? 'bounce' : type === 'email.complained' ? 'complaint' : ''
  if (!id || !kind) return 'ignored'
  const detail = typeof d.bounce?.message === 'string' ? d.bounce.message.replace(/\s+/g, ' ').trim().slice(0, 200) : ''
  // "Permanent": the address does not exist. A full mailbox or a server that is down is "Transient".
  const forGood = kind === 'bounce' && String(d.bounce?.type ?? '').toLowerCase() === 'permanent'
  const { data: ours, error } = await useAdminSupabase().rpc('broadcast_feedback', { p_resend_id: id, p_kind: kind, p_detail: detail, p_for_good: forGood })
  if (error) throw new Error(`broadcast_feedback: ${error.message}`)
  return ours === true ? kind : 'ignored'
}
