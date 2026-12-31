/**
 * Broadcast emails: one email from staff to every registered login (a seasonal greeting, an announcement), written
 * in the admin Inbox under Broadcasts. It has a cover picture, a subject, the text and a footer, in English and in
 * each of the website's other languages; everyone gets the version in the language saved on their login.
 *
 * Here: the limits, how the text staff type becomes an email, which language a person gets, and what keeps a
 * broadcast from being sent. Everything in this file is plain logic with no database, no email and no AI call in
 * it, so it can be tested on its own (scripts/test-broadcast.mjs). The part that saves and sends is
 * server/services/admin/broadcasts.ts and server/services/broadcast.service.ts.
 */
import { emailLogoHtml } from './company'
import { isSafeLink, tidyPageText } from './pageText'
import { fillPhrase, phrase } from './phrases'
import type { Say } from './phrases'
import { SITE_MEDIA_BUCKET } from './siteMedia'
import { UI_LANGUAGE_DEFAULT, liveUiLanguages, normalizeUiLanguage, uiLanguage, uiLanguageTag } from './uiLanguages'
import type { UiLanguage } from './uiLanguages'
import type { TranslateItem } from './uiTranslate'

// ---------- Limits ----------

/**
 * How long each part can be, in characters. A translation gets the same room as the English. The signs that say
 * how words look, and the address of each picture (about 130 characters), count too.
 */
export const BROADCAST_LIMITS = { subject: 150, body: 10000, footer: 2000 } as const

/**
 * "Translate with AI" costs money, so the limit is here, with the wording staff read when it is reached.
 * - `monthlyCapUsd`: what the button may cost in one calendar month (UTC). One press for all nine languages is
 *   about 20 cents, most of it for the instructions the AI is given each time. Once the limit is reached the
 *   button is off until the next month; staff can still type a translation themselves.
 * - `requestSeconds`: how long one press may spend translating. A language that is not done by then waits for the
 *   next press.
 */
export const BROADCAST_TRANSLATE = { monthlyCapUsd: 10, requestSeconds: 50 } as const

/**
 * How the emails go out (server/services/broadcast.service.ts). A timed job runs every minute.
 * - `batchSize`: how many emails the mail service takes in one call (Resend: 100).
 * - `batchesPerRun`: how many such calls one run makes, so a run sends at most 800 emails (48,000 an hour). Not
 *   more than 10: the database answers one question with 1,000 rows at most.
 * - `pauseMs`: the wait between two calls (Resend allows two a second).
 * - `runSeconds`: a run starts no new call after this long; what it had taken goes back in line.
 * - `maxTries`: how often handing an email over may go wrong before it counts as failed.
 */
export const BROADCAST_SEND = { batchSize: 100, batchesPerRun: 8, pauseMs: 600, runSeconds: 45, maxTries: 5 } as const

/**
 * What to do when the mail service does not take an email (or a group of them). `status` is the HTTP status of its
 * answer (0 when it did not answer at all) and `name` its own name for the problem.
 *   'retry'     its own trouble, or no answer: the same call is made again by a later run;
 *   'rate'      too many calls in one second: wait a moment and go on;
 *   'quota'     the day's or month's allowance of the plan is used up: stop, and go on when there is room again;
 *   'setup'     the key is wrong or the sending address is not allowed: stop until someone has fixed it;
 *   'mismatch'  the call was made before with other content under the same name: send the emails one by one;
 *   'refused'   something in the email itself is not accepted (a broken address): a group is then sent one by one,
 *               and a single email counts as failed.
 */
export type BroadcastFailure = 'retry' | 'rate' | 'quota' | 'setup' | 'mismatch' | 'refused'
export function broadcastFailureKind(status: number, name = ''): BroadcastFailure {
  if (status === 429) return /quota/i.test(name) ? 'quota' : 'rate'
  if (status === 401 || status === 403) return 'setup'
  if (status === 409) return /invalid_idempoten/i.test(name) ? 'mismatch' : 'retry'
  if (status === 408 || status === 0 || status >= 500) return 'retry'
  return 'refused'
}

/** How many failed addresses the admin page lists for one broadcast. */
export const BROADCAST_FAILED_SHOWN = 50

/**
 * The kinds of library picture that can be picked as the cover: every photo. The library (Website → Files) keeps
 * photos as WebP, which Outlook on Windows and some older mail apps show as an empty box, so the email never shows
 * the library picture itself: the moment a cover is picked the broadcast gets a JPG copy of its own (see
 * server/services/admin/broadcastCover.ts). A GIF is copied as it is, because it may move. An SVG drawing is left
 * out: mail apps do not show it, and it has no size of its own to make a photo from.
 */
export const BROADCAST_COVER_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']
export const BROADCAST_COVER_TYPE_WORDS = 'JPG, PNG, WebP, AVIF or GIF'
/** The kinds that go into the email as they are. Every other kind becomes a JPG. */
export const broadcastCoverKept = (contentType: string) => contentType === 'image/gif'
/** The cover is shown 600 pixels wide. A copy of the picture about twice that wide stays sharp on every screen. */
export const BROADCAST_COVER_WIDTH = 600
/** How wide the email's own copy of the cover is at most, in pixels. A smaller picture keeps its size. */
export const BROADCAST_COVER_COPY_WIDTH = BROADCAST_COVER_WIDTH * 2

export type BroadcastStatus = 'draft' | 'sending' | 'sent' | 'canceled'
export const BROADCAST_STATUSES: readonly BroadcastStatus[] = ['draft', 'sending', 'sent', 'canceled']

// ---------- The words ----------

/** The three parts staff write, in one language. */
export interface BroadcastText { subject: string; body: string; footer: string }

/**
 * One language as it is saved. English has only the three parts. Another language also remembers:
 * `manual`: a person typed or corrected it (the AI then never replaces it by itself);
 * `from`: a fingerprint of the English it was made from (see broadcastSourceKey), to tell when the English changed.
 */
export interface BroadcastVersion extends BroadcastText { manual?: boolean; from?: string }
export type BroadcastTexts = Record<string, BroadcastVersion>

/** The languages a broadcast can be written in: the ones visitors can pick, English first. */
export const broadcastLanguages = (): UiLanguage[] => liveUiLanguages()
export const isBroadcastLanguage = (code: unknown): boolean => broadcastLanguages().some(l => l.code === code)
const languageName = (code: string) => uiLanguage(code)?.name ?? code

const EMPTY: BroadcastText = { subject: '', body: '', footer: '' }

/** The three parts as they are kept: the subject is one line, the text and footer have no stray spaces. */
export function tidyBroadcastText(value: unknown): BroadcastText {
  const v = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  return {
    subject: tidyPageText(v.subject, 'line') ?? '',
    body: tidyPageText(v.body, 'text') ?? '',
    footer: tidyPageText(v.footer, 'text') ?? ''
  }
}

export const isEmptyBroadcastText = (t: BroadcastText | null | undefined) => !t || (!t.subject && !t.body && !t.footer)
const sameText = (a: BroadcastText, b: BroadcastText) => a.subject === b.subject && a.body === b.body && a.footer === b.footer

/**
 * A short fingerprint of the English. A translation remembers the one it was made from: when the two differ, the
 * English was changed afterwards and the translation may say something else.
 */
export function broadcastSourceKey(english: BroadcastText): string {
  const text = `${english.subject}\u0001${english.body}\u0001${english.footer}`
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return `${hash.toString(36)}-${text.length.toString(36)}`
}

/** What is saved for a broadcast, read with care: only languages we have, only text, nothing unexpected. */
export function readBroadcastTexts(saved: unknown): BroadcastTexts {
  const raw = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved as Record<string, unknown> : {}
  const out: BroadcastTexts = { [UI_LANGUAGE_DEFAULT]: tidyBroadcastText(raw[UI_LANGUAGE_DEFAULT]) }
  for (const [key, value] of Object.entries(raw)) {
    const code = normalizeUiLanguage(key)
    if (!code || code === UI_LANGUAGE_DEFAULT || !value || typeof value !== 'object') continue
    const text = tidyBroadcastText(value)
    if (isEmptyBroadcastText(text)) continue
    const v = value as Record<string, unknown>
    out[code] = { ...text, manual: v.manual === true, from: typeof v.from === 'string' ? v.from : '' }
  }
  return out
}

