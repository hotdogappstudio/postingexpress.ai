import { z } from 'zod'
import type { H3Event } from 'h3'
import type { SupabaseClient } from '@supabase/supabase-js'
import { queryCollection } from '@nuxt/content/server'
import type { Staff } from '../../utils/staff'
import { AiUnavailableError, chat } from '../scan/openrouter'
import { forgetSitePages, toSitePageSaved } from '../site-content'
import pZhTw from '~~/i18n/phrases/zh-tw.json'
import pZhCn from '~~/i18n/phrases/zh-cn.json'
import pJp from '~~/i18n/phrases/jp.json'
import pKr from '~~/i18n/phrases/kr.json'
import pTh from '~~/i18n/phrases/th.json'
import pMs from '~~/i18n/phrases/ms.json'
import pVi from '~~/i18n/phrases/vi.json'
import pId from '~~/i18n/phrases/id.json'
import pTl from '~~/i18n/phrases/tl.json'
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
 * Website → Pages in the website's other languages: the part that asks the AI and saves.
 *
 * - When staff publish a change to the English of a page (its title, description or visible text), the text they
 *   changed is translated into every other language the website is built in, and saved in `site_page_translations`.
 *   It is done inside the same request, so the answer can say which languages are done and which still wait.
 *   Publishing never fails because of it: whatever goes wrong here, the English is already on the website.
 * - Staff can read each translation in the admin form, correct it by hand, go back to the automatic one, and have
 *   what is still missing translated ("Translate what is missing").
 *
 * The AI is told to translate exactly as `npm run i18n:translate` tells it for the rest of the website: the same
 * instructions, word list and checks (shared/utils/uiTranslate.ts). What needs translating, the "needs a look" rule
 * and the limits are in shared/utils/siteTranslate.ts.
 *
 * The cost is ours: it is recorded as our own use ("internal"), against no customer's budget, and shows on the admin
 * Costs page as "Website page translation". Once this month's limit is reached nothing more is translated
 * automatically; staff can still type a translation themselves.
 */

type Table = Record<string, string>
// One file per language of shared/utils/uiLanguages.ts, as in server/utils/phrases.ts.
/** The website's own translations: English sentence → translation. */
const PHRASES: Record<string, Table> = { 'zh-tw': pZhTw, 'zh-cn': pZhCn, jp: pJp, kr: pKr, th: pTh, ms: pMs, vi: pVi, id: pId, tl: pTl }
/** Each language's word list for our own terms ("Autopilot", "full scan"). */
const GLOSSARY: Record<string, Table> = { 'zh-tw': gZhTw, 'zh-cn': gZhCn, jp: gJp, kr: gKr, th: gTh, ms: gMs, vi: gVi, id: gId, tl: gTl }

/** The website's own translation of an English text (i18n/phrases), or null when it has none. */
export function ownTranslation(lang: string, english: string): string | null {
  const table = PHRASES[lang]
  const found = table && Object.hasOwn(table, english) ? table[english] : undefined
  return typeof found === 'string' && found ? found : null
}

/** Whose money it is: ours. No customer is charged or limited by a translation. */
const OURS = { feature: 'site_translate', trigger: 'staff', paidWith: 'internal' } as const

/** How many batches of one language are with the AI at the same time. */
const AT_ONCE = 4
/** With less than this left of the time a request may spend translating, no new batch is started. */
const TOO_LATE_MS = 6_000

// ---------- What is saved ----------

interface Row {
  id: number; lang: string; source: string; text: string; auto_text: string | null
  manual: boolean; needs_look: boolean; updated_by: string; updated_at: string
}
const COLUMNS = 'id, lang, source, text, auto_text, manual, needs_look, updated_by, updated_at'
const TABLE = 'site_page_translations'

/** Every translation saved for a page, in one language or in all of them. */
async function loadRows(db: SupabaseClient, path: string, lang?: string): Promise<Row[]> {
  const rows: Row[] = []
  // The database hands out 1,000 rows at a time.
  for (let from = 0; ; from += 1000) {
    let query = db.from(TABLE).select(COLUMNS).eq('path', path)
    if (lang) query = query.eq('lang', lang)
    const { data, error } = await query.order('id').range(from, from + 999)
    if (error) dbError(error, 'load page translations')
    rows.push(...(data as Row[]))
    if ((data as Row[]).length < 1000) return rows
  }
}

// ---------- The English of a page ----------

interface Original { title: string; description: string }

