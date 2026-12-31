import { MAIN_MARKETS } from './countries'
import { phrase } from './phrases'
import { UI_LANGUAGES } from './uiLanguages'

/**
 * The markets of a brand: a country and a language, and how the brand speaks there. Part of the Brand Brain
 * (brandBrain.ts); the table is in supabase/migrations/20270221000100_brand_markets.sql.
 *
 * Nothing here says what people in a country are like: how to speak there is the owner's own answer.
 */

export const MAX_BRAND_MARKETS = 20

export type MarketCountry = (typeof MAIN_MARKETS)[number]
/** A language as browsers name it ("ja", "zh-TW"), not as our page addresses do ("jp"). */
export type MarketLanguage = (typeof UI_LANGUAGES)[number]['tag']

/** The languages offered for each country, the usual one first (docs/PRODUCT_REQUIREMENTS.md, section 7). */
export const MARKET_LANGUAGES: Record<MarketCountry, readonly [MarketLanguage, ...MarketLanguage[]]> = {
  HK: ['zh-TW', 'en'],
  TW: ['zh-TW', 'en'],
  CN: ['zh-CN', 'en'],
  JP: ['ja', 'en'],
  KR: ['ko', 'en'],
  SG: ['en', 'zh-CN', 'ms'],
  MY: ['ms', 'en', 'zh-CN'],
  TH: ['th', 'en'],
  VN: ['vi', 'en'],
  ID: ['id', 'en'],
  PH: ['tl', 'en']
}

/** The language's own name, the same in every language of the website: 日本語. */
export const marketLanguageName = (tag: string): string => UI_LANGUAGES.find(l => l.tag === tag)?.own ?? tag

export const marketFits = (country: string, language: string): boolean =>
  Object.hasOwn(MARKET_LANGUAGES, country) && (MARKET_LANGUAGES[country as MarketCountry] as readonly string[]).includes(language)

/** Only there can a post be written the way people speak (Cantonese) instead of in standard written Chinese. */
export const mayBeCantonese = (country: string, language: string): boolean => country === 'HK' && language === 'zh-TW'

export const MARKET_FORMALITY = [
  { id: 'casual', label: phrase('Relaxed, like a friend') },
  { id: 'polite', label: phrase('Polite') },
  { id: 'formal', label: phrase('Very polite and formal') }
] as const
export type MarketFormality = (typeof MARKET_FORMALITY)[number]['id']
export const MARKET_FORMALITY_IDS = MARKET_FORMALITY.map(f => f.id) as [MarketFormality, ...MarketFormality[]]
