/**
 * The Christmas promotion of 2026: the code XMAS50 for 50% off the first month of a plan, and the public website
 * dressed up for it: snow, a hat and a scarf on the mascot, and 50% instead of 10% in the pop-up of the free check (shared/utils/scanLeadOffer.ts).
 * The banner at the top with the code and a countdown was taken away by the owner on 31 December 2026.
 *
 * All of it is on until XMAS_ENDS_AT and goes back to normal by itself at that moment: nothing has to be changed or
 * put live again on the day. The code is a row of `discount_codes` with the same last moment (made in
 * supabase/migrations/20270128000100_xmas_promo.sql), so it stops working when the decorations come down.
 *
 * Plain logic with no database in it, so it can be tested on its own (scripts/test-discounts.mjs).
 */
export const XMAS_CODE = 'XMAS50'
export const XMAS_PERCENT = 50
/**
 * The end of 3 January 2027 in Hong Kong (UTC+8). It is one moment, not a day on each visitor's own calendar, so
 * the countdown shows everyone the same time left and the code stops for everyone at once.
 */
export const XMAS_ENDS_AT = '2027-01-03T16:00:00.000Z'
const END = Date.parse(XMAS_ENDS_AT)

/** Whether the promotion is on at `now` (milliseconds, as Date.now() gives them). */
export const xmasOn = (now: number = Date.now()): boolean => now < END

/** The time left at `now`: whole days, and the rest as a clock ("04:12:33"). All zero once it is over. */
export function xmasCountdown(now: number = Date.now()): { days: number, clock: string } {
  const seconds = Math.max(0, Math.floor((END - now) / 1000))
  const two = (n: number) => String(n).padStart(2, '0')
  return {
    days: Math.floor(seconds / 86400),
    clock: `${two(Math.floor(seconds % 86400 / 3600))}:${two(Math.floor(seconds % 3600 / 60))}:${two(seconds % 60)}`
  }
}
