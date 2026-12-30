import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'
import { formatTicketNo, sendTicketForwardEmail, sendTicketReplyEmail } from '../email.service'

/**
 * The admin Inbox: the questions customers send from the help bubble, the Contact page and by email (`support_tickets`),
 * the replies staff send back from here and the customer's answers to those (`support_ticket_replies`).
 * Email comes in through server/services/inbound.service.ts.
 * Every question is saved with the mailbox it was sent to (hello@, support@, billing@, ...). A staff member only ever
 * gets the mailboxes they have (see `staffInboxes`): the mailbox is checked here, on the server, for every list, every
 * conversation, every reply and every change, so choosing another one in the address bar returns nothing.
 *
 * Unread is shared by the team: a question is unread when the customer wrote and nobody who has the mailbox has
 * opened it since. Opening it or replying makes it read for everyone; anyone can turn it back to unread.
 *
 * A reply can carry files (`support_ticket_attachments`, the private `inbox-attachments` bucket). The browser sends
 * each file straight to storage with a one-time address from here (the server never receives the bytes: Vercel
 * refuses request bodies over 4.5 MB). When the reply is sent the server reads the files back from storage, checks
 * them, and emails them. The rules are in shared/utils/inboxAttachments.ts.
 */

const page = z.coerce.number().int().min(1).max(10_000).default(1)
const pageSize = z.coerce.number().int().min(1).max(100).default(25)
const TICKET_STATUSES = ['open', 'pending', 'closed'] as const

export const adminInboxQuery = z.object({
  /** One mailbox, or 'all' for every mailbox the person has together. */
  inbox: z.enum(['all', ...STAFF_INBOX_IDS]).optional(),
  status: z.enum(TICKET_STATUSES).optional(),
  /** '1': only the unread ones. */
  unread: z.literal('1').optional(),
  q: z.string().trim().max(100).optional().transform(v => v || undefined),
  page,
  pageSize
})

export const ticketStatusSchema = z.object({ status: z.enum(TICKET_STATUSES) })

export const ticketReadSchema = z.object({ read: z.boolean() })

export const ticketForwardSchema = z.object({
  to: z.string().trim().toLowerCase().pipe(z.email({ error: 'Please enter a valid email address.' }).max(254)),
  note: z.string().trim().max(STAFF_FORWARD_NOTE_MAX, { error: `A note can be ${STAFF_FORWARD_NOTE_MAX.toLocaleString('en')} characters at most.` }).default('')
})

export const ticketReplySchema = z.object({
  body: z.string().trim().min(1, { error: 'Please write your reply first.' })
    .max(STAFF_REPLY_MAX, { error: `A reply can be ${STAFF_REPLY_MAX.toLocaleString('en')} characters at most.` }),
  /** The staff member's own words, when `body` is a translation of them (the "Translate reply" button). Never emailed. */
  original: z.string().trim().max(STAFF_REPLY_MAX).optional().transform(v => v || undefined),
  /** The files to send along: the ids `startTicketAttachment` gave out, in the order they were attached. */
  attachments: z.array(z.uuid()).max(INBOX_ATTACH_MAX_FILES, { error: `One reply can carry ${INBOX_ATTACH_MAX_FILES} files at most.` })
    .default([]).transform(ids => [...new Set(ids)])
})

/** What the browser says about a file before it sends it: its name, what the browser calls it, and its size. */
export const ticketAttachSchema = z.object({
  name: z.string().trim().min(1, { error: 'The file has no name.' }).max(300, { error: 'The file name is too long.' }),
  contentType: z.string().trim().max(150).default(''),
  sizeBytes: z.number({ error: 'The file is empty.' }).int().positive({ error: 'The file is empty.' })
})

// `support_ticket_replies(count)` is how many messages followed the question, counted by the database in the same request.
const COLUMNS = 'id, ticket_no, user_id, name, email, message, topic, routed_to, page, status, created_at, source, subject, message_id, sender_unverified, last_customer_at, last_staff_at, unread, support_ticket_replies(count)'
interface TicketRow {
  id: string; ticket_no: number; user_id: string | null; name: string | null; email: string; message: string
  topic: string; routed_to: string | null; page: string | null; status: AdminTicket['status']; created_at: string
  source: AdminTicket['source']; subject: string | null; message_id: string | null; sender_unverified: boolean
  last_customer_at: string; last_staff_at: string | null; unread: boolean
  support_ticket_replies?: { count: number }[]
}
type Inbox = typeof STAFF_INBOXES[number]