/** The title and description of a page as they are written in the site's code, or null when it is not such a page. */
async function originalOf(event: H3Event, path: string): Promise<Original | null> {
  const page = sitePage(path)
  if (page) return { title: page.title, description: page.description }
  if (!isGuidePath(path)) return null
  const guide = await queryCollection(event, 'learn').path(path).select('title', 'description', 'takeaways').first()
  return guide ? guideSeo(guide) : null
}

/** Every box of a page with the English in it, from what is saved for the page (`live`). */
function boxesOf(path: string, original: Original, live: unknown): SiteBox[] {
  const saved = toSitePageSaved(live, path)
  return sitePageBoxes({
    title: saved.title ?? original.title, description: saved.description ?? original.description,
    originalTitle: original.title, originalDescription: original.description,
    def: pageTextDef(path), text: saved.text
  })
}

interface PageNow { path: string; original: Original; boxes: SiteBox[] }

/** A page with the English that is published on it now. */
async function loadPage(event: H3Event, db: SupabaseClient, rawPath: string): Promise<PageNow> {
  const path = cleanPagePath(rawPath)
  const original = await originalOf(event, path)
  if (!original) throw createError({ statusCode: 404, message: 'This page cannot be translated here.' })
  const { data, error } = await db.from('site_page_content').select('live').eq('path', path).maybeSingle()
  if (error) dbError(error, 'load page text')
  return { path, original, boxes: boxesOf(path, original, (data as { live: unknown } | null)?.live) }
}

function requireLanguage(code: string) {
  const language = siteTranslateLanguages().find(l => l.code === code.toLowerCase())
  if (!language) throw createError({ statusCode: 400, message: 'Please choose one of the website\'s languages.' })
  return language
}

// ---------- The limit ----------

/** What translating the pages has cost so far this calendar month. */
async function spentThisMonth(db: SupabaseClient): Promise<number> {
  const { data, error } = await db.rpc('site_translate_spent')
  if (error) throw new Error(error.message)
  return Number(data ?? 0)
}

/** Whether this month's limit is used up, for the form. When it cannot be read, the form does not say so. */
const capReachedNow = (db: SupabaseClient): Promise<boolean> =>
  spentThisMonth(db).then(spent => !(spent < SITE_TRANSLATE.monthlyCapUsd)).catch(() => false)

// ---------- Asking the AI ----------

interface Todo { box: SiteBox; look: boolean }
type Item = TranslateItem & { look: boolean }
interface Round {
  /** Why some texts were not translated, or '' when all were. */
  stop: SiteTranslateStop
  /** How many texts were translated and saved, by language. */
  done: Map<string, number>
}

/** The most serious reason wins: a used-up limit says more than "it took too long". */
const STOP_ORDER: SiteTranslateStop[] = ['', 'check', 'time', 'unavailable', 'cap']
const worse = (a: SiteTranslateStop, b: SiteTranslateStop) => (STOP_ORDER.indexOf(b) > STOP_ORDER.indexOf(a) ? b : a)

/** One question to the AI: a batch of texts, answered with JSON as text. */
async function ask(system: string, items: TranslateItem[], deadline: number): Promise<string> {
  const chars = items.reduce((n, i) => n + i.english.length, 0)
  const res = await chat({
    model: UI_TRANSLATE_MODEL, system, prompt: translateUserPrompt(items),
    // As in scripts/i18n-translate.mjs. Little thinking: the work is the answer itself.
    temperature: 0.2, maxTokens: Math.min(16_000, 3000 + chars * 3), reasoning: 'low',
    tries: 2, timeoutMs: 90_000, deadline, usage: { section: 'internal', step: 'site_translate' }
  })
  return res.text
}

/**
 * Translates texts of one page and saves them. Languages run side by side. Never throws: what could not be done is
 * simply not saved, and `stop` says why.
 */
