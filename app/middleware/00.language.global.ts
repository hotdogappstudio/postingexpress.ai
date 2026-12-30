/**
 * Decides which language a page is shown in, before the page is drawn. The rules are written out in
 * app/composables/useUiLanguage.ts. The file name starts with 00 so this runs before every other check.
 *
 * Public pages have one address per language (/pricing is English, /jp/pricing Japanese). Every other page (login,
 * sign-up, the customer dashboard) has one address and follows the visitor's language.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  // The admin area is English, whatever the member of staff reads the rest of the website in.
  if (isStaffPath(to.path)) return showUiLanguage(UI_LANGUAGE_DEFAULT)

  // The address names a language: that is what is shown (the language module does it), and it is remembered, so
  // the login page opened from a Japanese page is Japanese too.
  const named = languageOfRoute(to)
  if (named && named !== UI_LANGUAGE_DEFAULT && isBuiltUiLanguage(named)) {
    const cookie = useUiLanguageCookie()
    if (cookie.value !== named) cookie.value = named
    return loadPhrases(named)
  }

  const preferred = preferredUiLanguage()

  // A public page at its address without a language. A visitor who reads another language is sent to that
  // language's address. (A link inside a text, or an old bookmark, lands here.)
  if (isLanguageRoute(to)) {
    if (preferred === UI_LANGUAGE_DEFAULT) return
    const name = String(to.name).split('___')[0]!
    const target = useNuxtApp().$localePath({ name, params: to.params, query: to.query, hash: to.hash }, preferred as BuiltLanguage)
    if (target && target !== to.fullPath) return navigateTo(target, { redirectCode: 302 })
    return
  }

  // A page with one address for every language.
  await showUiLanguage(preferred)
})
