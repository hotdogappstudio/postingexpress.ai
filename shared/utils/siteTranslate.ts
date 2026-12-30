/**
 * The public pages in the website's other languages, for the text staff change in the admin area (Website → Pages).
 *
 * Staff write in English. When they publish a change, the server has AI translate the changed text into every other
 * language the website is built in, with the same rules as the rest of the website's text (shared/utils/uiTranslate.ts),
 * and the translations go live by themselves. Staff can read and correct each one in the admin form.
 *
 * A translation belongs to a page, a language and the English text it was made from. The public page looks it up by
 * the English that is published now, so an old translation can never show under a new English text.
 *
 * AI costs money, so the limit is here, with the wording staff read when it is reached. Everything in this file is
 * plain logic with no database and no AI call in it, so it can be tested on its own (scripts/test-website.mjs). The
 * part that asks the AI and saves is server/services/admin/siteTranslate.ts.
 */
import { PAGE_TEXT_LIMITS, pageBoxProblem, pageTextItems, resolvePageText, tidyPageText } from './pageText'
import type { PageTextBox, PageTextDef, PageTextRow } from './pageText'
import { SEO_DESCRIPTION, SEO_TITLE } from './sitePages'
import { UI_LANGUAGE_DEFAULT, builtUiLanguages } from './uiLanguages'
import type { UiLanguage } from './uiLanguages'
import { translationProblem } from './uiTranslate'
import type { TranslateItem, TranslateStyle } from './uiTranslate'

/**
 * The limits. Change a number here and it holds everywhere: the server, the admin form and the messages staff read.
 *
 * - `monthlyCapUsd`: what translating the pages may cost in one calendar month (UTC). Once it is reached nothing is
 *   translated automatically until the next month: a change is still published, and its translation waits.
 *   (Measured in December 2026: publishing one or two changed boxes costs about 1.5 cents per language, most of it
 *   for the instructions the AI is given each time; a whole page rewritten is a few tens of cents per language.)
 * - `requestSeconds`: how long one Publish, or one press of "Translate what is missing", may spend translating.
 *   What is not done by then waits for the next press.
 * - `originalsToo`: false means only staff's own wording is translated from here. Text that is still as it is
 *   written in the site's code is translated with the rest of the website (`npm run i18n:translate`), so it is paid
 *   for once and corrected in one place. Set it to true to have the server translate that text as well when the
 *   website's own translation of it is missing.
 */
export const SITE_TRANSLATE = {
  monthlyCapUsd: 20,
  requestSeconds: 45,
  originalsToo: false
} as const

/** The languages a page is translated into: every language that is built except English, also one still being checked. */
export const siteTranslateLanguages = (): UiLanguage[] => builtUiLanguages().filter(l => l.code !== UI_LANGUAGE_DEFAULT)
export const isSiteTranslateLanguage = (code: unknown): boolean => siteTranslateLanguages().some(l => l.code === code)

// ---------- The English a page shows ----------

/** One box of a page with the English that is in it. */
export interface SiteBox {
  /** Which box: 'title', 'description', a field ('heroTitle') or one box of a list ('faqs.2.a': third question, answer). */
  id: string
  /** Where it is, for the person: "Questions and answers, The questions, question 3, Answer". */
  label: string
  kind: 'title' | 'description' | 'line' | 'text'
  english: string
  /** A line that can have **bold** words and [links](address). */
  rich?: boolean
  /** Curly braces mark words for a special look: {like this} and {{like this}}. */
  marks?: boolean
  /** In a box with marks: the words in curly braces the page fills in itself, which must be copied as they are. */
  values?: string[]
  /** Staff's own wording: the site's code does not have this text for this page. */
  changed: boolean
}

export interface SitePageEnglish {
  /** The title and description the page shows now, and the ones written in the site's code. */
  title: string
  description: string
  originalTitle: string
  originalDescription: string
  /** The page's list of visible text, when it has one, and what staff changed in it (`live.text`). */
  def?: Pick<PageTextDef, 'sections' | 'values'>
  text?: unknown
}

