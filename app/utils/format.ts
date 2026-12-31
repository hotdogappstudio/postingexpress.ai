/**
 * Dates and numbers written the way the reader's language writes them.
 *
 * Use `uiTag()` wherever a date or a number is turned into text for a customer or a visitor:
 *   new Date(x).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short' })
 *   count.toLocaleString(uiTag())
 * In English this gives exactly what 'en' gave. Where the English website wrote dates another way ('en-GB' puts the
 * day first), name it, so the English website stays as it was:  uiTag('en-GB')
 * The admin area is always English and keeps writing 'en'.
 */

/** The language of the page being shown, as date and number formats name it: "en", "ja", "zh-TW". */
export function uiTag(english = 'en'): string {
  try {
    const code = useNuxtApp().$i18n.locale.value
    return code === UI_LANGUAGE_DEFAULT ? english : uiLanguageTag(code)
  } catch {
    // Called where there is no page (a test, a timer that outlived its page): English.
    return english
  }
}

/** The time zone this browser is set to (`Asia/Seoul`), so the server can name a day the way the visitor's own clock does. */
export function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined
  } catch {
    return undefined
  }
}

// ---------- Country names ----------
// The names of the countries are not translated by hand (but for the three below): every browser (and the server) already knows them in every
// language (Intl.DisplayNames). In English the names stay the ones written in shared/utils/countries.ts.

/** The lists of country names made so far, one per language and style. Null: that language has no list. */
const countryNames = new Map<string, Intl.DisplayNames | null>()
function countryNamesIn(tag: string, style: 'long' | 'short'): Intl.DisplayNames | null {
  const key = `${tag}:${style}`
  let names = countryNames.get(key)
  if (names === undefined) {
    try { names = new Intl.DisplayNames([tag], { type: 'region', style }) } catch { names = null }
    countryNames.set(key, names)
  }
  return names
}

/**
 * The places whose full name is a long official title in most languages ("Hong Kong SAR China"). They get their short
 * name, as our English list does ("Hong Kong"). Written out here, because not every browser has the short names: it
 * then showed the long title while the server had sent the short one, and the text jumped as the page loaded.
 */
const SHORT_COUNTRY_NAMES: Record<string, Record<string, string>> = {
  HK: { 'zh-TW': '香港', 'zh-CN': '香港', ja: '香港', ko: '홍콩', th: 'ฮ่องกง', ms: 'Hong Kong', vi: 'Hồng Kông', id: 'Hong Kong', tl: 'Hong Kong' },
  MO: { 'zh-TW': '澳門', 'zh-CN': '澳门', ja: 'マカオ', ko: '마카오', th: 'มาเก๊า', ms: 'Macau', vi: 'Macao', id: 'Makau', tl: 'Macau' },
  PS: { 'zh-TW': '巴勒斯坦', 'zh-CN': '巴勒斯坦', ja: 'パレスチナ', ko: '팔레스타인', th: 'ปาเลสไตน์', ms: 'Palestin', vi: 'Palestine', id: 'Palestina', tl: 'Palestine' }
}

/**
 * A country's name in the reader's language: `JP` is "Japan" on an English page and "日本" on a Japanese one.
 * In English, and for a country the reader's language has no name for, it is exactly countryName(code).
 * The admin area is always English and keeps using countryName().
 */
export function countryLabel(code: string | null | undefined): string {
  const english = countryName(code)
  const tag = uiTag()
  if (!code || tag === 'en' || !isCountry(code)) return english
  try {
    const name = SHORT_COUNTRY_NAMES[code]?.[tag] ?? countryNamesIn(tag, SHORT_COUNTRY_NAMES[code] ? 'short' : 'long')?.of(code)
    // A language without a name for the country gives its two letters back.
    return name && name !== code ? name : english
  } catch {
    return english
  }
}

/**
 * A list of countries in the order the reader expects. In English it is left as it is (A to Z by its English name).
 * In another language it is put in that language's own order by the name shown.
 */
export function sortCountries<T extends { code: string }>(list: readonly T[]): T[] {
  const tag = uiTag()
  if (tag === 'en') return [...list]
  const order = new Intl.Collator(tag)
  return list.map(country => ({ country, name: countryLabel(country.code) })).sort((a, b) => order.compare(a.name, b.name)).map(x => x.country)
}