/** The English of a broadcast. */
export const broadcastEnglish = (texts: BroadcastTexts): BroadcastText => {
  const en = texts[UI_LANGUAGE_DEFAULT]
  return en ? { subject: en.subject, body: en.body, footer: en.footer } : { ...EMPTY }
}

/**
 * Where one language stands:
 *   'empty'   nothing is written in it: its readers get the English;
 *   'auto'    translated by AI from the English as it is now;
 *   'manual'  typed or corrected by a person, for the English as it is now;
 *   'stale'   made from an English text that was changed afterwards. It has to be translated again, or looked at
 *             and confirmed, before the broadcast can be sent.
 */
export type BroadcastVersionState = 'empty' | 'auto' | 'manual' | 'stale'
export function broadcastVersionState(texts: BroadcastTexts, code: string): BroadcastVersionState {
  if (code === UI_LANGUAGE_DEFAULT) return isEmptyBroadcastText(texts[code]) ? 'empty' : 'manual'
  const v = texts[code]
  if (isEmptyBroadcastText(v)) return 'empty'
  if ((v!.from ?? '') !== broadcastSourceKey(broadcastEnglish(texts))) return 'stale'
  return v!.manual ? 'manual' : 'auto'
}
export const BROADCAST_VERSION_LABELS: Record<BroadcastVersionState, string> = {
  empty: 'Not written: readers get the English',
  auto: 'Translated by AI',
  manual: 'Written by hand',
  stale: 'The English changed'
}

/**
 * What staff sent from the form, put together with what was saved. A language that is not in `input` stays as it
 * was; one that comes back with all three parts empty is taken out. A language whose words differ from the saved
 * ones was typed by a person, for the English as it is now. `confirm` lists the languages a person looked at after
 * the English changed and found still right.
 */
export function mergeBroadcastTexts(saved: BroadcastTexts, input: Record<string, unknown>, confirm: readonly string[] = []): BroadcastTexts {
  const english = UI_LANGUAGE_DEFAULT in input ? tidyBroadcastText(input[UI_LANGUAGE_DEFAULT]) : broadcastEnglish(saved)
  const key = broadcastSourceKey(english)
  const out: BroadcastTexts = { [UI_LANGUAGE_DEFAULT]: english }
  for (const { code } of broadcastLanguages()) {
    if (code === UI_LANGUAGE_DEFAULT) continue
    const was = isEmptyBroadcastText(saved[code]) ? null : saved[code]!
    const now = code in input ? tidyBroadcastText(input[code]) : was
    if (!now || isEmptyBroadcastText(now)) continue
    const typed = !was || !sameText(was, now)
    out[code] = {
      subject: now.subject, body: now.body, footer: now.footer,
      manual: typed ? true : !!was!.manual,
      from: typed || confirm.includes(code) ? key : was!.from ?? ''
    }
  }
  return out
}

/** The AI's translation of the English as it is now, put in place of whatever the language had. */
export function withBroadcastTranslation(texts: BroadcastTexts, code: string, translated: BroadcastText): BroadcastTexts {
  return { ...texts, [code]: { ...tidyBroadcastText(translated), manual: false, from: broadcastSourceKey(broadcastEnglish(texts)) } }
}

/**
 * The languages one press of "Translate with AI" fills in: the ones with nothing written, and the ones the AI
 * translated before whose English has changed since. A language a person wrote is never replaced by itself.
 */
export function broadcastLanguagesToTranslate(texts: BroadcastTexts): string[] {
  return broadcastLanguages().map(l => l.code).filter((code) => {
    if (code === UI_LANGUAGE_DEFAULT) return false
    const state = broadcastVersionState(texts, code)
    return state === 'empty' || (state === 'stale' && !texts[code]?.manual)
  })
}

// ---------- Checking what staff typed ----------

const LINK = /\[([^\]\n]+)\]\(([^)\s]*)\)/g
const PART_NAMES = { subject: 'subject', body: 'text', footer: 'footer' } as const

/** Where a link in an email may lead: another website, a page of our own, an email address or a phone number. */
export const isBroadcastLink = (href: string) => isSafeLink(href) && !href.startsWith('#')

/**
 * Why the words of one language cannot be saved, for the person, or null when they can. `text` is already tidied.
 * A draft may be half-written: what is missing only matters when it is sent (see broadcastSendProblem).
 */
export function broadcastTextProblem(text: BroadcastText, code: string): string | null {
  const name = languageName(code)
  for (const part of ['subject', 'body', 'footer'] as const) {
    const value = text[part]
    const limit = BROADCAST_LIMITS[part]
    if (value.length > limit) return `${name}: the ${PART_NAMES[part]} is too long (${value.length.toLocaleString('en')} characters). Keep it to ${limit.toLocaleString('en')}.`
    // Characters that cannot be shown (they come along when text is pasted from some programs).
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) return `${name}: the ${PART_NAMES[part]} has a hidden character in it that cannot be shown. Please type it again instead of pasting it.`
    if (part === 'subject') continue
    for (const [, , href] of value.matchAll(LINK)) {
      if (href!.includes(BROADCAST_NAME_SIGN)) return `${name}: ${BROADCAST_NAME_SIGN} (the reader's name) cannot be part of a link address. Put it in the words instead.`
      if (!isBroadcastLink(href!)) return `${name}: the link address "${href!.slice(0, 60)}" cannot be used in an email. Start it with https:// for another website, or with / for one of our own pages (for example /pricing).`
    }
  }
  return null
}

/** Why a broadcast cannot be saved as it is, or null. */
export function broadcastTextsProblem(texts: BroadcastTexts): string | null {
  for (const { code } of broadcastLanguages()) {
    const text = texts[code]
    const problem = text && !isEmptyBroadcastText(text) ? broadcastTextProblem(text, code) : null
    if (problem) return problem
  }
  return null
}

/**
 * Why a broadcast cannot be sent yet, for the person, or null when it can. The English needs a subject and a text.
 * Every other language that has something written needs both too, and must be made from the English as it is now.
 */
export function broadcastSendProblem(texts: BroadcastTexts): string | null {
  const english = broadcastEnglish(texts)
  if (!english.subject) return 'Write the English subject first.'
  if (!english.body) return 'Write the English text first.'
  const saved = broadcastTextsProblem(texts)
  if (saved) return saved
  for (const { code, name } of broadcastLanguages()) {
    if (code === UI_LANGUAGE_DEFAULT) continue
    const state = broadcastVersionState(texts, code)
    if (state === 'empty') continue
    const v = texts[code]!
    if (!v.subject) return `${name} has no subject. Write one, or empty that language so its readers get the English.`
    if (!v.body) return `${name} has no text. Write it, or empty that language so its readers get the English.`
    if (state === 'stale') return `${name} was made from an earlier English text. Translate it again, or check it and press "It is still right".`
  }
  return null
}

/** The languages a broadcast has a version in, English first: the ones their readers get instead of the English. */
export const broadcastVersions = (texts: BroadcastTexts): string[] =>
  broadcastLanguages().map(l => l.code).filter(code => code === UI_LANGUAGE_DEFAULT || broadcastVersionState(texts, code) !== 'empty')

/** The version a person gets: the language saved on their login when the broadcast has it, English otherwise. */
export function broadcastLanguageFor(saved: unknown, versions: readonly string[]): string {
  const code = normalizeUiLanguage(saved)
  return code && versions.includes(code) ? code : UI_LANGUAGE_DEFAULT
}

/** Who a broadcast would go to if Send were pressed now. */
export interface BroadcastAudience {
  total: number
  /** One row per version the broadcast has, English first, with how many people get that one. */
  versions: { lang: string; people: number }[]
  /** The languages people read the website in that this broadcast has no version for: they get the English. */
  fallback: { lang: string; people: number }[]
}

/**
 * Splits the people a broadcast goes to over its versions. `counts` is how many people have each language saved
 * on their login; `versions` the languages the broadcast is written in.
 */
