// Which market a scan is about. The customer tells us their country (see countries.ts); this decides what that means for
// the Google keyword data, which our provider (DataForSEO Labs) only has for some countries and some languages.

import { countryName, isCountry } from './countries'

/**
 * The countries the keyword provider covers, with its own location code and the languages it has for each.
 * Read from the provider's free "locations and languages" list in December 2026: 94 countries. China is not one of them.
 */
const KEYWORD_LOCATIONS: Record<string, { code: number; languages: string[] }> = {
  AL: { code: 2008, languages: ['sq'] }, DZ: { code: 2012, languages: ['fr', 'ar'] }, AO: { code: 2024, languages: ['pt'] },
  AZ: { code: 2031, languages: ['az'] }, AR: { code: 2032, languages: ['es'] }, AU: { code: 2036, languages: ['en'] },
  AT: { code: 2040, languages: ['de'] }, BH: { code: 2048, languages: ['ar'] }, BD: { code: 2050, languages: ['bn'] },
  AM: { code: 2051, languages: ['hy'] }, BE: { code: 2056, languages: ['fr', 'nl', 'de'] }, BO: { code: 2068, languages: ['es'] },
  BA: { code: 2070, languages: ['bs'] }, BR: { code: 2076, languages: ['pt'] }, BG: { code: 2100, languages: ['bg'] },
  MM: { code: 2104, languages: ['en'] }, KH: { code: 2116, languages: ['en'] }, CM: { code: 2120, languages: ['fr'] },
  CA: { code: 2124, languages: ['en', 'fr'] }, LK: { code: 2144, languages: ['en'] }, CL: { code: 2152, languages: ['es'] },
  TW: { code: 2158, languages: ['zh-TW'] }, CO: { code: 2170, languages: ['es'] }, CR: { code: 2188, languages: ['es'] },
  HR: { code: 2191, languages: ['hr'] }, CY: { code: 2196, languages: ['el', 'en'] }, CZ: { code: 2203, languages: ['cs'] },
  DK: { code: 2208, languages: ['da'] }, EC: { code: 2218, languages: ['es'] }, SV: { code: 2222, languages: ['es'] },
  EE: { code: 2233, languages: ['et'] }, FI: { code: 2246, languages: ['fi'] }, FR: { code: 2250, languages: ['fr'] },
  DE: { code: 2276, languages: ['de'] }, GH: { code: 2288, languages: ['en'] }, GR: { code: 2300, languages: ['el', 'en'] },
  GT: { code: 2320, languages: ['es'] }, HK: { code: 2344, languages: ['en', 'zh-TW'] }, HU: { code: 2348, languages: ['hu'] },
  IN: { code: 2356, languages: ['en', 'hi'] }, ID: { code: 2360, languages: ['en', 'id'] }, IE: { code: 2372, languages: ['en'] },
  IL: { code: 2376, languages: ['he', 'ar'] }, IT: { code: 2380, languages: ['it'] }, CI: { code: 2384, languages: ['fr'] },
  JP: { code: 2392, languages: ['ja'] }, KZ: { code: 2398, languages: ['ru'] }, JO: { code: 2400, languages: ['ar'] },
  KE: { code: 2404, languages: ['en'] }, KR: { code: 2410, languages: ['ko'] }, LV: { code: 2428, languages: ['lv'] },
  LT: { code: 2440, languages: ['lt'] }, MY: { code: 2458, languages: ['en', 'ms'] }, MT: { code: 2470, languages: ['en'] },
  MX: { code: 2484, languages: ['es'] }, MC: { code: 2492, languages: ['fr'] }, MD: { code: 2498, languages: ['ro'] },
  MA: { code: 2504, languages: ['ar', 'fr'] }, NL: { code: 2528, languages: ['nl'] }, NZ: { code: 2554, languages: ['en'] },
  NI: { code: 2558, languages: ['es'] }, NG: { code: 2566, languages: ['en'] }, NO: { code: 2578, languages: ['nb'] },
  PK: { code: 2586, languages: ['en', 'ur'] }, PA: { code: 2591, languages: ['es'] }, PY: { code: 2600, languages: ['es'] },
  PE: { code: 2604, languages: ['es'] }, PH: { code: 2608, languages: ['en', 'tl'] }, PL: { code: 2616, languages: ['pl'] },
  PT: { code: 2620, languages: ['pt'] }, RO: { code: 2642, languages: ['ro'] }, SA: { code: 2682, languages: ['ar', 'en'] },
  SN: { code: 2686, languages: ['fr'] }, RS: { code: 2688, languages: ['sr'] }, SG: { code: 2702, languages: ['en', 'zh-CN'] },
  SK: { code: 2703, languages: ['sk'] }, VN: { code: 2704, languages: ['en', 'vi'] }, SI: { code: 2705, languages: ['sl'] },
  ZA: { code: 2710, languages: ['en'] }, ES: { code: 2724, languages: ['es'] }, SE: { code: 2752, languages: ['sv'] },
  CH: { code: 2756, languages: ['de', 'fr', 'it'] }, TH: { code: 2764, languages: ['th'] }, AE: { code: 2784, languages: ['ar', 'en'] },
  TN: { code: 2788, languages: ['ar'] }, TR: { code: 2792, languages: ['tr'] }, UA: { code: 2804, languages: ['uk', 'ru'] },
  MK: { code: 2807, languages: ['mk'] }, EG: { code: 2818, languages: ['ar', 'en'] }, GB: { code: 2826, languages: ['en'] },
  US: { code: 2840, languages: ['en', 'es'] }, BF: { code: 2854, languages: ['fr'] }, UY: { code: 2858, languages: ['es'] },
  VE: { code: 2862, languages: ['es'] }
}

