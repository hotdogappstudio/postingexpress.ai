/**
 * Text in the reader's language, for pages and components. How it works is explained in shared/utils/phrases.ts.
 *
 *   {{ tx('Add a website') }}
 *   :placeholder="tx('Your website address')"
 *   tx('{count} of {limit} used', { count, limit })
 *
 * In English, tx() gives back exactly what it was given.
 */

/** One file per language, each loaded only when somebody reads that language. */
const files = import.meta.glob<PhraseTable>(['~~/i18n/phrases/*.json', '!**/zh-hk.json'], { import: 'default' })
/** The languages loaded so far. The files never change while the website runs, so one copy serves everybody. */
const tables = shallowReactive<Record<string, PhraseTable>>({})

/** Makes a language's sentences ready before a page in that language is drawn. English needs nothing. */
export async function loadPhrases(code: string): Promise<void> {
  if (code === UI_LANGUAGE_DEFAULT || tables[code]) return
  const load = Object.entries(files).find(([path]) => path.endsWith(`/${code}.json`))?.[1]
  try {
    tables[code] = load ? await load() : {}
  } catch {
    tables[code] = {} // the page is shown in English instead of not at all
  }
}

/** The language of the page being shown: "en", "jp", "zh-tw". */
function currentUiLanguage(): string {
  try {
    return useNuxtApp().$i18n.locale.value
  } catch {
    // Called where there is no page (a test, a timer that outlived its page): English.
    return UI_LANGUAGE_DEFAULT
  }
}

/**
 * The English sentence in the reader's language. `values` fill the {words} in curly braces.
 * A form's message with a fixed number in it (made with filledPhrase, see shared/utils/phrases.ts) is translated too.
 */
export function tx(english: string, values?: PhraseValues): string {
  const code = currentUiLanguage()
  return translatePhrase(code === UI_LANGUAGE_DEFAULT ? undefined : tables[code], english, values)
}