export function broadcastAudienceSplit(counts: readonly { lang: string; people: number }[], versions: readonly string[]): BroadcastAudience {
  const byVersion = new Map<string, number>(versions.map(code => [code, 0]))
  const others = new Map<string, number>()
  let total = 0
  for (const { lang, people } of counts) {
    if (!(people > 0)) continue
    total += people
    const version = broadcastLanguageFor(lang, versions)
    byVersion.set(version, (byVersion.get(version) ?? 0) + people)
    // Someone with no language saved, or one we do not have, reads the website in English anyway.
    const own = normalizeUiLanguage(lang) ?? UI_LANGUAGE_DEFAULT
    if (version !== own) others.set(own, (others.get(own) ?? 0) + people)
  }
  const order = broadcastLanguages().map(l => l.code as string)
  const rows = (map: Map<string, number>) => [...map].map(([lang, people]) => ({ lang, people })).sort((a, b) => order.indexOf(a.lang) - order.indexOf(b.lang))
  return { total, versions: rows(byVersion), fallback: rows(others) }
}

// ---------- What the AI is given ----------

const WHERE: Record<keyof BroadcastText, string> = {
  subject: 'the subject line of a greeting email from PostingExpress.ai to its customers: short, warm, no full stop',
  body: 'the text of a greeting email from PostingExpress.ai to its customers. A blank line starts a new paragraph',
  footer: 'the small print at the bottom of an email from PostingExpress.ai to its customers (company name, address)'
}

/** The parts of the English that have words in them, as the AI is given them (see TranslateItem in uiTranslate.ts). */
export function broadcastTranslateItems(english: BroadcastText): (TranslateItem & { part: keyof BroadcastText })[] {
  return (['subject', 'body', 'footer'] as const).filter(part => english[part])
    .map(part => ({ part, english: english[part], style: part === 'footer' ? 'product' : 'marketing', where: WHERE[part] }))
}

/** Why the "Translate with AI" button is off, in plain words. Empty when it is not. */
export function broadcastTranslateBlock(capReached: boolean, now = new Date()): string {
  if (!capReached) return ''
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
  return `This month's $${BROADCAST_TRANSLATE.monthlyCapUsd} limit for translating broadcasts is used up. It starts again on ${next.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}. Until then you can type each language yourself.`
}

// ---------- The cover picture ----------

/** Why a picture from the library cannot be the cover, or null when it can. */
export function broadcastCoverProblem(file: { kind: string; contentType: string }): string | null {
  if (file.kind !== 'image') return 'The cover has to be a picture.'
  if (!BROADCAST_COVER_TYPES.includes(file.contentType)) return `The cover has to be a photo (${BROADCAST_COVER_TYPE_WORDS}). A drawing saved as SVG does not show in mail apps.`
  return null
}

/**
 * Which copy of a library picture the email's own copy is made from: the smallest one that is still at least as
 * wide as that copy will be (less to fetch, and just as sharp), or the picture itself when it has no such copy.
 * 0 means the picture itself. `width` is how wide the email's copy will be at most.
 */
export function broadcastCoverCopy(copies: readonly number[], width: number = BROADCAST_COVER_COPY_WIDTH): number {
  const wide = copies.filter(w => w >= width).sort((a, b) => a - b)
  return wide[0] ?? 0
}

// ---------- From text to email ----------

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]!)

/**
 * Two pages of ours open for the reader in person when an email links to them: the link then carries the secret
 * of that reader's own email, so the page knows who it is without a login. Staff put such a link in with the
 * "Unsubscribe link" and "Email preferences link" buttons of the text box, most often in the footer.
 */
export const BROADCAST_UNSUBSCRIBE_PAGE = '/unsubscribe'
export const BROADCAST_PREFERENCES_PAGE = '/email-preferences'
/** Where those two links lead for one reader. */
export interface BroadcastPersonalLinks { unsubscribe: string; preferences: string }
const isPersonalPage = (href: string) => href === BROADCAST_UNSUBSCRIBE_PAGE || href === BROADCAST_PREFERENCES_PAGE

/**
 * A link as it stands in an email: a page of our own gets the website's address in front, and the two personal
 * pages become the reader's own links when `personal` is given. Null when the address cannot be used.
 */
export function broadcastHref(href: string, site: string, personal?: BroadcastPersonalLinks): string | null {
  if (!isBroadcastLink(href)) return null
  if (personal && href === BROADCAST_UNSUBSCRIBE_PAGE) return personal.unsubscribe
  if (personal && href === BROADCAST_PREFERENCES_PAGE) return personal.preferences
  return href.startsWith('/') ? `${site.replace(/\/+$/, '')}${href}` : href
}

/**
 * How the words of a broadcast are kept: as plain text with a few signs in it that say how the email looks. Staff
 * never type the signs: the text box on the broadcast page shows everything as it will look, with buttons for each
 * (app/components/admin/BroadcastTextEditor.vue). Kept as text, the words can be counted, compared and translated
 * like every other text of the website, and nothing staff write or paste is ever treated as HTML.
 *
 * Around words:
 *   **words**                 bold
 *   _words_                   italic
 *   {u}words{/u}              underlined
 *   {s}words{/s}              struck through
 *   {mark}words{/mark}        marked with a yellow highlighter
 *   {red}words{/red}          in a colour (BROADCAST_COLORS)
 *   {large}words{/large}      bigger or smaller letters (BROADCAST_SIZES)
 *   [words](address)          a link
 *
 * A blank line starts a new paragraph, a line break a new line. A paragraph can also be:
 *   {center} or {right} in front: the paragraph (or the picture) stands in the middle or on the right
 *   - one                     a list with dots: every line starts with "- "
 *   1. one                    a numbered list: every line starts with a number and a full stop
 *   ---                       a dividing line
 *   ![what it shows](address){w300}       a picture, 300 pixels wide
 *   [![what it shows](address){w300}](/pricing)   a picture that is a link
 * {br} is a line break inside one item of a list.
 */
export const BROADCAST_TEXT_SIZE = 16
/** The footer's letters, in pixels. */
export const BROADCAST_FOOTER_SIZE = 12
/** The letter sizes staff can choose besides the normal one, in pixels, where the normal text is 16. */
export const BROADCAST_SIZES = { small: 13, large: 20, xlarge: 28, huge: 36 } as const
export type BroadcastSize = keyof typeof BROADCAST_SIZES
export const BROADCAST_SIZE_LABELS: Record<BroadcastSize, string> = { small: 'Small', large: 'Large', xlarge: 'Extra large', huge: 'Huge' }
const isBroadcastSize = (v: unknown): v is BroadcastSize => typeof v === 'string' && Object.hasOwn(BROADCAST_SIZES, v)

/** A size in pixels where the normal text is `base` pixels: the footer's letters are smaller than the text's. */
export const broadcastSizePx = (size: BroadcastSize, base: number = BROADCAST_TEXT_SIZE) =>
  Math.max(11, Math.round(BROADCAST_SIZES[size] * base / BROADCAST_TEXT_SIZE))

/** The colours words can have. Each is dark enough to read on the white of the email. */
export const BROADCAST_COLORS = {
  black: '#111827', grey: '#6b7280', red: '#dc2626', orange: '#c2410c', green: '#15803d', blue: '#2563eb', purple: '#6c47ff', pink: '#db2777'
} as const
export type BroadcastColor = keyof typeof BROADCAST_COLORS
export const BROADCAST_COLOR_LABELS: Record<BroadcastColor, string> = {
  black: 'Black', grey: 'Grey', red: 'Red', orange: 'Orange', green: 'Green', blue: 'Blue', purple: 'Purple', pink: 'Pink'
}
const isBroadcastColor = (v: unknown): v is BroadcastColor => typeof v === 'string' && Object.hasOwn(BROADCAST_COLORS, v)
/** The yellow of the highlighter. */
export const BROADCAST_HIGHLIGHT = '#fef08a'

/** Where a paragraph or a picture stands. '' is on the left, as everything is unless staff say otherwise. */
export type BroadcastAlign = '' | 'center' | 'right'

