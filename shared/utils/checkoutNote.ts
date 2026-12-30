import { cleanTimeZone } from './progressReport'

/**
 * The day a free trial that starts now takes its first payment, written as the sign-up box writes it ("Dec 30, 2026").
 * `timeZone` is the visitor's own, sent by their browser: at 2am in Seoul it is still yesterday for the server, and
 * the day in our note on Stripe's page must be the day Stripe's page and our payment step name.
 */
export function trialFirstPaymentDay(now: Date, trialDays: number, localeTag: string, timeZone?: string | null): string {
  const day = new Date(now.getTime() + trialDays * 864e5)
  return day.toLocaleDateString(localeTag, { month: 'short', day: 'numeric', year: 'numeric', timeZone: cleanTimeZone(timeZone) })
}