const REPLY_COLUMNS = 'id, body, original_body, sent_from, from_customer, staff_email, staff_role, message_id, created_at'
interface ReplyRow {
  id: string; body: string; original_body: string | null; sent_from: string; from_customer: boolean; staff_email: string | null
  staff_role: string | null; message_id: string | null; created_at: string
}

// A customer's message in a staff member's language (see inboxTranslate.ts, which makes them).
const TRANSLATION_COLUMNS = 'message_id, lang, source_lang, body, cut'
export interface TranslationRow { message_id: string; lang: string; source_lang: string; body: string | null; cut: boolean }

const FORWARD_COLUMNS = 'id, sent_to, note, sent_from, staff_email, staff_role, created_at'
interface ForwardRow { id: string; sent_to: string; note: string; sent_from: string; staff_email: string; staff_role: string | null; created_at: string }

// A file of a reply. `reply_id` is empty while it waits in the reply box, and set once its reply was emailed.
const ATTACHMENT_COLUMNS = 'id, reply_id, file_name, content_type, size_bytes, path'
interface AttachmentRow { id: string; reply_id: string | null; file_name: string; content_type: string; size_bytes: number | string; path: string }

const inboxOf = (email: string | null) => STAFF_INBOXES.find(i => i.email === email)

/** Who wrote last: nobody answered yet, staff did, or the customer wrote again after our last reply. */
const lastWord = (r: TicketRow): AdminTicket['lastWord'] =>
  !r.last_staff_at ? 'none' : new Date(r.last_customer_at) > new Date(r.last_staff_at) ? 'customer' : 'staff'

function toTicket(r: TicketRow, inbox: Inbox): AdminTicket {
  return {
    id: r.id, ticketNo: formatTicketNo(r.ticket_no), userId: r.user_id, name: r.name, email: r.email, message: r.message,
    topic: getSupportTopic(r.topic).label, page: r.page, inbox: inbox.id, inboxEmail: inbox.email,
    source: r.source, subject: r.subject, senderUnverified: r.sender_unverified,
    replies: r.support_ticket_replies?.[0]?.count ?? 0, lastWord: lastWord(r), lastCustomerAt: r.last_customer_at,
    unread: r.unread, status: r.status, createdAt: r.created_at
  }
}
const toAttachment = (r: AttachmentRow): AdminTicketAttachment => ({ id: r.id, name: r.file_name, sizeBytes: Number(r.size_bytes), contentType: r.content_type })
const toReply = (r: ReplyRow, files: AttachmentRow[] = []): AdminTicketReply => ({
  id: r.id, body: r.body, fromCustomer: r.from_customer, author: r.from_customer ? r.sent_from : (r.staff_email ?? ''),
  role: isStaffRole(r.staff_role) ? r.staff_role : null, sentFrom: r.sent_from,
  original: r.from_customer ? null : r.original_body, attachments: files.map(toAttachment), createdAt: r.created_at
})
export const toTranslation = (r: TranslationRow): AdminTicketTranslation[] =>
  (isInboxLang(r.lang) ? [{ messageId: r.message_id, lang: r.lang, from: r.source_lang, text: r.body, cut: r.cut }] : [])
const toForward = (r: ForwardRow): AdminTicketForward => ({
  id: r.id, to: r.sent_to, note: r.note, author: r.staff_email, role: isStaffRole(r.staff_role) ? r.staff_role : null,
  sentFrom: r.sent_from, createdAt: r.created_at
})

/**
 * The mailboxes to show: the one asked for, or every mailbox the person has ('all', also when nothing was asked for).
 * Throws when the one asked for is not theirs.
 */
