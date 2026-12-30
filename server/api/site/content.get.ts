import { sitePageSaved, sitePageTranslations } from '../../services/site-content'

// The title and description staff saved for one public page (Website → Pages in the admin area).
// Empty when the page is shown as it is written in the site's code. Never an error: the page must still open.
//
// With a language (?lang=zh-tw, one the website is built in other than English) the answer also has `translations`:
// the translations of the English that is on the page now, as English → that language. Without one, the answer is
// exactly what it always was.
export default defineEventHandler(async (event): Promise<SitePageSaved> => {
  const query = getQuery(event)
  const path = cleanPagePath(String(query.path ?? ''))
  if (!isEditablePage(path)) return {}
  const saved: SitePageSaved = await sitePageSaved(event, path).catch(() => ({}))
  const lang = normalizeUiLanguage(query.lang)
  if (!lang || lang === UI_LANGUAGE_DEFAULT) return saved
  return { ...saved, translations: await sitePageTranslations(event, path, lang, saved).catch(() => ({})) }
})
