import { type Say, fillPhrase, phrase } from './phrases'
import { STAFF_INBOXES } from './staff'

/**
 * Reading an email that arrived at one of our addresses (hello@, support@, billing@, ...): which mailbox it belongs
 * to, who sent it, what they wrote, and whether it is an answer to a question we already have.
 * Nothing here talks to the network or the database, so every rule can be tested on its own (scripts/test-inbound.mjs).
 * The email itself comes from Resend (see server/services/inbound.service.ts).
 */

/** A received email as Resend returns it (GET /emails/receiving/:id). Only what we use. */
export interface ReceivedMail {
  id: string
  /** The bare address. The name is in `headers.from`. */
  from: string
  to?: string[] | null
  cc?: string[] | null
  /** The addresses the email was forwarded for, when it reached us through a forward. */
  received_for?: string[] | null
  subject?: string | null
  text?: string | null
  html?: string | null
  headers?: Record<string, string> | null
  message_id?: string | null
  /** What the receiving mail server found, so the sender cannot forge it. */
  authentication?: { spf?: string; dkim?: string; dmarc?: string } | null
  attachments?: { filename?: string | null; content_disposition?: string | null }[] | null
}

type Inbox = typeof STAFF_INBOXES[number]

/** The longest message kept from one email, in characters. Longer ones are cut, with a note. */
export const INBOUND_TEXT_MAX = 20_000

/** Our own mail domain: the part after the @ of the inbox addresses. */
export const MAIL_DOMAIN = STAFF_INBOXES[0].email.split('@')[1]!

/** Addresses that are not a mailbox of their own but belong to one. help@ is the sender of our support emails. */
const ALIASES: Record<string, Inbox['id']> = { help: 'support' }