/** How wide the text of the email is, in pixels: the 600 of the email less the white on both sides. */
export const BROADCAST_TEXT_WIDTH = BROADCAST_COVER_WIDTH - 64
/** A picture in the text is shown this wide at least, and as wide as the text at most. */
export const BROADCAST_PICTURE_MIN = 16
/** How wide the email's own copy of a picture in the text is at most: twice the text, so it is sharp on a phone. */
export const BROADCAST_PICTURE_COPY_WIDTH = BROADCAST_TEXT_WIDTH * 2
const pictureWidth = (width: number) => Math.min(BROADCAST_TEXT_WIDTH, Math.max(BROADCAST_PICTURE_MIN, Math.round(width)))

export type BroadcastNode =
  | { type: 'text'; text: string }
  | { type: 'break' }
  | { type: 'bold'; nodes: BroadcastNode[] }
  | { type: 'italic'; nodes: BroadcastNode[] }
  | { type: 'underline'; nodes: BroadcastNode[] }
  | { type: 'strike'; nodes: BroadcastNode[] }
  | { type: 'mark'; nodes: BroadcastNode[] }
  | { type: 'size'; size: BroadcastSize; nodes: BroadcastNode[] }
  | { type: 'color'; color: BroadcastColor; nodes: BroadcastNode[] }
  | { type: 'link'; href: string; nodes: BroadcastNode[] }

/** A picture in the text: where it is kept, what it shows, how wide it is shown, and where a click on it leads ('' nowhere). */
export interface BroadcastPicture { src: string; alt: string; width: number; href: string; align: BroadcastAlign }

/** One piece of the text, from top to bottom. */
export type BroadcastBlock =
  | { type: 'paragraph'; align: BroadcastAlign; nodes: BroadcastNode[] }
  | { type: 'list'; ordered: boolean; items: BroadcastNode[][] }
  | { type: 'line' }
  | ({ type: 'picture' } & BroadcastPicture)

// The signs that are a name in braces around the words, and the look each one gives.
const PLAIN_SIGNS = { u: 'underline', s: 'strike', mark: 'mark' } as const
type PlainSign = keyof typeof PLAIN_SIGNS
const SIGN_NAMES: readonly string[] = [...Object.keys(BROADCAST_SIZES), ...Object.keys(BROADCAST_COLORS), ...Object.keys(PLAIN_SIGNS)]

// Each pattern is tried at one place in the text (the `y` at the end), so a sign is only read where it starts.
// Bold and italic need a letter (not a space) right inside the signs, so "5 ** 2" and "a _ b" stay as typed.
const BOLD_AT = /\*\*([^*\s](?:[^\n]*?[^*\s])?)\*\*/y
const ITALIC_AT = /_([^_\s](?:[^\n]*?[^_\s])?)_(?![A-Za-z0-9_])/y
const LINK_AT = /\[([^\]\n]+)\]\(([^)\s]*)\)/y
const SIGN_AT = new RegExp(`\\{(${SIGN_NAMES.join('|')})\\}([^\\n]+?)\\{\\/\\1\\}`, 'y')
const BREAK_SIGN = '{br}'
const ALIGN_SIGNS: readonly (readonly [string, Exclude<BroadcastAlign, ''>])[] = [['{center}', 'center'], ['{right}', 'right']]
const alignSign = (align: unknown) => ALIGN_SIGNS.find(([, value]) => value === align)?.[0] ?? ''
const LINE_SIGN = '---'
const BULLET = /^- (\S.*)$/
const NUMBER = /^\d{1,3}\. (\S.*)$/
const PICTURE = /^!\[([^\]\n]*)\]\(([^)\s]+)\)\{w(\d{2,3})\}$/
const LINKED_PICTURE = /^\[(!\[[^\]\n]*\]\([^)\s]+\)\{w\d{2,3}\})\]\(([^)\s]+)\)$/
/** Signs inside signs, this deep at most: a link that is bigger, coloured, bold, italic and underlined, and some to spare. */
const SIGN_DEPTH = 8
const at = (pattern: RegExp, text: string, index: number) => {
  pattern.lastIndex = index
  return pattern.exec(text)
}

/**
 * Where a picture in an email may be kept: a JPG, PNG or GIF on a secure address, nothing after the file name.
 * (Which pictures a broadcast may really show, only its own copies, is checked when it is saved: see
 * server/services/admin/broadcasts.ts.)
 */
