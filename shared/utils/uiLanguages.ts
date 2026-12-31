/**
 * The languages the website itself can be shown in: the public pages and the customer dashboard. The admin area is
 * always English. (The languages articles can be written in are a different list: app/utils/languages.ts.)
 *
 * This is the one list everything else is built from: the page addresses (nuxt.config.ts), the language picker, the
 * sitemap, the links between the language versions of a page, emails and the translation scripts.
 *
 * `code` is what the page address shows (postingexpress.ai/jp/pricing) and what is saved for a customer.
 * `tag` is the same language as browsers, search engines and date formats name it. The two can differ: Japanese is
 * `jp` in the address and `ja` for browsers and search engines, Korean is `kr` and `ko`.
 * `status`:
 *   'live'     visitors can pick it, new visitors are sent to it, search engines are told about it.
 *   'preview'  built, but not offered: its pages open only for someone who types the address (to check a translation
 *              before it is switched on), and search engines are told not to list them.
 *   'off'      not built yet: its addresses do not exist.
 * To switch a language on, change its status here. Nothing else needs to change.
 *
 * Everything here is plain logic with no database in it, so it can be tested on its own (scripts/test-i18n.mjs).
 */
export const UI_LANGUAGES = [
  { code: 'en', tag: 'en', name: 'English', own: 'English', status: 'live' },
  { code: 'zh-tw', tag: 'zh-TW', name: 'Traditional Chinese', own: '繁體中文', status: 'live' },
  { code: 'zh-cn', tag: 'zh-CN', name: 'Simplified Chinese', own: '简体中文', status: 'live' },
  { code: 'jp', tag: 'ja', name: 'Japanese', own: '日本語', status: 'live' },
  { code: 'kr', tag: 'ko', name: 'Korean', own: '한국어', status: 'live' },
  { code: 'th', tag: 'th', name: 'Thai', own: 'ภาษาไทย', status: 'live' },
  { code: 'ms', tag: 'ms', name: 'Malay', own: 'Bahasa Melayu', status: 'live' },
  { code: 'vi', tag: 'vi', name: 'Vietnamese', own: 'Tiếng Việt', status: 'live' },
  { code: 'id', tag: 'id', name: 'Indonesian', own: 'Bahasa Indonesia', status: 'live' },
  { code: 'tl', tag: 'tl', name: 'Filipino', own: 'Filipino', status: 'live' }
] as const

export type UiLanguage = typeof UI_LANGUAGES[number]
export type UiLanguageCode = UiLanguage['code']
export type UiLanguageStatus = 'live' | 'preview' | 'off'

/** The language of the text written in the site's code, and of every address without a language in it. */
export const UI_LANGUAGE_DEFAULT: UiLanguageCode = 'en'
/** The browser cookie that remembers the language a visitor reads the website in. */
export const UI_LANGUAGE_COOKIE = 'ui_lang'

const statusOf = (l: UiLanguage): UiLanguageStatus => l.status

/** Languages whose pages exist: live ones and the ones being checked. */
export const builtUiLanguages = (): UiLanguage[] => UI_LANGUAGES.filter(l => statusOf(l) !== 'off')
/** Languages visitors can pick. */
export const liveUiLanguages = (): UiLanguage[] => UI_LANGUAGES.filter(l => statusOf(l) === 'live')

export const uiLanguage = (code: unknown): UiLanguage | undefined => UI_LANGUAGES.find(l => l.code === code)
/** A language whose pages exist. */
export const isBuiltUiLanguage = (code: unknown): code is UiLanguageCode => { const l = uiLanguage(code); return !!l && statusOf(l) !== 'off' }
/** A language visitors can pick. */
export const isLiveUiLanguage = (code: unknown): code is UiLanguageCode => { const l = uiLanguage(code); return !!l && statusOf(l) === 'live' }

/** Accept old saved values without making the retired locale a valid route or picker entry. */
export function normalizeUiLanguage(value: unknown): UiLanguageCode | null {
  const code = typeof value === 'string' ? value.toLowerCase() : ''
  if (code === 'zh-hk') return 'zh-tw'
  return isBuiltUiLanguage(code) ? code : null
}

/** The language as browsers and date formats name it: "zh-TW" for "zh-tw". English for anything unknown. */
export const uiLanguageTag = (code: unknown): string => uiLanguage(normalizeUiLanguage(code))?.tag ?? 'en'

/**
 * The website's own font (Plus Jakarta Sans) has no Chinese, Japanese, Korean or Thai letters. These languages get a
 * matching Google font next to it, loaded only on pages in that language (see app/app.vue). The other languages are
 * written with letters the website's font already has.
 */
export const UI_LANGUAGE_FONTS: Partial<Record<UiLanguageCode, string>> = {
  'zh-tw': 'Noto Sans TC',
  'zh-cn': 'Noto Sans SC',
  jp: 'Noto Sans JP',
  kr: 'Noto Sans KR',
  th: 'Noto Sans Thai'
}

// ---------- Page addresses ----------

