import { z } from 'zod'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'
import { MODELS } from '../scan/models'
import { AiUnavailableError, chat } from '../scan/openrouter'
import { formatTicketNo } from '../email.service'
import { inboxTranslateKey, inboxTranslateSpent, inboxTranslateStateToShow, loadReplies, loadTicket, loadTranslations, toTranslation, type TranslationRow } from './inbox'

/**
 * Translation in the admin Inbox, the part that spends money.
 *
 * - "Translate" in a conversation: the customer's messages are translated into the language the staff member reads
 *   in, and saved (`support_ticket_translations`), so each message is paid for once per language.
 * - "Translate reply": the staff member's draft is translated into the customer's language. Nothing is sent and
 *   nothing is saved by it: the translation goes back into the reply box, for the staff member to send.
 *
 * Only someone who has the mailbox the question was sent to can do either (`loadTicket`), like everything else in
 * the Inbox. The cost is ours: it is recorded as our own use ("internal"), against no customer's budget, and shows
 * on the admin Costs page as "Inbox translation".
 *
 * What keeps the cost down (the numbers are INBOX_TRANSLATE in shared/utils/inboxTranslate.ts):
 * - a limit for the whole company per calendar month, checked before the AI is asked and again between messages;
 * - a number of presses per staff member per day, counted in the database, so it holds on every device;
 * - a press that needs no AI (everything is already saved) costs nothing and is not counted;
 * - a press that gave the staff member nothing, because the AI could not be reached, is given back.
 */

export const inboxTranslateSchema = z.object({
  lang: z.enum(INBOX_LANG_IDS, { error: 'Please choose the language to read in.' })
})

export const inboxTranslateReplySchema = z.object({
  text: z.string().trim().min(1, { error: 'Please write your reply first.' })
    .max(STAFF_REPLY_MAX, { error: `A reply can be ${STAFF_REPLY_MAX.toLocaleString('en')} characters at most.` }),
  /** 'auto': whatever language the customer writes in. */
  to: z.enum(['auto', ...INBOX_LANG_IDS]).default('auto')
})

/** What the AI answers with (see the prompts in shared/utils/inboxTranslate.ts). */
const answerSchema = z.object({ language: z.string(), sameLanguage: z.boolean(), translation: z.string() })

/** Whose money it is: ours. No customer is charged or limited by a translation. */
const OURS = { feature: 'inbox_translate', trigger: 'staff', paidWith: 'internal' } as const

/** How many messages of one press are with the AI at the same time. */
const AT_ONCE = 4

// ---------- The limits ----------

/** Refused because a limit is reached. The page reads the limits from `data` and says when they end, in the reader's own time. */
const limitReached = (state: AdminInboxTranslateState) => createError({
  statusCode: 429,
  message: inboxTranslateBlock({ ...state, resetAt: null }) || 'Translation is not available just now.',
  data: state
})

/**
 * Called before the AI is asked: refuses when the month's limit or the person's presses are used up, and otherwise
 * counts one press. Gives back what was spent so far this month. When a limit cannot be read, nothing is spent.
 */
async function startPress(event: H3Event, staff: Staff): Promise<number> {
  const spent = await inboxTranslateSpent(event)
  if (!(spent < INBOX_TRANSLATE.monthlyCapUsd)) throw limitReached({ ...await inboxTranslateStateToShow(event, staff), capReached: true })
  const { data, error } = await useAdminSupabase(event).rpc('take_rate', {
    p_key: inboxTranslateKey(staff.id), p_limit: INBOX_TRANSLATE.pressesPerDay, p_seconds: INBOX_TRANSLATE.windowHours * 3600
  })
  if (error) {
    console.error('[inbox] translation limit:', error.message)
    throw createError({ statusCode: 503, message: 'Please try again in a minute.' })
  }
  if (data !== true) throw limitReached({ ...await inboxTranslateStateToShow(event, staff), left: 0 })
  return spent
}

/** Takes one press off the count again. Only this person's own presses move the number, so reading it first is safe enough. */
async function giveBack(event: H3Event, staff: Staff) {
  const db = useAdminSupabase(event)
  const key = inboxTranslateKey(staff.id)
  const { data } = await db.from('rate_counters').select('n').eq('key', key).maybeSingle()
  const n = (data as { n: number } | null)?.n ?? 0
  if (n > 0) await db.from('rate_counters').update({ n: n - 1 }).eq('key', key).eq('n', n)
}

const failed = (err: unknown, what: string) => createError({
  statusCode: err instanceof AiUnavailableError ? 503 : 502,
  message: `${what} could not be translated just now, so this try was not counted. Please try again in a minute.`
})

// ---------- Asking the AI ----------

/** One translation. Two tries at most: the second is for a call that failed, or an answer that was cut off. */
async function ask(text: string, words: { system: string; prompt: string }, step: 'inbox_read' | 'inbox_reply', readIn?: InboxLangId) {
  const res = await chat({
    model: MODELS.inboxTranslate, system: words.system, prompt: words.prompt, schema: answerSchema, schemaName: 'translation',
    temperature: 0, maxTokens: inboxMaxTokens(text.length), reasoning: step === 'inbox_read' ? INBOX_THINKING.read : INBOX_THINKING.reply,
    tries: 2, timeoutMs: 60_000, usage: { section: 'internal', step }
  })
  const read = readInboxTranslation(res.data, text, readIn)
  if (!read) throw new Error('the translation that came back could not be used')
  return { ...read, cost: res.cost }
}