/** Every box of a page that has English in it, in the order of the admin form: title, description, then the text. */
export function sitePageBoxes(page: SitePageEnglish): SiteBox[] {
  const boxes: SiteBox[] = [
    { id: 'title', label: 'Title', kind: 'title', english: page.title, changed: page.title !== page.originalTitle },
    { id: 'description', label: 'Description', kind: 'description', english: page.description, changed: page.description !== page.originalDescription }
  ]
  const def = page.def
  if (def) {
    const filled = Object.keys(def.values ?? {})
    // Every text the code has for this page. A row of a list that was only moved is not staff's own wording.
    const originals = new Set<string>()
    for (const item of pageTextItems(def)) {
      if (item.kind !== 'list') originals.add(item.original)
      else for (const row of item.original) for (const c of item.columns) originals.add(row[c.id] ?? '')
    }
    const box = (id: string, label: string, b: PageTextBox, english: string): SiteBox => {
      const values = b.marks ? filled.filter(v => english.includes(`{${v}}`)) : []
      return { id, label, kind: b.kind, english, ...(b.rich ? { rich: true } : {}), ...(b.marks ? { marks: true } : {}), ...(values.length ? { values } : {}), changed: !originals.has(english) }
    }
    const now = resolvePageText(def, page.text)
    for (const section of def.sections) {
      for (const item of section.fields) {
        if (item.kind !== 'list') { boxes.push(box(item.id, `${section.name}, ${item.label}`, item, now[item.id] as string)); continue }
        ;(now[item.id] as PageTextRow[]).forEach((row, i) => {
          for (const c of item.columns) {
            boxes.push(box(`${item.id}.${i}.${c.id}`, `${section.name}, ${item.label}, ${item.rowName} ${i + 1}${item.columns.length > 1 ? `, ${c.label}` : ''}`, c, row[c.id] ?? ''))
          }
        })
      }
    }
  }
  // A box that is left empty shows nothing, in any language.
  return boxes.filter(b => b.english)
}

/** The boxes with each English text once: the same words in two boxes are one translation. */
export function siteEnglishTexts(boxes: readonly SiteBox[]): SiteBox[] {
  const seen = new Set<string>()
  return boxes.filter(b => !seen.has(b.english) && !!seen.add(b.english))
}

/**
 * Which texts of a page the AI is asked to translate into one language: staff's own wording that has no translation
 * yet. `has` says whether an English text has one: a saved translation, or the website's own (i18n/phrases).
 */
export function textsToTranslate(boxes: readonly SiteBox[], has: (english: string) => boolean): SiteBox[] {
  const todo = siteEnglishTexts(boxes).filter(b => (b.changed || SITE_TRANSLATE.originalsToo) && !has(b.english))
  // Staff's own wording first: it is what was just published, so it must not be the part that runs out of time.
  return [...todo.filter(b => b.changed), ...todo.filter(b => !b.changed)]
}

// ---------- "Needs a look" ----------

/**
 * For every box whose English was just changed: the new English, with what the box said before. A text that only
 * moved to another box (a row of a list went up or down) is still on the page, with its translation, and is not
 * counted as "before".
 */
export function previousEnglish(before: readonly SiteBox[], after: readonly SiteBox[]): Map<string, string[]> {
  const was = new Map(before.map(b => [b.id, b.english]))
  const still = new Set(after.map(b => b.english))
  const out = new Map<string, string[]>()
  for (const b of after) {
    const old = was.get(b.id)
    if (!old || old === b.english || still.has(old)) continue
    out.set(b.english, [...(out.get(b.english) ?? []), old])
  }
  return out
}

/**
 * Whether a new automatic translation should be checked by a person: the box had another English text before, and a
 * person had corrected the translation of that text. Their wording is now replaced by the AI's, so they should see it.
 * `corrected` is the English texts that have a hand-corrected translation in the language.
 */
export const translationNeedsLook = (previous: readonly string[] | undefined, corrected: ReadonlySet<string>): boolean =>
  !!previous?.some(p => corrected.has(p))

// ---------- What the AI is given ----------

/** Terms, privacy, cancellation and data deletion are translated formally and exactly; every other page like an advert. */
const LEGAL_PAGES: readonly string[] = ['/privacy', '/terms', '/cancellation-policy', '/data-deletion']
export const siteTranslateStyle = (path: string): TranslateStyle => (LEGAL_PAGES.includes(path) ? 'legal' : 'marketing')