/** The language a page address names ("/jp/pricing" is "jp"), or null when it names none. Only languages whose pages exist count. */
export function languageOfPath(path: string): UiLanguageCode | null {
  const first = path.split(/[?#]/)[0]!.split('/')[1]?.toLowerCase()
  return first && first !== UI_LANGUAGE_DEFAULT && isBuiltUiLanguage(first) ? first : null
}

/** The address without its language: "/jp/pricing" is "/pricing", "/jp" is "/". */
export function pathWithoutLanguage(path: string): string {
  const code = languageOfPath(path)
  if (!code) return path
  const rest = path.slice(code.length + 1)
  return rest.startsWith('/') ? rest : `/${rest}`
}

/** The address of a public page in a language: English has none in it, Japanese is "/jp/pricing". */
export const pathInLanguage = (path: string, code: UiLanguageCode): string => {
  const plain = pathWithoutLanguage(path)
  if (code === UI_LANGUAGE_DEFAULT) return plain
  return plain === '/' ? `/${code}` : `/${code}${plain}`
}

// ---------- Choosing a language for a new visitor ----------

/**
 * The website language for a visitor's country (two letters from their internet address, e.g. Vercel's
 * `x-vercel-ip-country`). Only countries where we have a clear main language. Singapore is left out on purpose
 * (English is the usual business language there), so a Singapore visitor follows their browser instead.
 */
const LANGUAGE_FOR_COUNTRY: Record<string, UiLanguageCode> = {
  JP: 'jp', KR: 'kr', TW: 'zh-tw', HK: 'zh-tw', MO: 'zh-tw', CN: 'zh-cn',
  TH: 'th', MY: 'ms', VN: 'vi', ID: 'id', PH: 'tl'
}

/** The website language for a country, when that language is switched on. Otherwise null. */
export function languageForCountry(country: string | null | undefined): UiLanguageCode | null {
  const code = LANGUAGE_FOR_COUNTRY[(country ?? '').toUpperCase()]
  return code && isLiveUiLanguage(code) ? code : null
}

/** The languages of ours that one browser language stands for, the best first. Empty for a language we do not have. */
function candidates(browserTag: string): UiLanguageCode[] {
  const parts = browserTag.toLowerCase().split(/[-_]/)
  const lang = parts[0]
  const has = (...subtags: string[]) => subtags.some(s => parts.includes(s))
  if (lang === 'en') return ['en']
  if (lang === 'yue') return ['zh-tw']
  if (lang === 'zh') {
    if (has('hans')) return ['zh-cn']
    if (has('hant', 'tw', 'hk', 'mo', 'yue')) return ['zh-tw']
    return ['zh-cn']
  }
  // A browser says "ja" and "ko": our codes for them are the ones in the page address.
  if (lang === 'ja') return ['jp']
  if (lang === 'ko') return ['kr']
  if (lang === 'th' || lang === 'ms' || lang === 'vi' || lang === 'id' || lang === 'tl') return [lang]
  if (lang === 'in') return ['id']
  if (lang === 'fil') return ['tl']
  return []
}

/** The browser's languages in the order the person prefers them, from an Accept-Language header. */
export function browserLanguages(acceptLanguage: string | null | undefined): string[] {
  return (acceptLanguage ?? '').split(',')
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(';')
      const q = params.map(p => p.trim().match(/^q=([\d.]+)$/)?.[1]).find(Boolean)
      return { tag: tag!.trim(), q: q === undefined ? 1 : Number(q), i }
    })
    .filter(x => /^[a-z]{2,3}([-_][a-z0-9]{2,8})*$/i.test(x.tag) && x.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i)
    .map(x => x.tag)
}

/**
 * The language a new visitor is shown (no cookie, not logged in yet):
 *   1. the language of their country, when we have one (Japan → Japanese, Thailand → Thai, …);
 *   2. otherwise the first language of their browser that we have live;
 *   3. English when nothing fits.
 * A visitor who already picked a language (cookie) or is logged in never reaches this: see preferredUiLanguage.
 */
export function detectUiLanguage(acceptLanguage: string | readonly string[] | null | undefined, country?: string | null): UiLanguageCode {
  const place = (country ?? '').toUpperCase()
  const byCountry = languageForCountry(place)
  if (byCountry) return byCountry
  const tags = typeof acceptLanguage === 'string' || acceptLanguage == null ? browserLanguages(acceptLanguage) : acceptLanguage
  for (const tag of tags) {
    const live = candidates(tag).find(isLiveUiLanguage)
    if (live) return live
  }
  return UI_LANGUAGE_DEFAULT
}

/**
 * Search engines and the robots that make link previews. They are never sent to another language: each one must
 * get the page whose address it asked for, or it could never list the other languages.
 */
export const isCrawler = (userAgent: string | null | undefined): boolean =>
  /bot\b|bot[/;_-]|crawl|spider|slurp|facebookexternalhit|embedly|preview|lighthouse|pagespeed|headless|curl|wget|python-requests|node-fetch|axios|go-http-client/i.test(userAgent ?? '')
