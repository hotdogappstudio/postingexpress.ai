/**
 * The words of the website in other languages.
 *
 * The English text stays where it is, in the pages and lists, so the code reads as the website does. Each other
 * language has one file, i18n/phrases/<language>.json, that says for every English sentence what it is in that
 * language:
 *
 *   { "Add a website": "新增網站", "{count} websites": "{count} 個網站" }
 *
 * A sentence that is not in the file (yet) is shown in English, so nothing is ever blank or broken.
 *
 *   In a page or component:     tx('Add a website')                      see app/utils/phrases.ts
 *   On the server:              st(event, 'Website not found.')          see server/utils/phrases.ts
 *   In a list outside a page:   { label: phrase('Monthly') }  and where it is shown:  tx(item.label)
 *   A form's message with a fixed number in it:   filledPhrase('Use at most {max} letters.', { max: 40 })
 *
 * Words that change go in curly braces and are handed over separately, so each language can put them where they
 * belong in the sentence:  tx('{count} of {limit} used', { count, limit })
 *
 * The files are filled in by `npm run i18n:translate`, which reads the code for every tx('…'), st(event, '…') and
 * phrase('…'). That is why the English must be written out between the brackets, not put together from parts.
 */

/** The sentences of one language: English → that language. */
export type PhraseTable = Record<string, string>
export type PhraseValues = Record<string, string | number>

/**
 * What a shared function that puts a sentence together is handed, so the same function serves every language:
 *   export const seatsText = (count: number, say: Say = fillPhrase) => say(phrase('{count} team seats'), { count })
 * A page hands over `tx`, the server `sayFor(event)`. Left out, the sentence is English.
 */
export type Say = (english: string, values?: PhraseValues) => string

/**
 * Marks a piece of English in a list as text that is translated. It changes nothing by itself: the list keeps the
 * English, and the place that shows it calls tx() or st(). The mark is how the translator finds the sentence.
 */
export const phrase = (english: string): string => english

/** Puts the values in: "{count} websites" with { count: 3 } is "3 websites". Other curly braces are left alone. */
export function fillPhrase(text: string, values?: PhraseValues): string {
  if (!values) return text
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole))
}

/**
 * A sentence whose numbers are fixed when the website starts, such as the limit in a form's message, so nobody can
 * hand the values over at the moment it is shown:
 *   z.string().max(MAX, { error: filledPhrase('Please keep this under {max} characters.', { max: MAX }) })
 * It gives back the English with the values in ("Please keep this under 200 characters."), and remembers how that
 * text was made. That is how the finished text can still be put in another language later: see translatePhrase.
 */
const FILLED = new Map<string, { english: string, values: PhraseValues }>()
export function filledPhrase(english: string, values: PhraseValues): string {
  const text = fillPhrase(english, values)
  FILLED.set(text, { english, values })
  return text
}
/** How a text from filledPhrase was made: the sentence with its {names}, and the values. Undefined for any other text. */
export const filledPhraseOf = (text: string): { english: string, values: PhraseValues } | undefined => FILLED.get(text)

const translationOf = (table: PhraseTable | undefined, english: string): string | undefined => {
  const found = table && Object.hasOwn(table, english) ? table[english] : undefined
  return typeof found === 'string' && found ? found : undefined
}

/** One sentence in a language (English when that language does not have it), with its values put in. */
export function translatePhrase(table: PhraseTable | undefined, english: string, values?: PhraseValues): string {
  const found = translationOf(table, english)
  if (found) return fillPhrase(found, values)
  // Not in the language as it stands: it may be a text from filledPhrase, which is translated from how it was made.
  const made = table && !values ? filledPhraseOf(english) : undefined
  const madeFound = made ? translationOf(table, made.english) : undefined
  return made && madeFound ? fillPhrase(madeFound, made.values) : fillPhrase(english, values)
}
