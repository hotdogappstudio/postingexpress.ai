import type { RouteLocationNormalizedGeneric } from 'vue-router'

/**
 * The language the website is shown in, and changing it. (Which languages there are, and which are switched on, is
 * in shared/utils/uiLanguages.ts.)
 *
 * How the language of a page is decided (app/middleware/00.language.global.ts follows these rules on every page):
 *   1. A public page whose address names a language (/jp/pricing) is shown in that language. Always.
 *   2. Any other page is shown in the language the visitor reads the website in:
 *        - logged in: the language saved on their login;
 *        - otherwise the language remembered in their browser (a cookie);
 *        - a new visitor: their country's language when we have one, else their browser's, see detectUiLanguage.
 *   3. The admin area is always English.
 * A public page without a language in the address (/, /pricing, …) is redirected to the matching language address
 * for that preferred language, so a first visit from Japan lands on /jp or /jp/pricing, not on English.
 */

/**
 * The languages the address part knows: only the ones that are built today, so its list is shorter than ours. Every
 * code that reaches it has been checked with isBuiltUiLanguage first.
 */
export type BuiltLanguage = ReturnType<typeof useNuxtApp>['$i18n']['locale']['value']

/** The cookie that remembers the visitor's language for a year. */
export const useUiLanguageCookie = () =>
  useCookie<string | null>(UI_LANGUAGE_COOKIE, { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', path: '/' })

/** Public pages have one address per language. Their route names end in the language: "pricing___jp". */
const NAME_SEPARATOR = '___'
export const isLanguageRoute = (route: Pick<RouteLocationNormalizedGeneric, 'name'>) => String(route.name ?? '').includes(NAME_SEPARATOR)
export const languageOfRoute = (route: Pick<RouteLocationNormalizedGeneric, 'name'>): string => String(route.name ?? '').split(NAME_SEPARATOR)[1] ?? ''

/** The staff pages. Never translated. */
export const isStaffPath = (path: string) => /^\/admin(-login)?(\/|$)/.test(path)

/**
 * Shows the website in a language without going to another address: loads its text first, so nothing is shown
 * half-translated. For the pages that have one address for every language.
 */
export async function showUiLanguage(code: UiLanguageCode) {
  const i18n = useNuxtApp().$i18n
  // What the language module hands from the server to the browser, so the browser starts in the same language.
  // (Asked for before the wait below: after a wait, the website's own helpers can no longer be reached.)
  const handed = useState<string>('i18n:resolved-locale')
  // Always, even when the language is already the right one: the browser is told the language by the server, but it
  // still has to fetch that language's text itself. (Without this the dashboard turned English once it had loaded.)
  await loadPhrases(code)
  if (i18n.locale.value === code) return
  i18n.locale.value = code as BuiltLanguage
  handed.value = code
}

/**
 * The language the visitor reads the website in, when the address does not say. Remembered from then on, so a new
 * visitor's language is worked out once. Search engines get English and nothing is remembered for them.
 */
export function preferredUiLanguage(): UiLanguageCode {
  const cookie = useUiLanguageCookie()
  const saved = normalizeUiLanguage(useAuth().me.value?.uiLanguage)
  const remember = (code: UiLanguageCode) => {
    if (cookie.value !== code) cookie.value = code
    return code
  }
  const preferred = saved ?? normalizeUiLanguage(cookie.value)
  if (preferred) return remember(preferred)

  // A new visitor. The server works it out (it knows the country); the browser is told what the server chose.
  const chosen = useState<UiLanguageCode | null>('ui-language-chosen', () => null)
  if (!chosen.value) {
    if (import.meta.server) {
      const headers = useRequestHeaders(['accept-language', 'user-agent', 'x-vercel-ip-country', 'cf-ipcountry'])
      if (isCrawler(headers['user-agent'])) return UI_LANGUAGE_DEFAULT
      chosen.value = detectUiLanguage(headers['accept-language'], headers['x-vercel-ip-country'] || headers['cf-ipcountry'])
    } else {
      chosen.value = detectUiLanguage(navigator.languages)
    }
  }
  return remember(chosen.value)
}

export function useUiLanguage() {
  const { locale } = useI18n()
  const auth = useAuth()
  const route = useRoute()
  const switchLocalePath = useSwitchLocalePath()

  const current = computed(() => (isBuiltUiLanguage(locale.value) ? locale.value : UI_LANGUAGE_DEFAULT))
  // A USD price in the money of the language being read (shared/utils/displayCurrency.ts). Null or empty in English.
  /** As one piece of text, for a sentence: "￥6,300", or "HK$293 (NT$1,287)" in Traditional Chinese. */
  const localPrice = (usd: number) => formatLocalFromUsd(usd, current.value, uiTag())
  /** One for each currency of the language, for prices set one under the other: ["HK$293", "NT$1,287"]. */
  const localPrices = (usd: number) => formatLocalListFromUsd(usd, current.value, uiTag())
  const language = computed(() => uiLanguage(current.value)!)
  /** What the picker offers: the languages that are switched on, and the one being read (when checking a new one). */
  const choices = computed(() => UI_LANGUAGES.filter(l => l.status === 'live' || l.code === current.value))
  /**
   * What the picker on the public website lists: every language we are working on. `ready` says whether it can be
   * picked. The ones that are not switched on yet are shown greyed out with "Coming soon", so visitors see what is
   * on its way without being able to open a half-finished language.
   */
  const listed = computed(() => UI_LANGUAGES.map(l => ({ ...l, ready: l.status === 'live' || l.code === current.value })))

  /** True while the page is being loaded again in the language just picked. */
  const changing = useState('ui-language-changing', () => false)

  /**
   * The visitor picks a language: it is remembered, saved on their login, and the page is loaded again in it.
   * Loading the page again (instead of swapping the words in place) is what makes every part of the page change,
   * including lists that were put together when the page first opened.
   */
  async function choose(code: UiLanguageCode) {
    if (!isBuiltUiLanguage(code) || code === current.value || changing.value) return
    changing.value = true
    const cookie = useUiLanguageCookie()
    cookie.value = code
    if (auth.me.value) {
      // Saved before the page loads again: the saved language is what the next page follows.
      await $fetch('/api/account/language', { method: 'PUT', body: { language: code } }).catch(() => {})
    }
    await nextTick() // the cookie is written
    if (isLanguageRoute(route)) await navigateTo(switchLocalePath(code as BuiltLanguage), { external: true })
    else reloadNuxtApp({ force: true, persistState: false })
  }

  return { current, language, choices, listed, choose, changing, localPrice, localPrices }
}