/** One box as the AI is given it (see TranslateItem in uiTranslate.ts). `where` tells a heading from a button. */
export function toTranslateItem(box: SiteBox, path: string): TranslateItem {
  const where = box.kind === 'title' ? `the title of the page ${path}, as shown in search results`
    : box.kind === 'description' ? `the description of the page ${path}, as shown under its title in search results`
      : `the page ${path}: ${box.label}`
  return { english: box.english, style: siteTranslateStyle(path), where, ...(box.marks ? { marks: true, ...(box.values?.length ? { values: box.values } : {}) } : {}) }
}

// ---------- What staff see ----------

/**
 * Where the words visitors read in another language come from:
 *   'manual'  a person typed or corrected them;
 *   'look'    translated automatically after the English changed, in place of a wording corrected by hand;
 *   'auto'    translated automatically;
 *   'own'     the website's own translation (i18n/phrases), as for the text in the site's code;
 *   'none'    there is no translation: visitors see the English.
 */
export type SiteTranslationFrom = 'manual' | 'look' | 'auto' | 'own' | 'none'
export const SITE_TRANSLATION_LABELS: Record<SiteTranslationFrom, string> = {
  own: 'From the website\'s own translation',
  auto: 'Translated automatically',
  manual: 'Corrected by hand',
  look: 'Needs a look',
  none: 'Not translated yet: visitors see the English'
}

/** A saved translation wins over the website's own, as on the public page. */
export function siteTranslationFrom(saved: { manual: boolean; needsLook: boolean } | null | undefined, own: boolean): SiteTranslationFrom {
  if (saved) return saved.manual ? 'manual' : saved.needsLook ? 'look' : 'auto'
  return own ? 'own' : 'none'
}

/** How many texts of a page wait for a translation, and how many should be checked by a person. */
export function siteTranslationCounts(boxes: readonly SiteBox[], fromOf: (english: string) => SiteTranslationFrom): { waiting: number; look: number } {
  let waiting = 0
  let look = 0
  for (const b of siteEnglishTexts(boxes)) {
    const from = fromOf(b.english)
    if (from === 'look') look++
    else if (from === 'none' && (b.changed || SITE_TRANSLATE.originalsToo)) waiting++
  }
  return { waiting, look }
}

/** One translation as the admin form shows it. */
export interface SiteTranslation {
  /** What visitors read. */
  text: string
  from: SiteTranslationFrom
  /** Who saved it last and when. Null for the website's own translation. */
  by: string | null
  at: string | null
}

export interface SiteTranslateLanguage {
  code: string
  name: string
  /** Texts staff changed that have no translation: visitors see the English. */
  waiting: number
  /** Automatic translations that replaced a wording corrected by hand. */
  look: number
}

/** The translations of one page for the admin form. */
export interface SitePageTranslations {
  path: string
  /** This month's limit for automatic translation is used up (see siteTranslateBlock). */
  capReached: boolean
  /** Every language the page is translated into, with what is left to do in it. */
  languages: SiteTranslateLanguage[]
  /** The language `texts` is in, or null when only the numbers were asked for. */
  lang: string | null
  /** English text → what visitors read instead. A text with no translation is not in it. */
  texts: Record<string, SiteTranslation>
  /** After "Translate what is missing" or "Back to the automatic translation": what happened, in words. */
  note?: string
}

// ---------- Checking what staff typed ----------

const tidyKind = (box: Pick<SiteBox, 'kind'>) => (box.kind === 'text' ? 'text' : 'line')

/** A typed translation as it is kept: tidied like the English of the same box. Empty when it is not text. */
export const tidySiteTranslation = (box: Pick<SiteBox, 'kind'>, value: unknown): string => tidyPageText(value, tidyKind(box)) ?? ''

/** The words in single curly braces of a text: values the page fills in itself. */
const valuesIn = (text: string) => [...new Set([...text.matchAll(/(?<!\{)\{(\w+)\}(?!\})/g)].map(m => m[1]!))]
const times = (text: string, part: string) => text.split(part).length - 1

