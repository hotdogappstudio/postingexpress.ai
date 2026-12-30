import { z } from 'zod'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'
import { AiUnavailableError, chat } from '../scan/openrouter'
import { broadcastTranslateSpent, loadBroadcast, loadUsualFooter, toBroadcast } from './broadcasts'
import gZhTw from '~~/i18n/glossary/zh-tw.json'
import gZhCn from '~~/i18n/glossary/zh-cn.json'
import gJp from '~~/i18n/glossary/jp.json'
import gKr from '~~/i18n/glossary/kr.json'
import gTh from '~~/i18n/glossary/th.json'
import gMs from '~~/i18n/glossary/ms.json'
import gVi from '~~/i18n/glossary/vi.json'
import gId from '~~/i18n/glossary/id.json'
import gTl from '~~/i18n/glossary/tl.json'

/**
 * "Translate with AI" on a broadcast draft: the part that spends money.
 *
 * One press translates the English subject, text and footer into the languages that have nothing written yet, and
 * into the ones the AI translated before whose English was changed since. A language a person wrote or corrected
 * is never replaced by itself: staff have to ask for that language by name ("Translate again").
 *
 * The footer is not translated when it is the usual footer (the one staff kept for every broadcast) and that one
 * has this language: the kept footer is used as it is. Nothing is paid for it, and what a person corrected in it
 * once stays corrected.
 *
 * The AI is told to translate exactly as the rest of the website is translated: the same instructions, word list
 * and checks (shared/utils/uiTranslate.ts). A translation that fails a check is asked for once more, then left
 * out: that language stays as it was, and its readers get the English unless staff write it by hand.
 *
 * The cost is ours: it is recorded as our own use ("internal"), against no customer's budget, and shows on the
 * admin Costs page as "Broadcast email translation". Once this month's limit is reached (BROADCAST_TRANSLATE in
 * shared/utils/broadcast.ts) nothing more is translated; staff can still type each language themselves.
 */

type Table = Record<string, string>
/** Each language's word list for our own terms ("Autopilot", "full scan"), as in siteTranslate.ts. */
const GLOSSARY: Record<string, Table> = { 'zh-tw': gZhTw, 'zh-cn': gZhCn, jp: gJp, kr: gKr, th: gTh, ms: gMs, vi: gVi, id: gId, tl: gTl }

/** Whose money it is: ours. No customer is charged or limited by a translation. */
const OURS = { feature: 'broadcast_translate', trigger: 'staff', paidWith: 'internal' } as const

/** How many languages are with the AI at the same time. */
const AT_ONCE = 5
/** With less than this left of the time a press may spend translating, no new language is started. */
const TOO_LATE_MS = 8_000

export const broadcastTranslateSchema = z.object({
  /** Translate exactly these languages again, also when a person wrote them. Left out: the ones that need it. */
  langs: z.array(z.string().trim().toLowerCase().max(12)).max(20).optional()
})

type Item = ReturnType<typeof broadcastTranslateItems>[number]

/** One question to the AI: the parts of the email in one language, answered with JSON as text. */
async function ask(system: string, items: Item[], deadline: number): Promise<string> {
  const chars = items.reduce((n, i) => n + i.english.length, 0)
  const res = await chat({
    model: UI_TRANSLATE_MODEL, system, prompt: translateUserPrompt(items),
    // As in siteTranslate.ts. Little thinking: the work is the answer itself.
    temperature: 0.2, maxTokens: Math.min(16_000, 3000 + chars * 3), reasoning: 'low',
    tries: 2, timeoutMs: 90_000, deadline, usage: { section: 'internal', step: 'broadcast_translate' }
  })
  return res.text
}

/**
 * Reads the AI's answer with the website's checks, and one more: the signs that say how words look in an email
 * (italic, colours, letter sizes, lists, pictures, paragraphs in the middle) must be the same as in the English.
 * A translation that lost one would arrive with a stray sign in it, or without the headline or the picture staff
 * put there.
 */
function readAnswer(answer: string, items: Item[]) {
  const read = readTranslations(answer, items)
  for (const [i, text] of [...read.done]) {
    const problem = broadcastFormatProblem(items[i]!.english, text)
    if (!problem) continue
    read.done.delete(i)
    read.failed.set(i, problem)
  }
  return read
}

/**
 * The email in one language, or why it could not be made. Every part must pass the checks: a half email is no use.
 * `footer` is the footer staff kept for this language: with it, the footer is not asked of the AI.
 */
async function translateInto(lang: string, english: BroadcastText, deadline: number, footer = ''): Promise<BroadcastText> {
  const items = broadcastTranslateItems(english).filter(item => !(footer && item.part === 'footer'))
  const system = `${translateSystemPrompt(lang, GLOSSARY[lang] ?? {})}\n\n${BROADCAST_TRANSLATE_RULES}`
  const made = new Map<Item['part'], string>()
  const first = readAnswer(await ask(system, items, deadline), items)
  for (const [i, text] of first.done) made.set(items[i]!.part, text)
  if (first.failed.size) {
    const again = [...first.failed.keys()].map(i => items[i]!)
    const notes = [...first.failed.values()].map((problem, n) => `Item ${n + 1}: last time ${problem}.`).join('\n')
    const second = readAnswer(await ask(`${system}\n\nThese items were translated before and failed a check. Take extra care with the rules.\n${notes}`, again, deadline), again)
    for (const [i, text] of second.done) made.set(again[i]!.part, text)
    if (second.failed.size) throw new Error(`failed a check twice: ${[...second.failed.values()].join('; ')}`)
  }
  const out = tidyBroadcastText({ subject: made.get('subject') ?? '', body: made.get('body') ?? '', footer: footer || (made.get('footer') ?? '') })
  // A translation may run longer than its English: what does not fit is not saved.
  const problem = broadcastTextProblem(out, lang)
  if (problem) throw new Error(problem)
  return out
}