async function translateTodo(event: H3Event, path: string, todo: Map<string, Todo[]>): Promise<Round> {
  const round: Round = { stop: '', done: new Map() }
  if (![...todo.values()].some(list => list.length)) return round
  const db = useAdminSupabase(event)

  let spentBefore = 0
  try {
    spentBefore = await spentThisMonth(db)
  } catch (err) {
    // When the limit cannot be read, nothing is spent.
    console.error('[website] translation limit:', (err as Error).message)
    return { ...round, stop: 'unavailable' }
  }
  if (!(spentBefore < SITE_TRANSLATE.monthlyCapUsd)) return { ...round, stop: 'cap' }
  const deadline = Date.now() + SITE_TRANSLATE.requestSeconds * 1000

  try {
    await withUsage(OURS, async (job) => {
      await Promise.all([...todo].filter(([, list]) => list.length).map(async ([lang, list]) => {
        const system = translateSystemPrompt(lang, GLOSSARY[lang] ?? {})
        const queue = translateBatches<Item>(list.map(t => ({ ...toTranslateItem(t.box, path), look: t.look })))
        let unreachable = false

        /** Translates one batch. What fails its checks is asked for once more, with what was wrong, then left out. */
        const run = async (batch: Item[]) => {
          const made: { item: Item; text: string }[] = []
          try {
            const first = readTranslations(await ask(system, batch, deadline), batch)
            for (const [i, text] of first.done) made.push({ item: batch[i]!, text })
            if (first.failed.size) {
              const again = [...first.failed.keys()].map(i => batch[i]!)
              const notes = [...first.failed.values()].map((problem, n) => `Item ${n + 1}: last time ${problem}.`).join('\n')
              const second = readTranslations(await ask(`${system}\n\nThese items were translated before and failed a check. Take extra care with the rules.\n${notes}`, again, deadline), again)
              for (const [i, text] of second.done) made.push({ item: again[i]!, text })
              if (second.failed.size) round.stop = worse(round.stop, 'check')
              for (const [i, problem] of second.failed) console.warn(`[website] ${path} in ${lang}, left in English: "${again[i]!.english.slice(0, 70)}" (${problem})`)
            }
          } catch (err) {
            // With no key or no credit, the next batch would fail the same way.
            if (err instanceof AiUnavailableError) unreachable = true
            round.stop = worse(round.stop, !(err instanceof AiUnavailableError) && Date.now() > deadline - TOO_LATE_MS ? 'time' : 'unavailable')
            console.warn(`[website] translating ${path} into ${lang}:`, (err as Error)?.message)
          }
          if (!made.length) return
          // Saved batch by batch: what was paid for is kept even if a later batch fails. A text that got a
          // translation in the same moment (a person typed one) is left as it is.
          const now = new Date().toISOString()
          const { error } = await db.from(TABLE).upsert(made.map(m => ({
            path, lang, source: m.item.english, text: m.text, auto_text: m.text, manual: false, needs_look: m.item.look, updated_by: '', updated_at: now
          })), { onConflict: 'path,lang,source_hash', ignoreDuplicates: true })
          if (error) {
            console.error(`[website] translations of ${path} in ${lang} could not be saved:`, error.message)
            round.stop = worse(round.stop, 'unavailable')
            return
          }
          round.done.set(lang, (round.done.get(lang) ?? 0) + made.length)
        }

        const worker = async () => {
          for (let batch = queue.shift(); batch; batch = queue.shift()) {
            if (unreachable) return
            // The month's limit and the time for one request also hold in the middle of a long page.
            if (!(spentBefore + job.spent < SITE_TRANSLATE.monthlyCapUsd)) { round.stop = worse(round.stop, 'cap'); return }
            if (Date.now() > deadline - TOO_LATE_MS) { round.stop = worse(round.stop, 'time'); return }
            await run(batch)
          }
        }
        await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, worker))
      }))
    })
  } catch (err) {
    console.error(`[website] translating ${path}:`, (err as Error)?.message)
    round.stop = worse(round.stop, 'unavailable')
  }
  // The public pages read the new translations at the next visit.
  if (round.done.size) forgetSitePages()
  return round
}

// ---------- What the admin form shows ----------

const countsOf = (language: { code: string; name: string }, boxes: SiteBox[], rows: Row[]): SiteTranslateLanguage => {
  const mine = new Map(rows.filter(r => r.lang === language.code).map(r => [r.source, r]))
  const fromOf = (english: string) => {
    const row = mine.get(english)
    return siteTranslationFrom(row ? { manual: row.manual, needsLook: row.needs_look } : null, !!ownTranslation(language.code, english))
  }
  return { code: language.code, name: language.name, ...siteTranslationCounts(boxes, fromOf) }
}

function stateOf(page: PageNow, rows: Row[], capReached: boolean, lang: string | null, note = ''): SitePageTranslations {
  const texts: Record<string, SiteTranslation> = {}
  if (lang) {
    const mine = new Map(rows.filter(r => r.lang === lang).map(r => [r.source, r]))
    for (const box of siteEnglishTexts(page.boxes)) {
      const row = mine.get(box.english)
      const own = ownTranslation(lang, box.english)
      if (row) texts[box.english] = { text: row.text, from: siteTranslationFrom({ manual: row.manual, needsLook: row.needs_look }, !!own), by: row.updated_by || null, at: row.updated_at }
      else if (own) texts[box.english] = { text: own, from: 'own', by: null, at: null }
    }
  }
  return {
    path: page.path, capReached, lang, texts, ...(note ? { note } : {}),
    languages: siteTranslateLanguages().map(l => countsOf(l, page.boxes, rows))
  }
}