export const isBroadcastPictureAddress = (src: string) => /^https:\/\/[^\s/?#]+\/[^\s?#]+\.(?:jpe?g|png|gif)$/i.test(src) && isSafeLink(src)

const signNode = (name: string, nodes: BroadcastNode[]): BroadcastNode =>
  isBroadcastSize(name) ? { type: 'size', size: name, nodes } : isBroadcastColor(name) ? { type: 'color', color: name, nodes } : { type: PLAIN_SIGNS[name as PlainSign], nodes }

/** One paragraph's words, split into plain words, line breaks and the words each sign is around. */
function parseBroadcastWords(text: string, depth = 0): BroadcastNode[] {
  const nodes: BroadcastNode[] = []
  let from = 0
  const plain = (to: number) => {
    if (to > from) nodes.push({ type: 'text', text: text.slice(from, to) })
  }
  for (let i = 0; i < text.length;) {
    const sign = text[i]!
    let node: BroadcastNode | null = null
    let found: RegExpExecArray | null = null
    const lineBreak = sign === '\n' ? 1 : text.startsWith(BREAK_SIGN, i) ? BREAK_SIGN.length : 0
    if (lineBreak) {
      plain(i)
      nodes.push({ type: 'break' })
      from = i += lineBreak
      continue
    }
    if (depth < SIGN_DEPTH) {
      const inside = (words: string) => parseBroadcastWords(words, depth + 1)
      if (sign === '*' && (found = at(BOLD_AT, text, i))) node = { type: 'bold', nodes: inside(found[1]!) }
      // An underscore inside a word or a name (first_name, my_file.pdf) is not a sign.
      else if (sign === '_' && !/[A-Za-z0-9_]/.test(text[i - 1] ?? '') && (found = at(ITALIC_AT, text, i))) node = { type: 'italic', nodes: inside(found[1]!) }
      else if (sign === '[' && (found = at(LINK_AT, text, i)) && isBroadcastLink(found[2]!)) node = { type: 'link', href: found[2]!, nodes: inside(found[1]!) }
      else if (sign === '{' && (found = at(SIGN_AT, text, i))) node = signNode(found[1]!, inside(found[2]!))
    }
    if (!node || !found) {
      // Not a sign after all (a link with an address that is not allowed, for one): it stays as it was typed.
      i++
      continue
    }
    plain(i)
    nodes.push(node)
    from = i += found[0].length
  }
  plain(text.length)
  return nodes
}

/** A paragraph that is a picture, or null when it is words. */
function pictureBlock(words: string, align: BroadcastAlign): BroadcastBlock | null {
  const linked = LINKED_PICTURE.exec(words)
  if (linked && !isBroadcastLink(linked[2]!)) return null
  const found = PICTURE.exec(linked ? linked[1]! : words)
  if (!found || !isBroadcastPictureAddress(found[2]!)) return null
  return { type: 'picture', src: found[2]!, alt: found[1]!.trim(), width: pictureWidth(Number(found[3])), href: linked?.[2] ?? '', align }
}

/** The text as its pieces from top to bottom: paragraphs, lists, dividing lines and pictures. A blank line starts a new one. */
export function broadcastBlocks(text: string): BroadcastBlock[] {
  const blocks: BroadcastBlock[] = []
  for (const piece of text.replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    let words = piece.trim()
    let align: BroadcastAlign = ''
    const sign = ALIGN_SIGNS.find(([s]) => words.startsWith(s))
    if (sign) {
      align = sign[1]
      words = words.slice(sign[0].length).trim()
    }
    if (!words) continue
    if (words === LINE_SIGN) {
      blocks.push({ type: 'line' })
      continue
    }
    const picture = pictureBlock(words, align)
    if (picture) {
      blocks.push(picture)
      continue
    }
    const lines = words.split('\n')
    const ordered = lines.every(l => NUMBER.test(l))
    if (ordered || lines.every(l => BULLET.test(l))) {
      blocks.push({ type: 'list', ordered, items: lines.map(l => parseBroadcastWords(l.replace(ordered ? /^\d{1,3}\. / : /^- /, ''))) })
      continue
    }
    const nodes = parseBroadcastWords(words)
    if (nodes.length) blocks.push({ type: 'paragraph', align, nodes })
  }
  return blocks
}

/** Every picture in a text, from top to bottom. */
export const broadcastPictures = (text: string): BroadcastPicture[] =>
  broadcastBlocks(text).flatMap(b => (b.type === 'picture' ? [{ src: b.src, alt: b.alt, width: b.width, href: b.href, align: b.align }] : []))

/** Whether a text has a link to the reader's own unsubscribe or email preferences page in it. */
export function broadcastHasPersonalLink(text: string): boolean {
  const among = (nodes: BroadcastNode[]): boolean => nodes.some(n => n.type !== 'text' && n.type !== 'break' && ((n.type === 'link' && isPersonalPage(n.href)) || among(n.nodes)))
  return broadcastBlocks(text).some(b => (b.type === 'paragraph' ? among(b.nodes) : b.type === 'list' ? b.items.some(among) : b.type === 'picture' && isPersonalPage(b.href)))
}

/** How the words of an email are written out as HTML. */
interface HtmlLook { site: string; paragraphStyle: string; linkStyle: string; base: number; personal?: BroadcastPersonalLinks }

function nodesHtml(nodes: BroadcastNode[], look: HtmlLook): string {
  return nodes.map((n) => {
    if (n.type === 'text') return escapeHtml(n.text)
    if (n.type === 'break') return '<br>'
    const inside = nodesHtml(n.nodes, look)
    if (n.type === 'bold') return `<strong>${inside}</strong>`
    if (n.type === 'italic') return `<em>${inside}</em>`
    if (n.type === 'underline') return `<span style="text-decoration:underline">${inside}</span>`
    if (n.type === 'strike') return `<span style="text-decoration:line-through">${inside}</span>`
    if (n.type === 'mark') return `<span style="background-color:${BROADCAST_HIGHLIGHT}">${inside}</span>`
    if (n.type === 'color') return `<span style="color:${BROADCAST_COLORS[n.color]}">${inside}</span>`
    // Big letters get lines that are closer together, as a heading has.
    if (n.type === 'size') return `<span style="font-size:${broadcastSizePx(n.size, look.base)}px;line-height:1.35">${inside}</span>`
    const href = broadcastHref(n.href, look.site, look.personal)
    return href ? `<a href="${escapeHtml(href)}" style="${look.linkStyle}">${inside}</a>` : inside
  }).join('')
}

const styles = (...parts: string[]) => parts.filter(Boolean).join(';')
/** A paragraph's opening. Both ways of saying where it stands: Outlook on Windows reads the first, every other mail app the second. */
const paragraphOpen = (align: BroadcastAlign, style: string) =>
  (align ? `<p align="${align}" style="${styles(style, `text-align:${align}`)}">` : `<p style="${style}">`)

function blockHtml(block: BroadcastBlock, look: HtmlLook): string {
  if (block.type === 'paragraph') return `${paragraphOpen(block.align, look.paragraphStyle)}${nodesHtml(block.nodes, look)}</p>`
  if (block.type === 'line') return `<p style="${styles(look.paragraphStyle, 'border-top:1px solid #e5e7eb;font-size:0;line-height:0')}">&nbsp;</p>`
  if (block.type === 'list') {
    const tag = block.ordered ? 'ol' : 'ul'
    const items = block.items.map(nodes => `<li style="margin:0 0 4px;padding:0">${nodesHtml(nodes, look)}</li>`).join('')
    return `<${tag} style="${styles(look.paragraphStyle, 'padding:0 0 0 24px')}">${items}</${tag}>`
  }
  // The width is said twice: Outlook on Windows reads the attribute, and on a narrow phone the style lets the picture shrink.
  const img = `<img src="${escapeHtml(block.src)}" width="${block.width}" alt="${escapeHtml(block.alt)}" style="display:inline-block;width:${block.width}px;max-width:100%;height:auto;border:0;vertical-align:middle">`
  const href = block.href ? broadcastHref(block.href, look.site, look.personal) : null
  return `${paragraphOpen(block.align, look.paragraphStyle)}${href ? `<a href="${escapeHtml(href)}" style="text-decoration:none">${img}</a>` : img}</p>`
}

function nodesPlain(nodes: BroadcastNode[], site: string, personal?: BroadcastPersonalLinks): string {
  return nodes.map((n) => {
    if (n.type === 'text') return n.text
    if (n.type === 'break') return '\n'
    const inside = nodesPlain(n.nodes, site, personal)
    if (n.type !== 'link') return inside
    const href = broadcastHref(n.href, site, personal)
    // A link whose words are its own address is written once.
    return !href || inside === href || inside === n.href ? href ?? inside : `${inside} (${href})`
  }).join('')
}

/**
 * The text staff wrote as the paragraphs of an email. Nothing in it is ever treated as HTML. `base` is the size of
 * the normal letters around it, in pixels. With `personal`, links to the unsubscribe and the email preferences
 * page are the reader's own.
 */
export const broadcastBodyHtml = (text: string, site: string, paragraphStyle: string, linkStyle: string, base: number = BROADCAST_TEXT_SIZE, personal?: BroadcastPersonalLinks): string =>
  broadcastBlocks(text).map(b => blockHtml(b, { site, paragraphStyle, linkStyle, base, personal })).join('\n')

/** The same text for mail apps that show no formatting: the words, with each link's address after it. */
export const broadcastBodyPlain = (text: string, site: string, personal?: BroadcastPersonalLinks): string =>
  broadcastBlocks(text).map((b) => {
    if (b.type === 'paragraph') return nodesPlain(b.nodes, site, personal)
    if (b.type === 'line') return LINE_SIGN
    if (b.type === 'list') return b.items.map((nodes, i) => `${b.ordered ? `${i + 1}.` : '-'} ${nodesPlain(nodes, site, personal).replace(/\n/g, ' ')}`).join('\n')
    // A picture cannot be shown: what it shows is said instead, with where it leads.
    const href = b.href ? broadcastHref(b.href, site, personal) : null
    return [b.alt ? `[${b.alt}]` : '', href ?? ''].filter(Boolean).join(' ')
  }).filter(Boolean).join('\n\n')

// ---------- Pictures from the library ----------

/**
 * The kinds of library picture that can stand in the text or the footer: every picture, a drawing (SVG) too. As
 * with the cover, the email never shows the library file itself: the broadcast gets a copy every mail app can
 * show (server/services/admin/broadcastCover.ts): a JPG, or a PNG when the picture is see-through (a logo).
 */
export const BROADCAST_PICTURE_TYPES: readonly string[] = [...BROADCAST_COVER_TYPES, 'image/svg+xml']
export const BROADCAST_PICTURE_TYPE_WORDS = 'JPG, PNG, WebP, AVIF, GIF or SVG'

const LIBRARY_PICTURE = new RegExp(`^https://[^\\s/?#]+/storage/v1/object/public/${SITE_MEDIA_BUCKET}/(?:w\\d{2,4}/)?([a-z0-9]+(?:-[a-z0-9]+)*\\.(?:jpg|png|webp|avif|gif|svg))(?:\\?v=\\d{1,6})?$`)

/**
 * Words that are nothing but the address of a picture in the website's library (Website → Files → "Copy
 * address"), or the picture code that page copies for an article. Such words never go out as words: the text box
 * puts the picture in their place the moment they are pasted, and the server does the same when a draft is saved.
 * Gives the file's name in the library, and the description when the code had one. Null for anything else.
 */
export function broadcastLibraryPicture(words: string): { fileName: string; url: string; alt: string } | null {
  const w = words.trim()
  // ![what it shows](address), or a link whose words are its own address.
  const code = /^(!?)\[([^\]\n]*)\]\((\S+)\)$/.exec(w)
  if (code && !code[1] && code[2] !== code[3]) return null
  const url = code ? code[3]! : w
  const found = LIBRARY_PICTURE.exec(url)
  return found ? { fileName: found[1]!, url, alt: code?.[1] ? code[2]!.trim() : '' } : null
}