const names = (codes: string[]) => codes.map(code => uiLanguage(code)?.name ?? code)

/**
 * Translates a draft. Each language is saved the moment it is done, so what was paid for is kept even when a later
 * one fails. The answer says which languages were filled in and which still wait, with the reason.
 */
export async function translateBroadcast(event: H3Event, staff: Staff, id: string, input: z.output<typeof broadcastTranslateSchema>): Promise<AdminBroadcastTranslated> {
  const db = useAdminSupabase(event)
  const row = await loadBroadcast(db, id)
  if (row.status !== 'draft') throw createError({ statusCode: 409, message: 'This broadcast was already sent, so it cannot be changed any more. Reload this page.' })
  const texts = readBroadcastTexts(row.texts)
  const english = broadcastEnglish(texts)
  if (!english.subject || !english.body) throw createError({ statusCode: 422, message: 'Write the English subject and text first. They are what gets translated.' })
  const englishProblem = broadcastTextProblem(english, UI_LANGUAGE_DEFAULT)
  if (englishProblem) throw createError({ statusCode: 422, message: englishProblem })

  const asked = input.langs?.length ? [...new Set(input.langs)] : null
  if (asked?.some(code => code === UI_LANGUAGE_DEFAULT || !isBroadcastLanguage(code))) throw createError({ statusCode: 400, message: 'Please choose one of the website\'s other languages.' })
  const todo = asked ?? broadcastLanguagesToTranslate(texts)
  const answer = async (done: string[], waiting: string[], reason: string): Promise<AdminBroadcastTranslated> =>
    ({ broadcast: await toBroadcast(event, staff, await loadBroadcast(db, id)), done, waiting, reason })
  // Nothing to pay for: every language is written, by the AI from this English or by a person.
  if (!todo.length) return answer([], [], 'Every language already has a version. To replace one a person wrote, open that language and press "Translate again".')

  let spentBefore = 0
  try {
    spentBefore = await broadcastTranslateSpent(db)
  } catch (err) {
    // When the limit cannot be read, nothing is spent.
    console.error('[broadcast] translation limit:', (err as Error).message)
    throw createError({ statusCode: 503, message: 'Please try again in a minute.' })
  }
  if (!(spentBefore < BROADCAST_TRANSLATE.monthlyCapUsd)) throw createError({ statusCode: 429, message: broadcastTranslateBlock(true), data: { capReached: true } })

  // This broadcast has the usual footer: the languages staff kept it in are ready.
  const usual = await loadUsualFooter(db)
  const keptFooters = usual && usual.texts[UI_LANGUAGE_DEFAULT] === english.footer ? usual.texts : {}

  const deadline = Date.now() + BROADCAST_TRANSLATE.requestSeconds * 1000
  const source = broadcastSourceKey(english)
  const queue = [...todo]
  const done: string[] = []
  let reason = ''
  let unreachable = false

  await withUsage(OURS, async (job) => {
    const worker = async () => {
      for (let lang = queue.shift(); lang; lang = queue.shift()) {
        // A language that is not done here simply stays as it was: the answer lists it as still waiting.
        if (unreachable) return
        // The month's limit and the time for one press also hold between two languages.
        if (!(spentBefore + job.spent < BROADCAST_TRANSLATE.monthlyCapUsd)) { reason = broadcastTranslateBlock(true); return }
        if (Date.now() > deadline - TOO_LATE_MS) { reason ||= 'There was not enough time for every language in one go. Press "Translate with AI" again for the rest.'; return }
        try {
          const translated = await translateInto(lang, english, deadline, keptFooters[lang] ?? '')
          // Saved language by language, each into its own place, so two that finish together do not undo each other.
          // `from` ties it to the English it was made from: if that was changed meanwhile, it shows as out of date.
          const { data: saved, error } = await db.rpc('set_broadcast_version', { p_id: id, p_lang: lang, p_version: { ...translated, manual: false, from: source } })
          if (error) throw new Error(error.message)
          if (saved !== true) throw new Error('the broadcast is not a draft any more')
          done.push(lang)
        } catch (err) {
          console.warn(`[broadcast] translating ${id} into ${lang}:`, (err as Error)?.message)
          if (err instanceof AiUnavailableError) {
            // With no key or no credit, the next language would fail the same way.
            unreachable = true
            reason ||= 'The AI could not be reached just now. Please try again in a minute.'
            return
          }
          reason ||= Date.now() > deadline - TOO_LATE_MS
            ? 'There was not enough time for every language in one go. Press "Translate with AI" again for the rest.'
            : 'Some languages could not be translated well enough this time. Press "Translate with AI" again, or write them by hand.'
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, worker))
  }).catch((err) => {
    console.error(`[broadcast] translating ${id}:`, (err as Error)?.message)
    reason ||= 'The AI could not be reached just now. Please try again in a minute.'
  })

  const order = broadcastLanguages().map(l => l.code as string)
  const inOrder = (codes: string[]) => [...new Set(codes)].sort((a, b) => order.indexOf(a) - order.indexOf(b))
  const waiting = inOrder(todo.filter(code => !done.includes(code)))
  if (done.length) await logAdmin(event, staff, 'broadcast.translate', null, { broadcast: id, subject: english.subject, translated: names(inOrder(done)).join(', '), ...(waiting.length ? { waiting: names(waiting).join(', ') } : {}) })
  return answer(inOrder(done), waiting, waiting.length ? reason : '')
}
