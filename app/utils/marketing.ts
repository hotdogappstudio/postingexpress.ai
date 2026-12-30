/** How the admin's Marketing page writes its numbers. The counting itself is in shared/utils/marketing.ts. */

/** One colour per picked country, in the order they were picked. */
export const MARKETING_COUNTRY_COLORS = ['#6c47ff', '#10b981', '#f59e0b', '#ec4899'] as const

/** A picked country's name. 'unknown' stands for visitors whose country could not be told. */
export const marketingCountryName = (code: string) => (code === 'unknown' ? 'Not known' : countryName(code))

/** Ad spend divided by what it brought (sign-ups, new paying customers), as dollars. A dash when there is nothing to divide. */
export const spendPer = (spendCents: number, count: number) => (spendCents > 0 && count > 0 ? adminUsd(Math.round(spendCents / count)) : '–')

/** Return on ad spend: revenue for every dollar spent, as "2.40×". A dash without spend or for roles that may not see revenue. */
export const roasText = (netCents: number | null, spendCents: number) =>
  (netCents === null || spendCents <= 0 ? '–' : `${(netCents / spendCents).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`)

/** Sign-ups per 100 visits. Visits from before sign-ups could be matched to them still count, so it is a dash at zero visits. */
export const signupRate = (signups: number, visits: number) => pctText(ratio(signups, visits))

/** "December 2026" for a month given by its first day. */
export const spendMonthName = (month: string) =>
  new Date(`${month.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
/** "Dec 26", for the narrow columns of the cohort grid. */
export const spendMonthShort = (month: string) =>
  new Date(`${month.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en', { month: 'short', year: '2-digit', timeZone: 'UTC' })
