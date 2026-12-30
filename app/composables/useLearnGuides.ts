import type { LearnArticleCard } from '~/utils/learn'

/**
 * The Learn guides in the language of the page being shown.
 *
 * A guide is either a file in content/learn, or one the team published from the admin area (Editor articles). Both
 * can have a translation: a file with the same name in content/learn/<language>/ (see shared/utils/learnGuides.ts).
 * A guide that has no translation yet is shown in English, so nothing is ever missing.
 *
 * Both functions ask for their lists before they wait for anything: on the server, the request a list belongs to is
 * only known at that moment.
 */

const CARD = ['path', 'title', 'description', 'level', 'topic', 'updated', 'readMinutes', 'paths'] as const

/** One language's translations. They have the same shape as the English guides, so they are read the same way. */
const guidesIn = (language: UiLanguageCode) => queryCollection(learnCollectionName(language) as 'learn')

/** What a translation says on top of what its English guide says. */
interface Translated { editor?: boolean }

/** Every guide as a card, in `language` where a guide has a translation. */
export function learnCards(language: UiLanguageCode): Promise<LearnArticleCard[]> {
  const english = language === UI_LANGUAGE_DEFAULT
  const files = queryCollection('learn').select(...CARD).all()
  const own = english ? Promise.resolve([]) : guidesIn(language).select(...CARD, 'editor' as 'path').all().catch(() => [])
  // The guides from the admin area: the server knows which are published and whether their translation is still current.
  const made = $fetch<LearnArticleCard[]>('/api/learn', english ? {} : { query: { lang: language } }).catch(() => [] as LearnArticleCard[])
  return Promise.all([files, own, made]).then(([files, own, made]) => {
    const translated = new Map((own as (LearnArticleCard & Translated)[]).filter(t => !t.editor).map(t => [t.path, t]))
    const cards = (files as LearnArticleCard[]).map(f => translated.get(f.path) ?? f)
    return [...cards, ...made.filter(m => !cards.some(c => c.path === m.path))]
  })
}

/**
 * One guide, in `language` when it has a translation and in English otherwise. Null when there is no such guide.
 * `language` on the result is the language the guide is really written in; `everyLanguage` says whether the guide
 * exists in every language that is switched on (it is translated into all of them or into none).
 */
export async function learnGuide(language: UiLanguageCode, slug: string) {
  const path = `/learn/${slug}`
  const english = language === UI_LANGUAGE_DEFAULT
  const file = queryCollection('learn').path(path)
  const own = english ? null : guidesIn(language).path(path)
  // Asked at the English address: is there a translation at all? Only the server looks (search engines read its
  // answer); in the browser it would mean fetching another language's guides for nothing.
  const probe = english && import.meta.server ? learnProbeLanguage() : null
  const other = probe ? guidesIn(probe).path(path).select('path').first().catch(() => null) : null

  const translated = own ? await own.first().catch(() => null) : null
  if (translated && !(translated as Translated).editor) return { ...translated, language, everyLanguage: true }

  const guide = await file.first()
  if (guide) return { ...guide, language: UI_LANGUAGE_DEFAULT, everyLanguage: english && (other ? !!(await other) : liveUiLanguages().length > 1) }

  // A guide from the admin area. The server gives its translation only while it still matches the English that is published.
  const url: string = `/api/learn/${encodeURIComponent(slug)}`
  const made = await $fetch<unknown>(url, english ? {} : { query: { lang: language } }).catch(() => null)
  return made as (NonNullable<typeof guide> & { language: UiLanguageCode, everyLanguage: boolean }) | null
}