/** The language most customers use in each main market, for when the website itself does not tell us. */
const MARKET_LANGUAGES: Record<string, string> = {
  HK: 'zh-TW', TW: 'zh-TW', CN: 'zh-CN', MO: 'zh-TW', JP: 'ja', KR: 'ko', SG: 'en', MY: 'en', TH: 'th', VN: 'vi', ID: 'id', PH: 'en'
}

export interface Market { country: string; language: string }

/** True when the keyword provider has Google data for this country. */
export const hasKeywordData = (country: string) => Object.hasOwn(KEYWORD_LOCATIONS, country)

/** The provider's code for a country. The United States when it has none, as before. */
export const keywordLocationCode = (country: string) => KEYWORD_LOCATIONS[country]?.code ?? 2840

/** A page's `lang` attribute as the provider writes languages: `zh-Hant-HK` is `zh-TW`, `fr-CA` is `fr`. */
export function keywordLanguage(lang: string | null | undefined): string {
  const l = (lang ?? '').trim().toLowerCase().replace(/_/g, '-')
  if (!l) return ''
  if (l.startsWith('zh')) return /hant|-tw|-hk|-mo/.test(l) ? 'zh-TW' : 'zh-CN'
  const base = l.split('-')[0]!
  return ({ no: 'nb', nn: 'nb', fil: 'tl', iw: 'he', in: 'id' } as Record<string, string>)[base] ?? base
}

/** The first of the wanted languages the provider has for this country. Two kinds of Chinese stand in for each other. */
function pickLanguage(country: string, wanted: string[]): string {
  const have = KEYWORD_LOCATIONS[country]?.languages ?? []
  for (const w of wanted) {
    if (!w) continue
    const exact = have.find(h => h.toLowerCase() === w.toLowerCase())
    if (exact) return exact
    const chinese = w.startsWith('zh') ? have.find(h => h.startsWith('zh')) : undefined
    if (chinese) return chinese
  }
  return have[0] ?? 'en'
}

export interface ScanMarket {
  /** What the report shows and what the written analysis and articles are told. `confirmed` when the customer chose it. */
  market: Market & { confirmed: boolean }
  /** What the keyword provider is asked for. The same as the market whenever the provider covers it. */
  keywords: Market
  /** Set when the keyword numbers are for a different country than the customer's. Goes on the report. */
  notice: string | null
}

/**
 * Decides a scan's market.
 * `chosen` is the country the customer picked for this website ('' when they have not been asked yet, which only
 * happens on Autopilot's own check-ups of older websites). `guessed` is the old guess from the website's address and
 * language, and `pageLang` the home page's `lang` attribute; with a chosen country they only help pick the language.
 */
export function scanMarket(chosen: string, guessed: Market, pageLang?: string | null): ScanMarket {
  if (!isCountry(chosen)) {
    return { market: { ...guessed, confirmed: false }, keywords: hasKeywordData(guessed.country) ? guessed : { country: 'US', language: 'en' }, notice: null }
  }
  const own = keywordLanguage(pageLang)
  // A guess of "United States" only means the address and language gave nothing away, so the page's own language says more.
  const wanted = guessed.country === 'US' && chosen !== 'US' ? [own, guessed.language] : [guessed.language, own]
  if (hasKeywordData(chosen)) {
    const language = pickLanguage(chosen, [...(guessed.country === chosen ? [guessed.language] : []), ...wanted, MARKET_LANGUAGES[chosen] ?? ''])
    return { market: { country: chosen, language, confirmed: true }, keywords: { country: chosen, language }, notice: null }
  }
  // Not covered: the keyword numbers come from the market the website looks closest to, and the report says so.
  const keywords = hasKeywordData(guessed.country) ? guessed : { country: 'US', language: 'en' }
  const language = MARKET_LANGUAGES[chosen] ?? (own || guessed.language)
  return {
    market: { country: chosen, language, confirmed: true },
    keywords,
    notice: `Google keyword data is not available for ${countryName(chosen)} from our data provider, so the keyword numbers in this report are for ${countryName(keywords.country)}.`
  }
}