/** 'Sam Lee <Sam@Example.com>' -> 'sam@example.com'. Empty when there is no address in it. */
export function bareAddress(value: string | null | undefined): string {
  const text = (value ?? '').trim()
  const inBrackets = text.match(/<([^<>\s]+@[^<>\s]+)>/)
  const found = inBrackets ? inBrackets[1]! : (text.match(/[^\s<>"',;]+@[^\s<>"',;]+/)?.[0] ?? '')
  return found.toLowerCase()
}

/** 'Sam Lee <sam@example.com>' -> 'Sam Lee'. Null when the header holds only the address. */
export function senderName(headerFrom: string | null | undefined): string | null {
  const text = (headerFrom ?? '').trim()
  const at = text.lastIndexOf('<')
  if (at <= 0) return null
  const name = text.slice(0, at).trim().replace(/^["']+|["']+$/g, '').replace(/\s+/g, ' ').trim()
  return name && !name.includes('@') ? name.slice(0, 100) : null
}

/**
 * The mailbox an email belongs to: the first of our addresses it was written to. An address of ours that is not a
 * mailbox (noreply@, anything misspelled) goes to Support, so no email is lost.
 */
export function inboundMailbox(addresses: readonly (string | null | undefined)[]): Inbox {
  const support = STAFF_INBOXES.find(i => i.id === 'support')!
  for (const raw of addresses) {
    const [local, domain] = bareAddress(raw).split('@')
    if (!local || domain !== MAIL_DOMAIN) continue
    // support+anything@ is the same mailbox as support@.
    const name = local.split('+')[0]!
    const inbox = STAFF_INBOXES.find(i => i.email === `${name}@${MAIL_DOMAIN}`) ?? STAFF_INBOXES.find(i => i.id === ALIASES[name])
    if (inbox) return inbox
  }
  return support
}

const header = (mail: ReceivedMail, name: string) => {
  for (const [key, value] of Object.entries(mail.headers ?? {})) if (key.toLowerCase() === name) return String(value ?? '').trim()
  return ''
}

/**
 * Mail written by a machine: bounces, out-of-office notes, newsletters, no-reply codes.
 * Still kept in the Inbox (staff want to see everything that arrived); the inbound path never emails back, so
 * keeping these cannot start two machines writing to each other.
 */
export function isAutomaticMail(mail: ReceivedMail): boolean {
  const auto = header(mail, 'auto-submitted').toLowerCase()
  if (auto && auto !== 'no') return true
  if (/^(bulk|junk|list|auto_reply)$/i.test(header(mail, 'precedence'))) return true
  if (header(mail, 'x-autoreply') || header(mail, 'x-autorespond') || header(mail, 'list-id') || header(mail, 'list-unsubscribe')) return true
  if (header(mail, 'return-path') === '<>') return true
  return /^(mailer-daemon|postmaster|no-?reply|do-?not-?reply|bounces?)([+@.-]|$)/i.test(bareAddress(mail.from))
}

/** The ticket number in a subject: 'Re: Your question (ticket PX-1042)' -> 1042. */
export function ticketNoIn(subject: string | null | undefined): number | null {
  const found = (subject ?? '').match(/\bPX-(\d{1,12})\b/i)
  return found ? Number(found[1]) : null
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

/** The text of an HTML email, for one that came without a plain-text version. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6]|blockquote|table)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole)
}

const tidy = (text: string) => text.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()

/** What the email says, as plain text. */
export function mailText(mail: ReceivedMail): string {
  const plain = tidy(mail.text ?? '')
  return plain || tidy(htmlToText(mail.html ?? ''))
}

/**
 * Where the copy of the earlier email starts in an answer. Mail apps put a line like "On 8 Dec 2026, Sam wrote:" or
 * "Sam <sam@example.com> schrieb:" above it, in the writer's own language.
 */
const QUOTE_STARTS = [
  // "On Mon, 8 Dec 2026 at 22:58, PostingExpress.ai Support <support@postingexpress.ai> wrote:" (may wrap onto a second line).
  /^On\b[^\n]{0,300}(?:\n[^\n]{0,200})?\bwrote:[ \t]*$/m,
  // Any language: a line that names an address in <...> and ends with a colon.
  /^[^\n]{0,300}<[^\s<>@]+@[^\s<>]+>[^\n<>]{0,30}:[ \t]*$/m,
  /^-{2,} ?Original Message ?-{2,}[ \t]*$/mi,
  // Outlook: a ruler, or a block that starts with "From:" and "Sent:".
  /^_{20,}[ \t]*$/m,
  /^From: [^\n]+\n(?:Sent|Date): /m
]

/** An answer without the copy of our earlier email under it. The whole text when nothing would be left. */
export function stripQuoted(text: string): string {
  const full = tidy(text)
  let cut = full.length
  for (const start of QUOTE_STARTS) {
    const at = full.search(start)
    if (at >= 0 && at < cut) cut = at
  }
  const lines = full.slice(0, cut).split('\n')
  // Quoted lines ("> ...") left at the very end.
  while (lines.length && (/^>/.test(lines[lines.length - 1]!) || !lines[lines.length - 1]!.trim())) lines.pop()
  const kept = lines.join('\n').trim()
  return kept || full
}

/** The names of the files sent along, without pictures that are part of the text itself (a logo in a signature). */
const attachedFiles = (mail: ReceivedMail) =>
  (mail.attachments ?? []).filter(a => a.content_disposition !== 'inline').map(a => (a.filename ?? '').trim() || 'unnamed file').slice(0, 10)

/** Cuts a text that is too long and adds what the Inbox cannot show: the rest of it, and attached files. */
function withNotes(text: string, files: string[]): string {
  const notes: string[] = []
  let body = text
  if (files.length) notes.push(`[${files.length === 1 ? '1 file was' : `${files.length} files were`} attached, not shown here: ${files.join(', ')}]`)
  const room = INBOUND_TEXT_MAX - 400
  if (body.length > room) {
    body = body.slice(0, room).trimEnd()
    notes.unshift('[This email was longer. The rest is not shown here.]')
  }
  return [body || (files.length ? '' : '(The email had no text.)'), ...notes].filter(Boolean).join('\n\n').slice(0, INBOUND_TEXT_MAX)
}

export type InboundReading =
  /** Not kept, and why. */
  | { keep: false; why: string }
  | {
    keep: true
    mailbox: Inbox
    fromEmail: string
    fromName: string | null
    subject: string
    /** The whole email, for a new question. */
    message: string
    /** The email without the copy of our earlier email, for an answer in a conversation we already have. */
    answer: string
    /** The ticket number in the subject, when there is one. */
    ticketNo: number | null
    /** The sender's address failed the mail server's checks, so it may be forged. */
    unverified: boolean
    messageId: string | null
  }

/** Decides what to do with a received email. */
export function readInbound(mail: ReceivedMail): InboundReading {
  const fromEmail = bareAddress(mail.from) || bareAddress(header(mail, 'from'))
  if (!fromEmail) return { keep: false, why: 'no sender address' }
  // Our own emails come back to us when they are sent to one of our mailboxes (a new-question notice, a receipt copy).
  if (fromEmail.endsWith(`@${MAIL_DOMAIN}`)) return { keep: false, why: 'sent by ourselves' }

  const text = mailText(mail)
  const files = attachedFiles(mail)
  const subject = (mail.subject ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)
  if (!text && !files.length && !subject) return { keep: false, why: 'empty' }

  const auth = mail.authentication
  return {
    keep: true,
    mailbox: inboundMailbox([...(mail.to ?? []), ...(mail.cc ?? []), ...(mail.received_for ?? [])]),
    fromEmail,
    fromName: senderName(header(mail, 'from')),
    subject,
    message: withNotes(text, files),
    answer: withNotes(stripQuoted(text), files),
    ticketNo: ticketNoIn(subject),
    unverified: !!auth && (auth.dmarc === 'fail' || (auth.spf === 'fail' && auth.dkim !== 'pass')),
    messageId: (mail.message_id ?? '').trim().slice(0, 500) || null
  }
}

/** A subject without the "Re:" and "Fwd:" that mail apps put in front of it. */
const bareSubject = (subject: string | null | undefined) => (subject ?? '').replace(/^(\s*(re|aw|fwd?|tr)\s*:\s*)+/i, '').trim()

/**
 * The subject of our reply: theirs with "Re:", and the ticket number so their next answer finds its conversation.
 * A question from the help bubble has no subject of its own: it gets ours, in the customer's language when `say` is
 * handed over (see shared/utils/phrases.ts).
 */
export function replySubject(subject: string | null | undefined, ticketRef: string, say: Say = fillPhrase): string {
  const theirs = bareSubject(subject)
  if (!theirs) return say(phrase('Re: Your question to PostingExpress.ai (ticket {ticket})'), { ticket: ticketRef })
  return ticketNoIn(theirs) !== null ? `Re: ${theirs}` : `Re: ${theirs.slice(0, 200)} (ticket ${ticketRef})`
}

/** The subject of a conversation forwarded to a teammate or to someone outside: theirs with "Fwd:" and the ticket number. */
export function forwardSubject(subject: string | null | undefined, ticketRef: string): string {
  const theirs = bareSubject(subject)
  if (!theirs) return `Fwd: A question to PostingExpress.ai (ticket ${ticketRef})`
  return ticketNoIn(theirs) !== null ? `Fwd: ${theirs}` : `Fwd: ${theirs.slice(0, 200)} (ticket ${ticketRef})`
}
