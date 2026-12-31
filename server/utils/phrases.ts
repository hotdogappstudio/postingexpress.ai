import type { H3Event } from 'h3'
import zhTw from '~~/i18n/phrases/zh-tw.json'
import zhCn from '~~/i18n/phrases/zh-cn.json'
import jp from '~~/i18n/phrases/jp.json'
import kr from '~~/i18n/phrases/kr.json'
import th from '~~/i18n/phrases/th.json'
import ms from '~~/i18n/phrases/ms.json'
import vi from '~~/i18n/phrases/vi.json'
import id from '~~/i18n/phrases/id.json'
import tl from '~~/i18n/phrases/tl.json'

/**
 * Text in the customer's language, for the server: the messages it answers with and the emails it sends.
 * How it works is explained in shared/utils/phrases.ts.
 *
 *   throw createError({ statusCode: 404, message: 'Website not found.' })
 *       A message that is always the same needs nothing: it is translated on its way out (see
 *       server/plugins/translate-errors.ts), and the translator finds it by its `message:`.
 *   throw sayError(409, '{domain} is already in your account.', { domain })
 *       A message with something that changes in it.
 *   st(event, 'Saved.')                       any other text for the person who made this request
 *   stIn(language, 'Welcome to PostingExpress.ai')    text for somebody else (an email to a customer, say)
 *   sayFor(event)                             to hand to a shared function that takes `say`
 *
 * The admin area is English: requests to /api/admin are never translated.
 */

// One file per language of shared/utils/uiLanguages.ts (scripts/test-i18n.mjs checks none is missing).
const TABLES: Record<string, PhraseTable> = {
  'zh-tw': zhTw, 'zh-cn': zhCn, jp, kr, th, ms, vi, id, tl
}

const isAdminRequest = (event: H3Event) => /^\/api\/(admin|editor|staff)(\/|\?|$)/.test(event.path)

/**
 * The language the person who made this request reads the website in. The browser keeps it in a cookie, which
 * follows the language saved on a login (see app/composables/useUiLanguage.ts).
 */
export function requestUiLanguage(event: H3Event): UiLanguageCode {
  const known = event.context.uiLanguage as UiLanguageCode | undefined
  if (known) return known
  const cookie = isAdminRequest(event) ? undefined : getCookie(event, UI_LANGUAGE_COOKIE)
  const language = normalizeUiLanguage(cookie) ?? UI_LANGUAGE_DEFAULT
  event.context.uiLanguage = language
  return language
}

/**
 * A sentence in a given language. English when that language does not have it (yet).
 * A form's message that got its number when the server started ("Please keep this under 200 characters.") is
 * translated too, here and in translateError below: see filledPhrase in shared/utils/phrases.ts.
 */
export function stIn(language: string | null | undefined, english: string, values?: PhraseValues): string {
  const code = normalizeUiLanguage(language)
  return translatePhrase(code ? TABLES[code] : undefined, english, values)
}

/** A sentence in the language of the person who made this request. */
export function st(event: H3Event, english: string, values?: PhraseValues): string {
  return stIn(requestUiLanguage(event), english, values)
}

/** `say` for the shared functions that put a sentence together: sayFor(event)('{count} left', { count }). */
export const sayFor = (event: H3Event) => (english: string, values?: PhraseValues) => st(event, english, values)
/** The same for a language that is known already, for example the one saved on a customer's login. */
export const sayIn = (language: string | null | undefined) => (english: string, values?: PhraseValues) => stIn(language, english, values)

/**
 * An error whose message has something that changes in it. Write the sentence with {names} and hand the values over:
 * it is put together in English here and translated on its way out, like every other message.
 * `data` is anything else the page needs with the error (a code, the fields).
 */
export function sayError(statusCode: number, english: string, values?: PhraseValues, data?: Record<string, unknown>) {
  return createError({ statusCode, message: fillPhrase(english, values), data: { ...data, say: { english, values } } })
}

/**
 * Called for every error on its way out (server/plugins/translate-errors.ts): puts its message in the language of
 * the person who made the request. A message that has no translation is left as it is.
 */
export function translateError(event: H3Event, error: { message?: string, data?: unknown }) {
  const data = error.data && typeof error.data === 'object' ? error.data as Record<string, unknown> : undefined
  const say = data?.say as { english?: unknown, values?: PhraseValues } | undefined
  // How the sentence was built is of no use to the page.
  if (data && 'say' in data) delete data.say
  const language = requestUiLanguage(event)
  if (language === UI_LANGUAGE_DEFAULT) return
  if (say && typeof say.english === 'string') error.message = stIn(language, say.english, say.values)
  else if (typeof error.message === 'string' && error.message) error.message = stIn(language, error.message)
  // The message of each box of a form (see validateBody).
  const fields = data?.fields
  if (fields && typeof fields === 'object') {
    for (const [name, messages] of Object.entries(fields as Record<string, unknown>)) {
      if (Array.isArray(messages)) (fields as Record<string, unknown>)[name] = messages.map(m => (typeof m === 'string' ? stIn(language, m) : m))
    }
  }
}