/** A picture as it is written into the text. '' when it cannot be (an address no email may show). */
export function broadcastPictureText(picture: { src?: unknown; alt?: unknown; width?: unknown; href?: unknown; align?: unknown }): string {
  const src = typeof picture.src === 'string' ? picture.src : ''
  if (!isBroadcastPictureAddress(src) || /[()]/.test(src)) return ''
  const alt = typeof picture.alt === 'string' ? picture.alt.replace(/[[\]\n]+/g, ' ').replace(/\s+/g, ' ').trim() : ''
  const width = pictureWidth(Number(picture.width) || BROADCAST_TEXT_WIDTH)
  const href = typeof picture.href === 'string' && isBroadcastLink(picture.href) && !/[()]/.test(picture.href) ? picture.href : ''
  const code = `![${alt}](${src}){w${width}}`
  return alignSign(picture.align) + (href ? `[${code}](${href})` : code)
}

/**
 * The text with every paragraph that is only a library picture's address replaced. `swap` gives the picture for
 * one such paragraph (see broadcastLibraryPicture), or null to leave it as words.
 */
export async function swapBroadcastLibraryPictures(text: string, swap: (found: { fileName: string; url: string; alt: string }) => Promise<{ src: string; alt: string; width: number } | null>): Promise<string> {
  const pieces = text.replace(/\r\n?/g, '\n').split(/\n{2,}/)
  for (let i = 0; i < pieces.length; i++) {
    let words = pieces[i]!.trim()
    const sign = ALIGN_SIGNS.find(([s]) => words.startsWith(s))
    if (sign) words = words.slice(sign[0].length).trim()
    const found = broadcastLibraryPicture(words)
    const picture = found && await swap(found)
    const written = picture ? broadcastPictureText({ ...picture, align: sign?.[1] }) : ''
    if (written) pieces[i] = written
  }
  return pieces.join('\n\n')
}

// ---------- The usual footer ----------

/**
 * Staff can keep the footer of a broadcast as "the usual footer": every new broadcast then starts with it, and it
 * can still be changed in each one. What is kept is the English footer and the footer of every other language
 * that was made from the English as it is now (a language whose English changed since is left out).
 */
export type BroadcastFooters = Record<string, string>
export function broadcastFootersToKeep(texts: BroadcastTexts): BroadcastFooters {
  const out: BroadcastFooters = {}
  const english = broadcastEnglish(texts).footer
  if (!english) return out
  out[UI_LANGUAGE_DEFAULT] = english
  for (const { code } of broadcastLanguages()) {
    if (code === UI_LANGUAGE_DEFAULT) continue
    const state = broadcastVersionState(texts, code)
    const footer = texts[code]?.footer
    if (footer && (state === 'auto' || state === 'manual')) out[code] = footer
  }
  return out
}

/** The usual footer as it was saved, read with care: only languages we have, only text that fits. */
export function readBroadcastFooters(saved: unknown): BroadcastFooters {
  const raw = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved as Record<string, unknown> : {}
  const out: BroadcastFooters = {}
  for (const { code } of broadcastLanguages()) {
    const footer = tidyPageText(raw[code], 'text') ?? ''
    if (footer && footer.length <= BROADCAST_LIMITS.footer) out[code] = footer
  }
  return out[UI_LANGUAGE_DEFAULT] ? out : {}
}

// ---------- The text box staff write in ----------

/**
 * The text as the text box on the broadcast page holds it: paragraphs of words, each word with the looks it has,
 * lists, dividing lines and pictures (the document format of the Tiptap editor). `broadcastTextToDoc` opens a
 * saved text in the box, `broadcastDocToText` writes what is in the box back as text. No browser is needed for
 * either.
 */
export interface BroadcastDocMark { type: string; attrs?: Record<string, unknown> }
export interface BroadcastDocNode {
  type?: string
  attrs?: Record<string, unknown>
  content?: BroadcastDocNode[]
  marks?: BroadcastDocMark[]
  text?: string
}

/** A look in the text, as the box names it. */
const docMark = (n: Exclude<BroadcastNode, { type: 'text' | 'break' }>): BroadcastDocMark =>
  n.type === 'link' ? { type: 'link', attrs: { href: n.href } }
    : n.type === 'size' ? { type: 'size', attrs: { size: n.size } }
      : n.type === 'color' ? { type: 'color', attrs: { color: n.color } }
        : { type: n.type === 'mark' ? 'highlight' : n.type }

function docWords(nodes: BroadcastNode[], marks: BroadcastDocMark[]): BroadcastDocNode[] {
  return nodes.flatMap((n): BroadcastDocNode[] => {
    if (n.type === 'text') return [{ type: 'text', text: n.text, ...(marks.length ? { marks } : {}) }]
    if (n.type === 'break') return [{ type: 'hardBreak' }]
    const mark = docMark(n)
    // The same look twice around the same words says nothing new.
    if (marks.some(m => m.type === mark.type)) return docWords(n.nodes, marks)
    return docWords(n.nodes, [...marks, mark])
  })
}

export function broadcastTextToDoc(text: string): BroadcastDocNode {
  const paragraph = (nodes: BroadcastNode[], align: BroadcastAlign = ''): BroadcastDocNode => ({ type: 'paragraph', attrs: { align: align || null }, content: docWords(nodes, []) })
  const content = broadcastBlocks(text).map((b): BroadcastDocNode => {
    if (b.type === 'line') return { type: 'horizontalRule' }
    if (b.type === 'picture') return { type: 'picture', attrs: { src: b.src, alt: b.alt, width: b.width, href: b.href || null, align: b.align || null } }
    if (b.type === 'list') return { type: b.ordered ? 'orderedList' : 'bulletList', content: b.items.map(nodes => ({ type: 'listItem', content: [paragraph(nodes)] })) }
    return paragraph(b.nodes, b.align)
  })
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph', attrs: { align: null } }] }
}

/** A run of letters that all look the same. Each look holds what is written into its sign, or '' without it. */
interface Run { text: string; size: string; color: string; href: string; mark: string; bold: string; italic: string; underline: string; strike: string }
type Look = Exclude<keyof Run, 'text'>
const LOOKS: readonly Look[] = ['size', 'color', 'href', 'mark', 'bold', 'italic', 'underline', 'strike']

function runOf(node: BroadcastDocNode): Run {
  const mark = (type: string) => node.marks?.find(m => m.type === type)
  const size = mark('size')?.attrs?.size
  const color = mark('color')?.attrs?.color
  const href = mark('link')?.attrs?.href
  return {
    text: node.text ?? '',
    size: isBroadcastSize(size) ? size : '',
    color: isBroadcastColor(color) ? color : '',
    href: typeof href === 'string' && isBroadcastLink(href) ? href : '',
    mark: mark('highlight') ? 'mark' : '',
    bold: mark('bold') ? 'y' : '',
    italic: mark('italic') ? 'y' : '',
    underline: mark('underline') ? 'u' : '',
    strike: mark('strike') ? 's' : ''
  }
}

