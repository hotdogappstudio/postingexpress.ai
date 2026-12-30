/**
 * The Learn guides in the website's other languages.
 *
 * The English guides are the files in content/learn (and the ones staff publish from the admin area, Editor articles).
 * A guide's translation is a file with the same name in content/learn/<language>/, for example
 * content/learn/jp/what-is-seo.md. Each language is kept as a list of its own (a "collection", see content.config.ts),
 * so a Japanese reader's browser only ever fetches the Japanese guides.
 *
 * The rules, which `npm run test:i18n` checks (scripts/learn-translations.mjs):
 *   - every guide in content/learn has a translation in every language that is switched on;
 *   - a translation says which English it was made from (`translatedFrom` in its first lines). When the English changes, the
 *     check fails until the translation is brought up to date, so a page never contradicts its English version;
 *   - a guide is translated into every language or into none.
 *
 * A guide staff wrote in the admin area has its English in the database, where it can change at any time. Its
 * translation files are marked `editor: true`, and the website compares `translatedFrom` with the English that is published
 * at that moment: when they differ (staff changed the guide), every language shows the new English until the
 * translation is redone.
 *
 * Everything here is plain logic with no database in it, so it can be tested on its own.
 */
import { UI_LANGUAGE_DEFAULT, liveUiLanguages, type UiLanguageCode } from './uiLanguages'

/** The name of the list that holds one language's guides: "learn" for English, "learn_zh_tw" for Traditional Chinese. */
export const learnCollectionName = (code: string): string => (code === UI_LANGUAGE_DEFAULT ? 'learn' : `learn_${code.replace(/-/g, '_')}`)

/** The folder of one language's translations inside content/. */
export const learnFolder = (code: string): string => `learn/${code}`

/** The languages a translated guide exists in: every one that is switched on, English included. */
export const learnLanguages = (): UiLanguageCode[] => liveUiLanguages().map(l => l.code)

/** The other language whose guides are looked at to tell whether a guide is translated at all (it is all languages or none). */
export const learnProbeLanguage = (): UiLanguageCode | null => liveUiLanguages().find(l => l.code !== UI_LANGUAGE_DEFAULT)?.code ?? null

/** A short fingerprint of a text: the same text always gives the same letters, a changed text gives others. Not a secret. */
export function textFingerprint(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')
}

/** The fingerprint of a guide file in content/learn: of the whole file, line endings aside. */
export const fileGuideSource = (fileText: string): string => textFingerprint(fileText.replace(/\r\n/g, '\n').trim())

/** What a reader sees of a guide written in the admin area. */
export interface EditorGuideText {
  title: string
  description: string
  takeaways?: readonly string[] | null
  faq?: readonly { q: string; a: string }[] | null
  cta?: { text: string; button: string; to?: string } | null
  body?: string | null
}

/** The fingerprint of a guide written in the admin area: of every word a reader sees. */
export const editorGuideSource = (g: EditorGuideText): string => textFingerprint(JSON.stringify([
  g.title, g.description, g.takeaways ?? [], (g.faq ?? []).map(f => [f.q, f.a]), g.cta ? [g.cta.text, g.cta.button, g.cta.to ?? ''] : null, (g.body ?? '').replace(/\r\n/g, '\n').trim()
]))

/** The fingerprint of what a guide's card shows (its title and summary), for lists that do not load the whole guide. */
export const editorCardSource = (g: Pick<EditorGuideText, 'title' | 'description'>): string => textFingerprint(JSON.stringify([g.title, g.description]))
