import { XMAS_CODE, XMAS_ENDS_AT, XMAS_PERCENT, xmasOn } from './xmas'

/**
 * The free-check abandon offer: capture an email on /scan, send a 10% code that is valid for 24 hours from claim.
 * The Stripe/admin discount code itself stays active; the 24-hour window is stored per lead (see scan_leads).
 *
 * While the Christmas promotion is on (shared/utils/xmas.ts) the offer is the promotion's code instead: 50% off
 * the first month. `scanLeadOffer()` says which of the two it is right now.
 */
export const SCAN_LEAD_OFFER_CODE = 'SCAN10'
export const SCAN_LEAD_OFFER_PERCENT = 10
export const SCAN_LEAD_OFFER_HOURS = 24
export const SCAN_LEAD_REMIND_AFTER_HOURS = 12

export const SCAN_LEAD_STORAGE_KEY = 'sx_scan_lead'
export const SCAN_LEAD_DISMISS_KEY = 'sx_scan_lead_dismiss'

export interface ScanLeadOfferNow {
  code: string
  percent: number
  /** True while it is the Christmas promotion's code. */
  xmas: boolean
  /** When a code claimed at this moment stops working for that visitor. */
  expiresAt: string
}

/**
 * The offer for someone who claims it at this moment. A Christmas code is good for 24 hours like the usual one,
 * but never past the end of the promotion, because the code itself stops working then.
 */
export function scanLeadOffer(now: number = Date.now()): ScanLeadOfferNow {
  const day = now + SCAN_LEAD_OFFER_HOURS * 3600_000
  if (!xmasOn(now)) return { code: SCAN_LEAD_OFFER_CODE, percent: SCAN_LEAD_OFFER_PERCENT, xmas: false, expiresAt: new Date(day).toISOString() }
  return { code: XMAS_CODE, percent: XMAS_PERCENT, xmas: true, expiresAt: new Date(Math.min(day, Date.parse(XMAS_ENDS_AT))).toISOString() }
}