/** The signs go right around the words, never around the spaces beside them: "**bold** next", not "**bold **next". */
function withSign(look: Look, value: string, words: string): string {
  const [, before, core, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(words)!
  if (!value || !core) return words
  // Words with a square bracket in them cannot be told apart from the link's own brackets: they stay plain words.
  if (look === 'href' && /[[\]]/.test(core)) return words
  const signed = look === 'bold' ? `**${core}**` : look === 'italic' ? `_${core}_` : look === 'href' ? `[${core}](${value})` : `{${value}}${core}{/${value}}`
  return before + signed + after
}

/** One line of the box as text. Letters next to each other that share a look get one pair of signs around them all. */
function runsText(runs: Run[], looks: readonly Look[]): string {
  if (!looks.length) return runs.map(r => r.text).join('')
  // The look most letters have goes on the outside, so a bold sentence with a link in it is one bold, not three.
  const letters = (look: Look) => runs.reduce((n, r) => n + (r[look] ? r.text.length : 0), 0)
  const look = looks.reduce((best, l) => (letters(l) > letters(best) ? l : best))
  const rest = looks.filter(l => l !== look)
  let out = ''
  for (let i = 0; i < runs.length;) {
    let j = i + 1
    while (j < runs.length && runs[j]![look] === runs[i]![look]) j++
    out += withSign(look, runs[i]![look], runsText(runs.slice(i, j), rest))
    i = j
  }
  return out
}

/** The lines of one paragraph of the box, as text. */
function docLines(block: BroadcastDocNode): string[] {
  const lines: Run[][] = [[]]
  for (const node of block.content ?? []) {
    if (node.type === 'hardBreak') lines.push([])
    else if (node.type === 'text' && node.text) lines[lines.length - 1]!.push(runOf(node))
  }
  return lines.map(line => runsText(line, LOOKS).trim())
}

export function broadcastDocToText(doc: BroadcastDocNode): string {
  const pieces: string[] = []
  for (const block of doc.content ?? []) {
    if (block.type === 'horizontalRule') {
      pieces.push(LINE_SIGN)
    } else if (block.type === 'picture') {
      const picture = broadcastPictureText(block.attrs ?? {})
      if (picture) pieces.push(picture)
    } else if (block.type === 'bulletList' || block.type === 'orderedList') {
      // One line per item: a line break inside an item is written as a sign, so the item stays one line.
      const items = (block.content ?? [])
        .map(item => (item.content ?? []).filter(p => p.type === 'paragraph').flatMap(docLines).filter(Boolean).join(BREAK_SIGN))
        .filter(Boolean)
      if (items.length) pieces.push(items.map((words, i) => `${block.type === 'orderedList' ? `${i + 1}.` : '-'} ${words}`).join('\n'))
    } else {
      // Two line breaks in a row are a new paragraph, as a blank line is everywhere else.
      const align = alignSign(block.attrs?.align)
      for (const part of docLines(block).join('\n').split(/\n{2,}/).map(p => p.trim()).filter(Boolean)) pieces.push(align + part)
    }
  }
  return pieces.join('\n\n')
}

// ---------- The signs, and the AI ----------

/** What the AI is told about the signs, on top of the rules for every text of the website (uiTranslate.ts). */
export const BROADCAST_TRANSLATE_RULES = [
  'These items are the parts of an email. Besides the signs named above, the text may have the ones below. They say how the email looks. Copy every sign exactly, letter for letter, and keep each pair around the words that mean the same as the words it is around in the English:',
  '- _underscores_ make words italic.',
  '- A name in braces with the same name after a slash, such as {large}words{/large}, {red}words{/red}, {u}words{/u}, {s}words{/s} or {mark}words{/mark}, sets the size, the colour or the look of the words between the pair. Translate the words between them; never translate, add or drop the signs.',
  '- {center} or {right} at the very start of a paragraph says where that paragraph stands. Keep it at the very start of the same paragraph, with nothing in front of it.',
  '- A paragraph whose lines each start with "- ", or with a number and a full stop ("1. "), is a list. Keep one line for each item, each with the same start. {br} inside an item is a line break: keep it.',
  '- A paragraph that is only --- is a dividing line. Copy it as it is.',
  '- {name} is where the first name of the reader is put in when the email is sent. Copy it exactly, once for each time it is in the English, and put it where a name stands in a greeting in this language. A title right after it (様, さん, 님) is fine. Some readers have no name saved: {name}, the space before it and such a title are then taken out, so add no other word that only makes sense next to a name.',
  '- ![description](address){w300} is a picture. Translate only the description between the square brackets. Copy the address, the {w…} sign and everything around them exactly, also when the picture stands inside a link: [![description](address){w300}](address).'
].join('\n')

/**
 * Why a translation cannot be used because of its signs, in a few words, or null when they match the English:
 * the same lists, dividing lines and pictures in the same places, the same paragraphs in the middle or on the
 * right, and the same number of words with each look.
 */
export function broadcastFormatProblem(english: string, translated: string): string | null {
  const read = (text: string) => {
    const blocks = broadcastBlocks(text)
    const count: Record<string, number> = {}
    const walk = (nodes: BroadcastNode[]) => nodes.forEach((n) => {
      if (n.type === 'text' || n.type === 'break') return
      const name = n.type === 'size' ? n.size : n.type === 'color' ? n.color : n.type
      count[name] = (count[name] ?? 0) + 1
      walk(n.nodes)
    })
    blocks.forEach(b => (b.type === 'paragraph' ? walk(b.nodes) : b.type === 'list' ? b.items.forEach(walk) : undefined))
    return {
      count,
      shape: blocks.map(b => (b.type === 'list' ? `${b.ordered ? 'numbers' : 'dots'}:${b.items.length}` : b.type)).join(' '),
      align: blocks.map(b => (b.type === 'paragraph' || b.type === 'picture' ? b.align || 'left' : '-')).join(' '),
      pictures: blocks.flatMap(b => (b.type === 'picture' ? [`${b.src} ${b.width} ${b.href}`] : [])).join('\n')
    }
  }
  const a = read(english)
  const b = read(translated)
  if (a.shape !== b.shape) return 'the lists, dividing lines (---) and pictures are not the same, in the same places, as in the English'
  if (a.pictures !== b.pictures) return 'the address of a picture, its {w…} sign or the link around it was changed'
  if (a.align !== b.align) return 'the {center} and {right} signs are not at the start of the same paragraphs as in the English'
  if ((a.count.italic ?? 0) !== (b.count.italic ?? 0)) return 'the _italic_ underscores do not match the English'
  for (const sign of SIGN_NAMES) {
    const name = PLAIN_SIGNS[sign as PlainSign] ?? sign
    if ((a.count[name] ?? 0) !== (b.count[name] ?? 0)) return `the {${sign}}…{/${sign}} signs do not match the English`
  }
  return null
}

// ---------- The reader's name ----------

/** What staff type (or put in with "Put in…") where the reader's first name goes: "Hi {name}," */
export const BROADCAST_NAME_SIGN = '{name}'
/**
 * What stands in a rendered email where the name goes, until it is filled in for each reader (fillBroadcastName).
 * One character that nobody types and that no sign is made of, so it passes through the layout untouched and can
 * never be cut in two.
 */
export const BROADCAST_NAME_MARK = '\uE000'
/** The name a preview and a test email show. */
export const BROADCAST_SAMPLE_NAME = 'Alex'

const usesName = (text: string) => text.includes(BROADCAST_NAME_SIGN)
/** Whether any language of a broadcast greets its readers by name, in the subject, the text or the footer. */
export const broadcastUsesName = (texts: BroadcastTexts): boolean =>
  Object.values(texts).some(t => usesName(t.subject) || usesName(t.body) || usesName(t.footer))

/**
 * What a reader is called in a greeting, from the name saved on their account, or '' when there is none that can
 * be used. "Joseph Chan" is Joseph. A name in Chinese, Japanese or Korean letters is kept whole: those are written
 * family name first, and half of one is not what anyone is called. A Vietnamese name ends with the given name.
 * Something that is no name (an email address, a web address) is nobody's name.
 */
export function broadcastFirstName(saved: unknown): string {
  if (typeof saved !== 'string') return ''
  const name = saved.normalize('NFC').replace(/[\u0000-\u001f\u007f\uE000]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!name || name.length > 60 || /@|https?:|www\.|\d{3}/i.test(name)) return ''
  if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(name)) return name.length <= 20 ? name : ''
  const words = name.split(' ')
  const first = /[ăâđêôơưĂÂĐÊÔƠƯ\u1ea0-\u1ef9]/.test(name) ? words[words.length - 1]! : words[0]!
  // "J. Smith", "Mr Tan": the first word is not what a friend would say, so the whole name it is.
  if (first.length < 2 || first.endsWith('.') || /^(mr|mrs|ms|miss|dr|prof|sir|madam|mdm)$/i.test(first)) return name.length <= 40 ? name : ''
  return first.slice(0, 40)
}

