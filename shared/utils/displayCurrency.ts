/**
 * Prices as a visitor reads them. Charging stays in USD through Stripe; the local figures are only so a visitor can
 * read the price in the money they think in.
 *
 * A dollar is never written as a bare "$". Three of the currencies here are dollars (US, Hong Kong, Taiwan), and a
 * reader in Hong Kong takes "$1,287" for their own money. Each one carries its short form: US$, HK$, NT$. A currency
 * with a sign of its own (¥, ₩, ฿, RM, Rp, ₫, ₱) is written the way its language writes it.
 *
 * Traditional Chinese is read in Hong Kong, Macau and Taiwan alike, so it shows both of its currencies, HK$ first.
 * Which one a reader uses is not guessed from their country: on a VPN or abroad that guess showed the wrong money.
 *
 * Rates match the Dec 2026 conversion used for the "$2,000/month retainers" line in each language (rounded down to
 * the thousand there). English has no local currency: the USD amount is already the main price.
 */
import type { UiLanguageCode } from './uiLanguages'
import { currencyDecimals } from './accounting'

type LocalMoney = {
  /** ISO currency code, e.g. HKD. */
  currency: string
  /** How many local units one US dollar is worth. */
  perUsd: number
  /** Round the converted amount to this step (¥100, ₩1,000, …). */
  roundTo: number
  /** Written in place of the sign the language would use. The zh-TW format writes Taiwan dollars as a bare "$". */
  sign?: string
}

/** Every language's currencies, the first one shown first. */
const LOCAL_FOR_LANGUAGE: Partial<Record<UiLanguageCode, LocalMoney[]>> = {
  'zh-tw': [
    { currency: 'HKD', perUsd: 7.5, roundTo: 1, sign: 'HK$' },
    { currency: 'TWD', perUsd: 33, roundTo: 1, sign: 'NT$' }
  ],
  'zh-cn': [{ currency: 'CNY', perUsd: 6.5, roundTo: 1 }],
  jp: [{ currency: 'JPY', perUsd: 161, roundTo: 100 }],
  kr: [{ currency: 'KRW', perUsd: 1325, roundTo: 1000 }],
  th: [{ currency: 'THB', perUsd: 33.5, roundTo: 1 }],
  ms: [{ currency: 'MYR', perUsd: 4, roundTo: 1 }],
  id: [{ currency: 'IDR', perUsd: 18_000, roundTo: 1000 }],
  vi: [{ currency: 'VND', perUsd: 26_000, roundTo: 1000 }],
  tl: [{ currency: 'PHP', perUsd: 64, roundTo: 1 }]
}

/** The local currencies of a website language, in the order they are shown. None when the page is in English. */
export const localCurrenciesFor = (language: UiLanguageCode): LocalMoney[] => LOCAL_FOR_LANGUAGE[language] ?? []

const convert = (usd: number, local: LocalMoney) => Math.round((usd * local.perUsd) / local.roundTo) * local.roundTo

/** A USD amount converted and rounded, once for each of that language's currencies. Empty for English. */
export const localAmountsFromUsd = (usd: number, language: UiLanguageCode): number[] =>
  localCurrenciesFor(language).map(local => convert(usd, local))

function formatLocal(amount: number, local: LocalMoney, localeTag: string): string {
  // Whole rounded amounts stay without cents (HK$293, not HK$293.00).
  const fraction = Number.isInteger(amount) ? 0 : currencyDecimals(local.currency)
  try {
    const parts = new Intl.NumberFormat(localeTag, {
      style: 'currency',
      currency: local.currency,
      minimumFractionDigits: fraction,
      maximumFractionDigits: fraction
    }).formatToParts(amount)
    return parts.map(part => (part.type === 'currency' && local.sign ? local.sign : part.value)).join('')
  } catch {
    return `${amount} ${local.currency}`
  }
}

/**
 * A USD list price in each of the language's currencies, for prices set one under the other: `['HK$293', 'NT$1,287']`
 * in Traditional Chinese, `['￥6,300']` in Japanese. `localeTag` is the browser tag for that language (`zh-TW`, `ja`,
 * …). Empty for English.
 */
export const formatLocalListFromUsd = (usd: number, language: UiLanguageCode, localeTag: string): string[] =>
  localCurrenciesFor(language).map(local => formatLocal(convert(usd, local), local, localeTag))

/**
 * The same price as one piece of text, for the middle of a sentence: `￥6,300`, or `HK$293 (NT$1,287)` where a
 * language has two currencies. The brackets are the narrow ones: the translations put a space on each side of a
 * price ("每月 {amount} 起"), and a wide Chinese bracket next to that space left a gap twice as large.
 * Null for English.
 */
export function formatLocalFromUsd(usd: number, language: UiLanguageCode, localeTag: string): string | null {
  const [first, ...rest] = formatLocalListFromUsd(usd, language, localeTag)
  if (first === undefined) return null
  return rest.length ? `${first} (${rest.join(', ')})` : first
}

/**
 * An amount in US dollars, always with `US$` in front: `US$39`, `US$2,000`, `US$18.50`. A whole amount has no cents
 * unless `cents` asks for them (`US$39.00`, for a charge or a receipt). The number is written the way `localeTag`
 * writes numbers.
 */
export function formatUsd(amount: number, localeTag = 'en', { cents = false }: { cents?: boolean } = {}): string {
  const fraction = cents || !Number.isInteger(amount) ? 2 : 0
  const number = Math.abs(amount).toLocaleString(localeTag, { minimumFractionDigits: fraction, maximumFractionDigits: fraction })
  return `${amount < 0 ? '-' : ''}US$${number}`
}