/**
 * Why a translation a person typed cannot be saved, in words for that person, or null when it can. `text` is already
 * tidied. The same length limits as the English box, and the same checks every automatic translation has to pass.
 */
export function siteTranslationProblem(box: Pick<SiteBox, 'kind' | 'english' | 'rich' | 'marks' | 'values'>, text: string): string | null {
  if (!text) return 'Write the translation first. To take your own wording out again, press "Back to the automatic translation".'
  const limit = box.kind === 'title' ? SEO_TITLE.max : box.kind === 'description' ? SEO_DESCRIPTION.max : PAGE_TEXT_LIMITS[box.kind]
  if (text.length > limit) return `This translation is too long (${text.length.toLocaleString('en')} characters). Keep it to ${limit.toLocaleString('en')}.`
  if (box.kind === 'title' || box.kind === 'description') {
    if (/[<>]/.test(text)) return 'The translation cannot contain < or >.'
  } else {
    const message = pageBoxProblem({ id: '', label: '', kind: box.kind, rich: box.rich, marks: box.marks }, text)
    if (message) return message
  }
  // Said on its own because it is the mistake that is made most: a value the page fills in was translated or left out.
  for (const value of box.marks ? box.values ?? [] : valuesIn(box.english)) {
    const part = `{${value}}`
    if (times(text, part) !== times(box.english, part)) {
      return `Keep ${part} in the translation exactly as it is in the English, with its curly braces${times(box.english, part) > 1 ? `, ${times(box.english, part)} times` : ''}. The page fills it in itself.`
    }
  }
  const problem = translationProblem(box, text)
  return problem ? `This translation cannot be saved: ${problem}.` : null
}

// ---------- Telling staff what happened ----------

/** Why the automatic translation is off, in plain words. Empty when it is not. */
export function siteTranslateBlock(capReached: boolean, now = new Date()): string {
  if (!capReached) return ''
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
  return `This month's $${SITE_TRANSLATE.monthlyCapUsd} limit for automatic translation is used up. It starts again on ${next.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}. Until then a text with no translation shows in English, unless you type the translation yourself.`
}

/**
 * Why some texts were not translated:
 *   'cap'          this month's limit is used up;
 *   'unavailable'  the AI could not be reached;
 *   'time'         there was more than fits in one go;
 *   'check'        the AI's translation failed its checks twice (a {value} or a link went missing).
 */
export type SiteTranslateStop = '' | 'cap' | 'unavailable' | 'time' | 'check'

/** What one round of translating did, per language. `translated` is how many texts were translated just now. */
export interface SiteTranslateReport {
  languages: (SiteTranslateLanguage & { translated: number })[]
  stop: SiteTranslateStop
  /** The same in words. Empty when there was nothing to translate. */
  message: string
}

const boxes = (n: number) => (n === 1 ? '1 box' : `${n.toLocaleString('en')} boxes`)
const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '')

/** One round of translating in words: which languages were done, which still wait and why. Empty when nothing was to do. */
export function siteTranslateMessage(languages: SiteTranslateReport['languages'], stop: SiteTranslateStop, now = new Date()): string {
  const done = languages.filter(l => l.translated > 0 && l.waiting === 0)
  const waiting = languages.filter(l => l.waiting > 0)
  const parts: string[] = []
  if (done.length) parts.push(`Translated into ${list(done.map(l => l.name))}.`)
  if (waiting.length) {
    parts.push(`Still waiting: ${list(waiting.map(l => `${l.name} (${boxes(l.waiting)})`))}. Visitors see the English there for now.`)
    if (stop === 'cap') parts.push(siteTranslateBlock(true, now))
    else if (stop === 'unavailable') parts.push('The AI could not be reached. Press "Translate what is missing" in that language to try again.')
    else if (stop === 'time') parts.push('There was more than fits in one go. Press "Translate what is missing" in that language to carry on.')
    else parts.push('The automatic translation did not pass its checks. Press "Translate what is missing" in that language to try again, or type the translation yourself.')
  }
  const look = languages.filter(l => l.translated > 0 && l.look > 0)
  if (look.length) parts.push(`${list(look.map(l => `${l.name} (${boxes(l.look)})`))}: a translation that was corrected by hand was replaced, so it needs a look.`)
  return parts.join(' ')
}