/** The translations of one page for the admin form: what is left to do in every language, and the texts of one. */
export async function getSiteTranslations(event: H3Event, path: string, lang: string): Promise<SitePageTranslations> {
  const db = useAdminSupabase(event)
  const language = lang ? requireLanguage(lang) : null
  const page = await loadPage(event, db, path)
  const [rows, capReached] = await Promise.all([loadRows(db, page.path), capReachedNow(db)])
  return stateOf(page, rows, capReached, language?.code ?? null)
}

// ---------- After a publish ----------

/**
 * Called right after the English of a page was published (`wasLive` is what the website showed before, `nowLive`
 * what it shows now): the text staff changed that has no translation yet is translated into every other language.
 *
 * A text counts as translated when a translation is saved for it, or the website's own translation (i18n/phrases)
 * has it. A new automatic translation is marked "needs a look" when the box had a hand-corrected translation for
 * its previous English: that wording is now replaced.
 *
 * Never throws: the English is published whatever happens here.
 */
export async function translatePublished(event: H3Event, rawPath: string, wasLive: unknown, nowLive: unknown): Promise<SiteTranslateReport | undefined> {
  const languages = siteTranslateLanguages()
  if (!languages.length) return undefined
  const path = cleanPagePath(rawPath)
  try {
    const original = await originalOf(event, path)
    if (!original) return undefined
    const db = useAdminSupabase(event)
    const after = boxesOf(path, original, nowLive)
    const previous = previousEnglish(boxesOf(path, original, wasLive), after)
    const rows = await loadRows(db, path)
    const todo = new Map<string, Todo[]>()
    for (const l of languages) {
      const mine = rows.filter(r => r.lang === l.code)
      const have = new Set(mine.map(r => r.source))
      const corrected = new Set(mine.filter(r => r.manual).map(r => r.source))
      todo.set(l.code, textsToTranslate(after, english => have.has(english) || !!ownTranslation(l.code, english))
        .map(box => ({ box, look: translationNeedsLook(previous.get(box.english), corrected) })))
    }
    const round = await translateTodo(event, path, todo)
    return reportOf(languages, after, round.done.size ? await loadRows(db, path) : rows, round)
  } catch (err) {
    console.error(`[website] translating ${path} after a publish:`, (err as Error)?.message)
    return { languages: [], stop: 'unavailable', message: 'The other languages could not be translated just now. Open the page in each language here and press "Translate what is missing".' }
  }
}

function reportOf(languages: { code: string; name: string }[], boxes: SiteBox[], rows: Row[], round: Round): SiteTranslateReport {
  const list = languages.map(l => ({ ...countsOf(l, boxes, rows), translated: round.done.get(l.code) ?? 0 }))
  return { languages: list, stop: round.stop, message: siteTranslateMessage(list, round.stop) }
}

// ---------- Changing a translation by hand ----------

const pathRule = z.string().trim().min(1).max(150)
const langRule = z.string().trim().min(2).max(12)
/** `english` is the text of the box as it is published now; `text: null` means "back to the automatic translation". */
export const siteTranslationSaveSchema = z.object({
  path: pathRule,
  lang: langRule,
  english: z.string().min(1).max(PAGE_TEXT_LIMITS.text),
  text: z.string().max(PAGE_TEXT_LIMITS.text + 200).nullable()
})
export const siteTranslateMissingSchema = z.object({ path: pathRule, lang: langRule })

const short = (text: string) => (text.length > 120 ? `${text.slice(0, 117)}…` : text)

/**
 * Saves the translation a person typed for one English text of a page, or (with `text: null`) takes their wording
 * out again: the automatic translation, or the website's own, shows again, and when there is neither it is made now.
 * Visitors see the change within about a minute.
 */