function pickInboxes(staff: Staff, wanted: StaffInboxId | 'all' | undefined) {
  const mine = STAFF_INBOXES.filter(i => staff.inboxes.includes(i.id))
  if (!mine.length) throw createError({ statusCode: 403, message: 'No inbox has been given to you yet. Ask a super admin.' })
  // With a single mailbox, "all" and that mailbox are the same thing.
  if (!wanted || wanted === 'all') return mine.length > 1 ? { shown: 'all' as const, inboxes: mine, mine } : { shown: mine[0]!.id, inboxes: mine, mine }
  const inbox = mine.find(i => i.id === wanted)
  if (!inbox) throw createError({ statusCode: 403, message: 'This inbox is not one of yours. Ask a super admin.' })
  return { shown: inbox.id, inboxes: [inbox], mine }
}

/**
 * Questions of one mailbox, or of all the person's mailboxes, with how many are waiting in each mailbox.
 * The one the customer wrote in most recently comes first, so an answer to an old question is not buried.
 */
export async function listInbox(event: H3Event, staff: Staff, q: z.output<typeof adminInboxQuery>): Promise<AdminInboxPage> {
  const { shown, inboxes, mine } = pickInboxes(staff, q.inbox)
  const db = useAdminSupabase(event)

  let query = db.from('support_tickets').select(COLUMNS, { count: 'exact' }).in('routed_to', inboxes.map(i => i.email))
  if (q.status) query = query.eq('status', q.status)
  if (q.unread) query = query.eq('unread', true)
  if (q.q) {
    // Characters that mean something in a filter or a pattern are dropped, so a search cannot change the filter itself.
    const text = q.q.replace(/[%_,()*\\"]/g, ' ').trim()
    if (text) query = query.or(`email.ilike.%${text}%,name.ilike.%${text}%,message.ilike.%${text}%,subject.ilike.%${text}%`)
  }
  const from = (q.page - 1) * q.pageSize
  const [list, unread, ...counts] = await Promise.all([
    query.order('last_customer_at', { ascending: false }).order('created_at', { ascending: false }).range(from, from + q.pageSize - 1),
    countUnread(event, staff),
    ...mine.map(i => db.from('support_tickets').select('id', { count: 'exact', head: true }).eq('routed_to', i.email).eq('status', 'open'))
  ])
  if (list.error) dbError(list.error, 'list inbox')
  for (const c of counts) if (c.error) dbError(c.error, 'count inbox')

  return {
    inbox: shown,
    mailboxes: mine.map((i, n) => ({ id: i.id, email: i.email, label: i.label, open: counts[n]?.count ?? 0 })),
    unread,
    rows: (list.data as unknown as TicketRow[]).flatMap((r) => {
      const inbox = inboxOf(r.routed_to)
      return inbox ? [toTicket(r, inbox)] : []
    }),
    total: list.count ?? 0, page: q.page, pageSize: q.pageSize
  }
}

/** How many unread questions the person has in all their mailboxes: the number next to "Inbox" in the admin menu. */
export async function countUnread(event: H3Event, staff: Staff): Promise<number> {
  const mine = STAFF_INBOXES.filter(i => staff.inboxes.includes(i.id))
  if (!mine.length) return 0
  const { count, error } = await useAdminSupabase(event).from('support_tickets').select('id', { count: 'exact', head: true })
    .in('routed_to', mine.map(i => i.email)).eq('unread', true)
  if (error) dbError(error, 'count unread')
  return count ?? 0
}

/** One question, only for someone who has the mailbox it was sent to. */
export async function loadTicket(event: H3Event, staff: Staff, id: string): Promise<{ ticket: TicketRow, inbox: Inbox }> {
  const { data, error } = await useAdminSupabase(event).from('support_tickets').select(COLUMNS).eq('id', id).maybeSingle()
  if (error) dbError(error, 'load ticket')
  const ticket = data as unknown as TicketRow | null
  const inbox = inboxOf(ticket?.routed_to ?? null)
  // Someone without the mailbox is told the same as for a question that does not exist.
  if (!ticket || !inbox || !staff.inboxes.includes(inbox.id)) throw createError({ statusCode: 404, message: 'Question not found.' })
  return { ticket, inbox }
}

export async function loadReplies(event: H3Event, ticketId: string): Promise<ReplyRow[]> {
  const { data, error } = await useAdminSupabase(event).from('support_ticket_replies').select(REPLY_COLUMNS)
    .eq('ticket_id', ticketId).order('created_at', { ascending: true }).limit(500)
  if (error) dbError(error, 'load replies')
  return data as ReplyRow[]
}

/** The files that went out with the replies of one conversation, listed under the reply each was sent with. */
async function loadSentFiles(event: H3Event, ticketId: string): Promise<Map<string, AttachmentRow[]>> {
  const { data, error } = await useAdminSupabase(event).from('support_ticket_attachments').select(ATTACHMENT_COLUMNS)
    .eq('ticket_id', ticketId).not('reply_id', 'is', null).order('created_at', { ascending: true }).limit(2500)
  if (error) dbError(error, 'load reply files')
  const byReply = new Map<string, AttachmentRow[]>()
  for (const row of data as AttachmentRow[]) byReply.set(row.reply_id!, [...(byReply.get(row.reply_id!) ?? []), row])
  return byReply
}

async function loadForwards(event: H3Event, ticketId: string): Promise<ForwardRow[]> {
  const { data, error } = await useAdminSupabase(event).from('support_ticket_forwards').select(FORWARD_COLUMNS)
    .eq('ticket_id', ticketId).order('created_at', { ascending: true }).limit(200)
  if (error) dbError(error, 'load forwards')
  return data as ForwardRow[]
}

/** The translations of one conversation's messages into one language that were already made and saved. */
export async function loadTranslations(event: H3Event, ticketId: string, lang: InboxLangId): Promise<TranslationRow[]> {
  const { data, error } = await useAdminSupabase(event).from('support_ticket_translations').select(TRANSLATION_COLUMNS)
    .eq('ticket_id', ticketId).eq('lang', lang).limit(600)
  if (error) dbError(error, 'load translations')
  return data as TranslationRow[]
}

/** The name under which a staff member's presses of the Translate buttons are counted (see take_rate in the database). */
export const inboxTranslateKey = (staffId: string) => `inbox-translate:${staffId}`

/** What Inbox translation has cost the company so far this calendar month (UTC), in USD. */
export async function inboxTranslateSpent(event: H3Event): Promise<number> {
  const { data, error } = await useAdminSupabase(event).rpc('inbox_translate_spent')
  if (error) dbError(error, 'read translation spending')
  return Number(data ?? 0)
}

/**
 * Whether this staff member can still translate: the presses they have left today, and whether the company's limit
 * for the month is used up (see INBOX_TRANSLATE). The page shows it; the server checks it again at every press.
 */
export async function inboxTranslateState(event: H3Event, staff: Staff): Promise<AdminInboxTranslateState> {
  const [spent, presses] = await Promise.all([
    inboxTranslateSpent(event),
    useAdminSupabase(event).from('rate_counters').select('n, reset_at').eq('key', inboxTranslateKey(staff.id)).maybeSingle()
  ])
  if (presses.error) dbError(presses.error, 'read translation presses')
  const row = presses.data as { n: number; reset_at: string } | null
  // A count whose day is over no longer counts: the next press starts a new day.
  const running = row && Date.parse(row.reset_at) > Date.now() ? row : null
  return {
    left: Math.max(0, INBOX_TRANSLATE.pressesPerDay - (running?.n ?? 0)),
    resetAt: running?.reset_at ?? null,
    // A figure that cannot be read as a number counts as "used up": nothing is spent on a limit we cannot check.
    capReached: !(spent < INBOX_TRANSLATE.monthlyCapUsd)
  }
}

/**
 * The same, for showing only: when it cannot be read, the buttons stay on. Nothing is spent because of that, since
 * a press reads the limits again itself and refuses when it cannot.
 */
export const inboxTranslateStateToShow = (event: H3Event, staff: Staff): Promise<AdminInboxTranslateState> =>
  inboxTranslateState(event, staff).catch(() => ({ left: INBOX_TRANSLATE.pressesPerDay, resetAt: null, capReached: false }))

/**
 * The conversation: the customer's question, every reply sent from the Inbox and every answer they emailed, oldest
 * first, and where it was forwarded to.
 *
 * With `?lang=` in the address (the language the staff member reads in), the translations already saved in that
 * language come along, so a conversation someone translated before shows them at once, at no cost. Translation is an
 * extra: if its part cannot be read, the conversation still opens, and a press of Translate checks the limits again.
 */
export async function getTicketThread(event: H3Event, staff: Staff, id: string): Promise<AdminTicketThread> {
  const { ticket, inbox } = await loadTicket(event, staff, id)
  const lang = getQuery(event).lang
  const [replies, files, forwards, translations, translate] = await Promise.all([
    loadReplies(event, id),
    loadSentFiles(event, id),
    loadForwards(event, id),
    isInboxLang(lang) ? loadTranslations(event, id, lang).catch(() => []) : [],
    inboxTranslateStateToShow(event, staff)
  ])
  return {
    ticket: toTicket(ticket, inbox), replies: replies.map(r => toReply(r, files.get(r.id))), forwards: forwards.map(toForward),
    translations: translations.flatMap(toTranslation), translate
  }
}

/**
 * Marks a question as read (someone opened it) or turns it back to unread, for everyone who has the mailbox.
 * Not kept in Staff activity: it changes nothing for the customer, and opening a question would fill the log.
 */
export async function setTicketRead(event: H3Event, staff: Staff, id: string, read: boolean): Promise<AdminTicket> {
  const { ticket, inbox } = await loadTicket(event, staff, id)
  if (ticket.unread === !read) return toTicket(ticket, inbox)
  const { data, error } = await useAdminSupabase(event).from('support_tickets').update({ unread: !read }).eq('id', id).select(COLUMNS).single()
  if (error) dbError(error, 'mark ticket read')
  return toTicket(data as unknown as TicketRow, inbox)
}

/** Marks a question open, waiting or closed. Only for someone who has the mailbox it was sent to. */
export async function setTicketStatus(event: H3Event, staff: Staff, id: string, status: AdminTicket['status']): Promise<AdminTicket> {
  const { ticket, inbox } = await loadTicket(event, staff, id)
  if (ticket.status === status) return toTicket(ticket, inbox)

  const { data, error } = await useAdminSupabase(event).from('support_tickets').update({ status }).eq('id', id).select(COLUMNS).single()
  if (error) dbError(error, 'update ticket')
  await logAdmin(event, staff, 'ticket.status', null, { ticket: formatTicketNo(ticket.ticket_no), inbox: inbox.email, from: ticket.status, to: status })
  return toTicket(data as unknown as TicketRow, inbox)
}

// ---------- Files sent along with a reply ----------

/** A file that was added to a reply box more than a day ago and never sent: nobody is still writing that reply. */
const ATTACH_WAIT_MS = 24 * 3600_000
/** The most files one person can have waiting on one question. Far more than a reply carries: it only stops a script. */
const ATTACH_WAITING_MAX = 20

/** Removes the files that were added to a reply and never sent. A leftover harms nobody, so this never fails an upload. */
async function clearUnsentFiles(event: H3Event): Promise<void> {
  const db = useAdminSupabase(event)
  const { data, error } = await db.from('support_ticket_attachments').select('id, path').is('reply_id', null)
    .lt('created_at', new Date(Date.now() - ATTACH_WAIT_MS).toISOString()).limit(100)
  if (error || !data?.length) return
  const rows = data as { id: string; path: string }[]
  await db.storage.from(INBOX_ATTACH_BUCKET).remove(rows.map(r => r.path))
  // `reply_id` is asked for again: a reply that was sent in this very moment keeps its file.
  await db.from('support_ticket_attachments').delete().in('id', rows.map(r => r.id)).is('reply_id', null)
}

/**
 * Step 1 of attaching a file to a reply: the file gets its place, and the browser gets a one-time address to send it
 * to. Nothing is emailed here. The file is read back and checked when the reply is sent (see `filesToSend`).
 */
export async function startTicketAttachment(event: H3Event, staff: Staff, id: string, input: z.output<typeof ticketAttachSchema>): Promise<AdminAttachmentUpload> {
  await loadTicket(event, staff, id)
  const problem = attachFileProblem(input.name, input.sizeBytes, input.contentType)
  if (problem) throw createError({ statusCode: 400, message: problem })
  const type = attachTypeOf(input.name, input.contentType)!
  const db = useAdminSupabase(event)
  await clearUnsentFiles(event).catch(err => console.warn('[inbox] clear unsent files:', (err as Error).message))

  const waiting = await db.from('support_ticket_attachments').select('id', { count: 'exact', head: true }).eq('ticket_id', id).eq('staff_id', staff.id).is('reply_id', null)
  if (waiting.error) dbError(waiting.error, 'count waiting reply files')
  if ((waiting.count ?? 0) >= ATTACH_WAITING_MAX) {
    throw createError({ statusCode: 429, message: 'Too many files are waiting on this reply. Send the reply, or try again tomorrow.' })
  }

  const fileId = randomUUID()
  const row = { id: fileId, reply_id: null, file_name: cleanAttachName(input.name, type), content_type: type.type, size_bytes: input.sizeBytes, path: `${id}/${fileId}.${type.ext}` }
  const { error } = await db.from('support_ticket_attachments').insert({ ...row, ticket_id: id, staff_id: staff.id, staff_email: staff.email })
  if (error) dbError(error, 'start reply file')

  const { data, error: addressError } = await db.storage.from(INBOX_ATTACH_BUCKET).createSignedUploadUrl(row.path)
  if (addressError || !data) {
    console.error('[inbox] upload address:', addressError?.message)
    await db.from('support_ticket_attachments').delete().eq('id', fileId)
    throw createError({ statusCode: 502, message: 'The file storage did not answer. Please try again in a moment.' })
  }
  return { attachment: toAttachment(row), url: data.signedUrl }
}

/**
 * Takes a file off a reply that has not been sent yet. Only the person who attached it can, and a file that already
 * went out with a reply stays: it is part of what the customer got.
 */
export async function removeTicketAttachment(event: H3Event, staff: Staff, id: string, fileId: string): Promise<void> {
  await loadTicket(event, staff, id)
  const db = useAdminSupabase(event)
  const { data, error } = await db.from('support_ticket_attachments').delete()
    .eq('id', fileId).eq('ticket_id', id).eq('staff_id', staff.id).is('reply_id', null).select('path')
  if (error) dbError(error, 'remove reply file')
  const paths = (data as { path: string }[]).map(r => r.path)
  if (!paths.length) return
  const { error: storageError } = await db.storage.from(INBOX_ATTACH_BUCKET).remove(paths)
  if (storageError) console.error('[inbox] remove reply file from storage:', storageError.message)
}

/** An address one file can be downloaded from, for one minute. Only for someone who has the mailbox of its question. */
export async function ticketAttachmentUrl(event: H3Event, staff: Staff, id: string, fileId: string): Promise<string> {
  await loadTicket(event, staff, id)
  const db = useAdminSupabase(event)
  const { data, error } = await db.from('support_ticket_attachments').select('file_name, path').eq('id', fileId).eq('ticket_id', id).maybeSingle()
  if (error) dbError(error, 'load reply file')
  const row = data as { file_name: string; path: string } | null
  if (!row) throw createError({ statusCode: 404, message: 'This file no longer exists.' })
  const signed = await db.storage.from(INBOX_ATTACH_BUCKET).createSignedUrl(row.path, 60)
  if (signed.error || !signed.data) {
    console.error('[inbox] download address:', signed.error?.message)
    throw createError({ statusCode: 502, message: 'The file storage did not answer. Please try again in a moment.' })
  }
  // `download`: the browser saves the file under its own name and never opens it inside our website. The name is
  // added here and not by the storage library, which encodes it twice: "請求書.pdf" was then saved as "%E8%AB%8B….pdf"
  // (scripts/test-inbox-attachments-sql.mjs checks the name that arrives).
  const address = new URL(signed.data.signedUrl)
  address.searchParams.set('download', row.file_name)
  return address.toString()
}

interface FileToSend { row: AttachmentRow; bytes: Buffer }

/**
 * The files of a reply that is about to be sent, read back from storage. The server looks at the files themselves,
 * not at what the browser said about them: each must have arrived, be no larger than allowed, and really be the
 * kind of file its name says, so a program never reaches a customer under a document's name.
 */
async function filesToSend(event: H3Event, staff: Staff, ticketId: string, ids: string[]): Promise<FileToSend[]> {
  if (!ids.length) return []
  const db = useAdminSupabase(event)
  // Only files this person attached to this question, and that have not gone out with another reply.
  const { data, error } = await db.from('support_ticket_attachments').select(ATTACHMENT_COLUMNS)
    .in('id', ids).eq('ticket_id', ticketId).eq('staff_id', staff.id).is('reply_id', null)
  if (error) dbError(error, 'load reply files to send')
  const found = data as AttachmentRow[]
  const rows = ids.flatMap(id => found.filter(r => r.id === id))
  if (rows.length !== ids.length) {
    throw createError({ statusCode: 409, message: 'One of the attached files is no longer there. Take the files off the reply and attach them again.' })
  }

  const bucket = db.storage.from(INBOX_ATTACH_BUCKET)
  const files = await Promise.all(rows.map(async (row): Promise<FileToSend> => {
    const { data: blob, error: readError } = await bucket.download(row.path)
    if (readError || !blob?.size) {
      throw createError({ statusCode: 409, message: `"${row.file_name}" did not arrive. Take it off the reply and attach it again.` })
    }
    return { row, bytes: Buffer.from(await blob.arrayBuffer()) }
  }))

  for (const { row, bytes } of files) {
    if (bytes.length > INBOX_ATTACH_MAX_BYTES) {
      throw createError({ statusCode: 400, message: `"${row.file_name}" is ${fileSizeText(bytes.length)}. A file can be ${fileSizeText(INBOX_ATTACH_MAX_BYTES)} at most.` })
    }
    const type = INBOX_ATTACH_TYPES.find(t => t.type === row.content_type)
    if (!type || !attachLooksLike(type, bytes)) {
      logSecurity(event, 'upload_refused', { email: staff.email, detail: { attachmentId: row.id, contentType: row.content_type, reason: 'An Inbox reply file is not the kind its name says' } })
      throw createError({ statusCode: 400, message: `"${row.file_name}" is not really a ${type?.label ?? 'known'} file. Take it off the reply, save it again in that format, and attach it again.` })
    }
  }
  const problem = attachListProblem(files.map(f => f.bytes.length))
  if (problem) throw createError({ statusCode: 400, message: problem })
  return files
}

/**
 * Emails a reply to the customer from the mailbox their question was sent to, with its files, and keeps it with the
 * question. The email goes first: a reply is only saved once it really went out, so the conversation never shows an
 * answer the customer did not get. The question then counts as answered ("Waiting"), which takes it out of the open ones.
 */
export async function replyToTicket(event: H3Event, staff: Staff, id: string, input: z.output<typeof ticketReplySchema>): Promise<AdminTicketThread> {
  const { ticket, inbox } = await loadTicket(event, staff, id)
  const db = useAdminSupabase(event)
  const ref = formatTicketNo(ticket.ticket_no)
  // Checked before anything is emailed: a file that cannot go stops the whole reply, so it is never sent half.
  const files = await filesToSend(event, staff, id, input.attachments)
  // The customer's most recent email, when they wrote by email: our reply is filed under it in their mail app.
  const theirLast = (await loadReplies(event, id)).filter(r => r.from_customer && r.message_id).pop()

  await sendTicketReplyEmail(event, {
    ticketNo: ticket.ticket_no, name: ticket.name, email: ticket.email, question: ticket.message, askedAt: ticket.created_at,
    reply: input.body, inbox: inbox.email, team: inbox.team, subject: ticket.subject, inReplyTo: theirLast?.message_id ?? ticket.message_id,
    files: files.map(f => ({ filename: f.row.file_name, content: f.bytes }))
  })

  // When the reply was translated before sending, the staff member's own words are kept next to what was emailed,
  // so teammates can read what was said.
  const original = input.original && input.original !== input.body ? input.original : null
  const { data: saved, error } = await db.from('support_ticket_replies')
    .insert({ ticket_id: id, body: input.body, original_body: original, sent_from: inbox.email, staff_id: staff.id, staff_email: staff.email, staff_role: staff.role })
    .select('id').single()
  if (error) {
    console.error(`[inbox] the reply to ${ref} was emailed but could not be saved:`, error.message)
    throw createError({ statusCode: 500, message: `Your reply was emailed to the customer, but it could not be saved here. Do not send it again.` })
  }

  // The files now belong to the reply, with the size they really have. The reply is out either way: a file that
  // could not be filed under it is only logged, and is cleared with the unsent ones a day later.
  const replyId = (saved as { id: string }).id
  const filed = await Promise.all(files.map(f => db.from('support_ticket_attachments').update({ reply_id: replyId, size_bytes: f.bytes.length }).eq('id', f.row.id)))
  for (const f of filed) if (f.error) console.error(`[inbox] a file of the reply to ${ref} was emailed but could not be kept with it:`, f.error.message)

  // The reply is out either way; a status that could not be changed is only logged, and staff can set it by hand.
  const { error: statusError } = await db.from('support_tickets').update({ status: 'pending', last_staff_at: new Date().toISOString(), unread: false }).eq('id', id)
  if (statusError) console.error(`[inbox] could not mark ${ref} as waiting:`, statusError.message)
  await logAdmin(event, staff, 'ticket.reply', ticket.user_id, {
    ticket: ref, inbox: inbox.email, to: ticket.email, ...(files.length ? { files: files.map(f => f.row.file_name).join(', ') } : {})
  })
  return getTicketThread(event, staff, id)
}

/**
 * Emails the whole conversation to a teammate or to someone outside, from the mailbox the question was sent to, and
 * keeps who it went to with the question. Nothing changes for the customer: the status stays as it is.
 */
export async function forwardTicket(event: H3Event, staff: Staff, id: string, input: z.output<typeof ticketForwardSchema>): Promise<AdminTicketThread> {
  const { ticket, inbox } = await loadTicket(event, staff, id)
  const ref = formatTicketNo(ticket.ticket_no)
  // Mail to our own domain is received by this Inbox, where an email from ourselves is not kept: it would go nowhere.
  if (input.to.endsWith(`@${MAIL_DOMAIN}`)) {
    throw createError({ statusCode: 422, message: `Mail to an @${MAIL_DOMAIN} address comes back to this Inbox. Use the person's own email address.` })
  }
  const [messages, files] = await Promise.all([loadReplies(event, id), loadSentFiles(event, id)])
  // The files of our replies are not sent on: a line under the reply names them, so "see the attached invoice" still makes sense.
  const withFiles = (m: ReplyRow) => [m.body, attachedNote((files.get(m.id) ?? []).map(f => f.file_name))].filter(Boolean).join('\n\n')

  await sendTicketForwardEmail(event, {
    ticketNo: ticket.ticket_no, to: input.to, note: input.note, inbox: inbox.email, team: inbox.team, subject: ticket.subject,
    customerName: ticket.name, customerEmail: ticket.email, question: ticket.message, askedAt: ticket.created_at,
    messages: messages.map(m => ({ fromCustomer: m.from_customer, body: withFiles(m), at: m.created_at }))
  })

  const { error } = await useAdminSupabase(event).from('support_ticket_forwards')
    .insert({ ticket_id: id, sent_to: input.to, note: input.note, sent_from: inbox.email, staff_id: staff.id, staff_email: staff.email, staff_role: staff.role })
  // The log line below is written either way, so what was sent on is never lost from Staff activity.
  await logAdmin(event, staff, 'ticket.forward', ticket.user_id, { ticket: ref, inbox: inbox.email, to: input.to })
  if (error) {
    console.error(`[inbox] ${ref} was forwarded but that could not be saved:`, error.message)
    throw createError({ statusCode: 500, message: 'The conversation was forwarded, but that could not be saved here. Do not send it again.' })
  }
  return getTicketThread(event, staff, id)
}