// What is only there to carry the name goes with it: **{name}**, _{name}_, {red}{name}{/red}, [{name}](/page).
const NAME_WRAPS: readonly RegExp[] = [
  /\*\*\{name\}\*\*/g,
  /(?<![A-Za-z0-9_])_\{name\}_(?![A-Za-z0-9_])/g,
  new RegExp(`\\{(${SIGN_NAMES.join('|')})\\}\\{name\\}\\{\\/\\1\\}`, 'g'),
  /\[\{name\}\]\([^)\s]*\)/g
]

/**
 * The words for a reader with no name saved: the name sign is taken out, with what only stood there for the name.
 *   "Hi {name},"                 → "Hi,"
 *   "Merry Christmas, {name}!"   → "Merry Christmas!"
 *   "{name}, thank you"          → "Thank you"
 *   "{name}様、こんにちは"         → "こんにちは"      (a title after the name, Japanese and Korean; "คุณ" before it, Thai)
 */
export function broadcastWithoutName(text: string): string {
  if (!usesName(text)) return text
  let out = text.replaceAll(BROADCAST_NAME_MARK, '')
  for (let i = 0; i < SIGN_DEPTH; i++) {
    const before = out
    for (const wrap of NAME_WRAPS) out = out.replace(wrap, BROADCAST_NAME_SIGN)
    if (out === before) break
  }
  const gone = BROADCAST_NAME_MARK
  return out.split('\n').map((line) => {
    if (!usesName(line)) return line
    // Where the line stands and the start of a list item stay as they are.
    const start = /^(?:\{(?:center|right)\})?(?:- |\d{1,3}\. )?/.exec(line)![0]
    return start + line.slice(start.length)
      // The name, the space before it, and a title that belongs to it.
      .replace(/[ \t\u00a0\u3000]*(?:คุณ)?\{name\}(?:様|さま|さん|님|씨)?/g, gone)
      // The comma that led up to the name, when the sentence ends right after it.
      .replace(new RegExp(`[,，、]${gone}(?=[ \\t]*(?:[!！?？.。…]|$))`, 'g'), '')
      // The name opened the line: what stood between it and the rest goes too, and the rest starts with a capital.
      .replace(new RegExp(`^((?:\\*\\*|_|\\{[a-z]+\\})*)${gone}[,，、:：;；!！ \\t\\u3000]*(.?)`), (_all, looks: string, next: string) => looks + next.toUpperCase())
      .replaceAll(gone, '')
  }).join('\n')
}

/** The words with a mark where each reader's name goes: put together once, filled in for everyone who has a name. */
export const broadcastWithNameMark = (text: string): string =>
  (usesName(text) ? text.replaceAll(BROADCAST_NAME_MARK, '').replaceAll(BROADCAST_NAME_SIGN, BROADCAST_NAME_MARK) : text)

/** Puts one reader's name into an email that was made with broadcastWithNameMark. In the HTML it can never be HTML. */
export const fillBroadcastName = <T extends { subject: string; html: string; text: string }>(mail: T, name: string): T => ({
  ...mail,
  subject: mail.subject.replaceAll(BROADCAST_NAME_MARK, name),
  html: mail.html.replaceAll(BROADCAST_NAME_MARK, escapeHtml(name)),
  text: mail.text.replaceAll(BROADCAST_NAME_MARK, name)
})

/**
 * The two fixed sentences under the footer staff wrote, in the reader's language (see i18n/phrases). They are
 * left out when the footer of that language has its own link to the unsubscribe or the email preferences page:
 * staff have then said it their own way.
 */
export const BROADCAST_WHY = phrase('You are getting this email because you have a PostingExpress.ai account.')
export const BROADCAST_UNSUBSCRIBE = phrase('Unsubscribe from these emails')

export interface BroadcastEmail {
  /** The language the words are in, as in the page address. */
  lang: string
  subject: string
  body: string
  footer: string
  cover: { url: string; alt: string } | null
  /** The public address of the website, for links to our own pages: https://www.postingexpress.ai */
  site: string
  /** Where this reader's unsubscribe link leads. */
  unsubscribeUrl: string
  /** Where this reader chooses which of our emails they get. */
  preferencesUrl: string
  /** Puts the fixed sentences in the reader's language. Left out, they are English. */
  say?: Say
}

const FONT = 'font-family:Arial,Helvetica,sans-serif'
const LINK_STYLE = 'color:#6c47ff;text-decoration:underline'
const SMALL_LINK_STYLE = 'color:#6b7280;text-decoration:underline'

/**
 * The whole email, as HTML and as plain text. It is laid out with tables, 600 pixels wide, because that is the one
 * layout every mail app shows the same way (Outlook on Windows ignores most modern styling).
 */
export function renderBroadcastEmail(mail: BroadcastEmail): { html: string; text: string } {
  const say = mail.say ?? fillPhrase
  const site = mail.site.replace(/\/+$/, '')
  const why = say(BROADCAST_WHY)
  const unsubscribe = say(BROADCAST_UNSUBSCRIBE)
  const personal: BroadcastPersonalLinks = { unsubscribe: mail.unsubscribeUrl, preferences: mail.preferencesUrl }
  const plainBody = broadcastBodyPlain(mail.body, site, personal)
  // Staff wrote their own unsubscribe line: ours is not put under it a second time.
  const ownLines = broadcastHasPersonalLink(mail.footer)
  const fixedLines = ownLines ? '' : `<p style="margin:0 0 4px">${escapeHtml(why)}</p>
<p style="margin:0"><a href="${escapeHtml(mail.unsubscribeUrl)}" style="${SMALL_LINK_STYLE}">${escapeHtml(unsubscribe)}</a> · <a href="${escapeHtml(site)}" style="${SMALL_LINK_STYLE}">PostingExpress.ai</a></p>
`
  // What a mail app shows next to the subject in its list, before the email is opened.
  const preview = plainBody.replace(/\s+/g, ' ').trim().slice(0, 140)
  const w = BROADCAST_COVER_WIDTH

  const html = `<!doctype html>
<html lang="${escapeHtml(uiLanguageTag(mail.lang))}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(mail.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f2fb">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f2fb">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="${w}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${w}px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td align="left" style="padding:24px 32px ${mail.cover ? 20 : 0}px">${emailLogoHtml(site)}</td></tr>
${mail.cover ? `<tr><td style="padding:0;font-size:0;line-height:0"><img src="${escapeHtml(mail.cover.url)}" width="${w}" alt="${escapeHtml(mail.cover.alt)}" style="display:block;width:100%;max-width:${w}px;height:auto;border:0"></td></tr>\n` : ''}<tr><td style="padding:32px 32px 12px;${FONT};font-size:${BROADCAST_TEXT_SIZE}px;line-height:1.65;color:#1f2430">
${broadcastBodyHtml(mail.body, site, 'margin:0 0 16px', LINK_STYLE, BROADCAST_TEXT_SIZE, personal)}
</td></tr>
<tr><td style="padding:0 32px"><div style="border-top:1px solid #e5e7eb;font-size:0;line-height:0">&nbsp;</div></td></tr>
<tr><td style="padding:20px 32px 28px;${FONT};font-size:${BROADCAST_FOOTER_SIZE}px;line-height:1.6;color:#6b7280">
${mail.footer ? `${broadcastBodyHtml(mail.footer, site, 'margin:0 0 10px', SMALL_LINK_STYLE, BROADCAST_FOOTER_SIZE, personal)}\n` : ''}${fixedLines}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`

  const text = [
    plainBody,
    '--',
    ...(mail.footer ? [broadcastBodyPlain(mail.footer, site, personal)] : []),
    ...(ownLines ? [] : [`${why}\n${unsubscribe}: ${mail.unsubscribeUrl}`])
  ].join('\n\n')

  return { html, text }
}

/** What stands in a rendered email where each reader's own unsubscribe token goes (see server/services/broadcast.service.ts). */
export const BROADCAST_TOKEN_MARK = '__sx_unsubscribe_token__'
/** What a real unsubscribe token looks like: 64 letters and digits, made by the database. */
export const isBroadcastToken = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