export async function saveSiteTranslation(event: H3Event, staff: Staff, input: z.output<typeof siteTranslationSaveSchema>): Promise<SitePageTranslations> {
  const db = useAdminSupabase(event)
  const language = requireLanguage(input.lang)
  const page = await loadPage(event, db, input.path)
  const box = siteEnglishTexts(page.boxes).find(b => b.english === input.english)
  if (!box) throw createError({ statusCode: 409, message: 'The English of this box was changed in the meantime. Reload this page to see the text that is on the website now.' })
  const row = (await loadRows(db, page.path, language.code)).find(r => r.source === box.english)
  const now = new Date().toISOString()
  let note = ''

  if (input.text === null) {
    if (row?.manual) {
      if (row.auto_text) {
        const { error } = await db.from(TABLE).update({ text: row.auto_text, manual: false, needs_look: false, updated_by: '', updated_at: now }).eq('id', row.id)
        if (error) dbError(error, 'put the automatic translation back')
      } else {
        const { error } = await db.from(TABLE).delete().eq('id', row.id)
        if (error) dbError(error, 'remove a typed translation')
        // Nothing to fall back on: it is translated now. If that cannot be done, the box shows the English and waits.
        if (!ownTranslation(language.code, box.english)) {
          const round = await translateTodo(event, page.path, new Map([[language.code, [{ box, look: false }]]]))
          if (!round.done.get(language.code)) {
            note = round.stop === 'cap'
              ? `Your wording was taken out. ${siteTranslateBlock(true)}`
              : 'Your wording was taken out, but the automatic translation could not be made just now, so visitors see the English in this box. Press "Translate what is missing" to try again.'
          }
        }
      }
      forgetSitePages()
      await logAdmin(event, staff, 'website.translation_reset', null, { page: page.path, language: language.name, english: short(box.english) })
    }
  } else {
    const text = tidySiteTranslation(box, input.text)
    const problem = siteTranslationProblem(box, text)
    if (problem) throw createError({ statusCode: 422, message: problem })
    if (row && !row.manual && row.text === text) {
      // The automatic wording was read and left as it is: it no longer needs a look.
      const { error } = await db.from(TABLE).update({ needs_look: false, updated_by: staff.email, updated_at: now }).eq('id', row.id)
      if (error) dbError(error, 'save translation')
    } else if (row) {
      // The automatic translation is kept beside the person's wording, for "Back to the automatic translation".
      const { error } = await db.from(TABLE).update({
        text, manual: true, needs_look: false, auto_text: row.manual ? row.auto_text : row.text, updated_by: staff.email, updated_at: now
      }).eq('id', row.id)
      if (error) dbError(error, 'save translation')
    } else {
      const { error } = await db.from(TABLE).insert({ path: page.path, lang: language.code, source: box.english, text, manual: true, updated_by: staff.email, updated_at: now })
      // The automatic translation of this text arrived in the same moment.
      if (error && (error as { code?: string }).code === '23505') throw createError({ statusCode: 409, message: 'This box was translated in the same moment. Reload this page and try again.' })
      if (error) dbError(error, 'save translation')
    }
    forgetSitePages()
    await logAdmin(event, staff, 'website.translation_save', null, { page: page.path, language: language.name, english: short(box.english), translation: short(text) })
  }

  const [rows, capReached] = await Promise.all([loadRows(db, page.path), capReachedNow(db)])
  return stateOf(page, rows, capReached, language.code, note)
}

// ---------- "Translate what is missing" ----------

/** What the page showed before its last publish, to know which boxes were just changed. Empty when it cannot be told. */
async function boxesBefore(db: SupabaseClient, page: PageNow): Promise<SiteBox[]> {
  const { data, error } = await db.from('site_page_history').select('content').eq('path', page.path)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).range(1, 1)
  if (error || !data?.length) return []
  return boxesOf(page.path, page.original, (data[0] as { content: unknown }).content)
}

/**
 * Translates the texts of a page that still wait in one language: the ones a publish could not do (the AI could not
 * be reached, the limit was used up, there was too much for one go).
 */
export async function translateMissing(event: H3Event, staff: Staff, input: z.output<typeof siteTranslateMissingSchema>): Promise<SitePageTranslations> {
  const db = useAdminSupabase(event)
  const language = requireLanguage(input.lang)
  const page = await loadPage(event, db, input.path)
  const mine = await loadRows(db, page.path, language.code)
  const have = new Set(mine.map(r => r.source))
  const corrected = new Set(mine.filter(r => r.manual).map(r => r.source))
  const waiting = textsToTranslate(page.boxes, english => have.has(english) || !!ownTranslation(language.code, english))
  let note = `Nothing is waiting in ${language.name}.`
  if (waiting.length) {
    const previous = previousEnglish(await boxesBefore(db, page), page.boxes)
    const round = await translateTodo(event, page.path, new Map([[language.code, waiting.map(box => ({ box, look: translationNeedsLook(previous.get(box.english), corrected) }))]]))
    const done = round.done.get(language.code) ?? 0
    const report = reportOf([language], page.boxes, done ? await loadRows(db, page.path, language.code) : mine, round)
    note = report.message || note
    if (done) await logAdmin(event, staff, 'website.translate', null, { page: page.path, language: language.name, translated: done, ...(report.languages[0]?.waiting ? { waiting: report.languages[0].waiting } : {}) })
  }
  const [rows, capReached] = await Promise.all([loadRows(db, page.path), capReachedNow(db)])
  return stateOf(page, rows, capReached, language.code, note)
}