// ---------- Reading: the customer's messages in the staff member's language ----------

/**
 * Translates the customer's messages of one conversation that have no saved translation in `lang` yet: the question
 * and every answer they emailed, newest first, up to `messagesPerPress` in one press. Our own replies are not
 * translated: one that was translated before sending is shown with the staff member's own words.
 */
export async function translateThread(event: H3Event, staff: Staff, id: string, input: z.output<typeof inboxTranslateSchema>): Promise<AdminInboxTranslated> {
  const { ticket } = await loadTicket(event, staff, id)
  const [replies, saved] = await Promise.all([loadReplies(event, id), loadTranslations(event, id, input.lang)])
  const done = new Set(saved.map(t => t.message_id))
  const waiting = [{ id: ticket.id, body: ticket.message }, ...replies.filter(r => r.from_customer)]
    .filter(m => !done.has(m.id))
    .map(m => ({ id: m.id, ...cutForTranslation(m.body) }))
    .filter(m => m.text)
  // Everything is already saved: nothing to pay for, and no press is used.
  if (!waiting.length) return { translations: saved.flatMap(toTranslation), waiting: 0, translate: await inboxTranslateStateToShow(event, staff) }

  const spentBefore = await startPress(event, staff)
  // The newest messages first: they are what the staff member is about to answer.
  const queue = waiting.slice(-INBOX_TRANSLATE.messagesPerPress).reverse()
  const made: TranslationRow[] = []
  let problem: unknown = null
  let capHit = false
  const db = useAdminSupabase(event)

  await withUsage(OURS, async (job) => {
    const worker = async () => {
      for (let m = queue.shift(); m; m = queue.shift()) {
        // The month's limit also holds in the middle of a long conversation.
        if (!(spentBefore + job.spent < INBOX_TRANSLATE.monthlyCapUsd)) { capHit = true; return }
        try {
          const read = await ask(m.text, inboxReadPrompt(m.text, input.lang), 'inbox_read', input.lang)
          const row: TranslationRow = { message_id: m.id, lang: input.lang, source_lang: read.language, body: read.text, cut: m.cut && read.text !== null }
          made.push(row)
          // Saved at once, message by message: what was paid for is kept even if a later message fails.
          const { error } = await db.from('support_ticket_translations').upsert({
            ...row, ticket_id: id, model: MODELS.inboxTranslate, cost_usd: Math.round(read.cost * 1e6) / 1e6, staff_id: staff.id, staff_email: staff.email
          }, { onConflict: 'message_id,lang' })
          if (error) console.error(`[inbox] a translation of ${formatTicketNo(ticket.ticket_no)} could not be saved:`, error.message)
        } catch (err) {
          problem = err
          // With no key or no credit, the next message would fail the same way.
          if (err instanceof AiUnavailableError) queue.length = 0
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, worker))
  })

  if (!made.length) {
    await giveBack(event, staff).catch(() => null)
    if (capHit) throw limitReached({ ...await inboxTranslateStateToShow(event, staff), capReached: true })
    console.warn(`[inbox] translating ${formatTicketNo(ticket.ticket_no)}:`, (problem as Error)?.message)
    throw failed(problem, 'The messages')
  }
  if (problem) console.warn(`[inbox] translating ${formatTicketNo(ticket.ticket_no)}, some messages:`, (problem as Error)?.message)
  return {
    translations: [...saved, ...made].flatMap(toTranslation),
    waiting: waiting.length - made.length,
    translate: await inboxTranslateStateToShow(event, staff)
  }
}

// ---------- Replying: the staff member's draft in the customer's language ----------

/**
 * Translates a draft reply. With `to: 'auto'` the AI is shown the start of the customer's most recent message and
 * translates into the language that is written in, so it also works for a language that is not in our list.
 */
export async function translateReply(event: H3Event, staff: Staff, id: string, input: z.output<typeof inboxTranslateReplySchema>): Promise<AdminReplyTranslated> {
  const { ticket } = await loadTicket(event, staff, id)
  let to: InboxLangId | { sample: string }
  if (input.to === 'auto') {
    const theirLast = (await loadReplies(event, id)).filter(r => r.from_customer).pop()
    to = { sample: theirLast?.body ?? ticket.message }
  } else {
    to = input.to
  }

  await startPress(event, staff)
  let read: Awaited<ReturnType<typeof ask>>
  try {
    read = await withUsage(OURS, () => ask(input.text, inboxReplyPrompt(input.text, to), 'inbox_reply'))
  } catch (err) {
    console.warn(`[inbox] translating a reply to ${formatTicketNo(ticket.ticket_no)}:`, (err as Error)?.message)
    await giveBack(event, staff).catch(() => null)
    throw failed(err, 'Your reply')
  }
  if (read.text && read.text.length > STAFF_REPLY_MAX) {
    throw createError({ statusCode: 422, message: `The translation is longer than the ${STAFF_REPLY_MAX.toLocaleString('en')} characters a reply can have. Please shorten your reply and translate it again.` })
  }
  return { language: typeof to === 'string' ? to : read.language, text: read.text, translate: await inboxTranslateStateToShow(event, staff) }
}
