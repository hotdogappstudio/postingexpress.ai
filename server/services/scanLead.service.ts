import type { H3Event } from 'h3'
import { SCAN_LEAD_OFFER_CODE, SCAN_LEAD_REMIND_AFTER_HOURS, scanLeadOffer } from '../../shared/utils/scanLeadOffer'
import { jobSiteUrl, sendScanLeadClaimEmail, sendScanLeadReminderEmail, siteUrl } from './email.service'

export interface ScanLeadClaimResult {
  code: string
  expiresAt: string
}

/**
 * Saves (or refreshes) a free-check lead and emails them the code of the offer that runs right now: 10%, or the
 * Christmas promotion's 50% off the first month (scanLeadOffer). Always answers with the same shape so the
 * form cannot be used to probe whether an address is new. When the honeypot was filled, the caller skips this.
 */
export async function claimScanLeadOffer(
  event: H3Event,
  input: { email: string; domain: string }
): Promise<ScanLeadClaimResult> {
  const email = input.email.trim().toLowerCase()
  const domain = input.domain
  const offer = scanLeadOffer()
  const expiresAt = offer.expiresAt
  const language = requestUiLanguage(event)
  const db = useAdminSupabase(event)

  const { data: existing, error: findError } = await db.from('scan_leads')
    .select('id, offer_expires_at, offer_code')
    .eq('email', email)
    .maybeSingle()
  if (findError) dbError(findError, 'find scan lead')

  // Still inside an active window of the same offer: do not extend, just re-send the same expiry. (A window of
  // the other offer, from before the Christmas promotion began, is replaced by the offer that runs now.)
  const existingCode = (existing?.offer_code as string | undefined) || SCAN_LEAD_OFFER_CODE
  if (existing && existingCode === offer.code && new Date(existing.offer_expires_at).getTime() > Date.now()) {
    const code = existingCode
    const link = scanLeadLink(event, domain, code)
    try {
      await sendScanLeadClaimEmail({ to: email, domain, code, expiresAt: existing.offer_expires_at, link }, language)
    } catch (err) {
      console.error('[scan-lead] claim email', (err as Error).message)
    }
    return { code, expiresAt: existing.offer_expires_at as string }
  }

  if (existing) {
    const { error } = await db.from('scan_leads').update({
      domain,
      offer_code: offer.code,
      offer_expires_at: expiresAt,
      ui_language: language,
      reminded_at: null
    }).eq('id', existing.id)
    if (error) dbError(error, 'refresh scan lead')
  } else {
    const { error } = await db.from('scan_leads').insert({
      email,
      domain,
      offer_code: offer.code,
      offer_expires_at: expiresAt,
      ui_language: language
    })
    if (error) dbError(error, 'create scan lead')
  }

  const link = scanLeadLink(event, domain, offer.code)
  try {
    await sendScanLeadClaimEmail({ to: email, domain, code: offer.code, expiresAt, link }, language)
  } catch (err) {
    console.error('[scan-lead] claim email', (err as Error).message)
  }
  return { code: offer.code, expiresAt }
}

function scanLeadLink(event: H3Event, domain: string, code: string) {
  const base = siteUrl(event)
  return `${base}/scan?site=${encodeURIComponent(domain)}&promo=${encodeURIComponent(code)}`
}

export interface ScanLeadRemindersResult {
  dryRun: boolean
  due: number
  sent: number
  failed: number
}

/**
 * Mid-offer reminder: about 12 hours after claim, while the 24-hour window is still open. One email per lead.
 */
export async function runScanLeadReminders(opts: { dryRun?: boolean } = {}): Promise<ScanLeadRemindersResult> {
  const dryRun = opts.dryRun === true
  const result: ScanLeadRemindersResult = { dryRun, due: 0, sent: 0, failed: 0 }
  const base = jobSiteUrl()
  if (!base) {
    console.warn('[scan-lead] reminders skipped: NUXT_SITE_URL is missing')
    return result
  }
  const { data, error } = await useAdminSupabase().rpc('claim_scan_lead_reminders', {
    p_min_hours: SCAN_LEAD_REMIND_AFTER_HOURS,
    p_limit: 50,
    p_dry: dryRun
  })
  if (error) throw new Error(`claim_scan_lead_reminders: ${error.message}`)
  const due = (data ?? []) as { email: string; domain: string; offer_code: string; offer_expires_at: string; ui_language: string }[]
  result.due = due.length
  for (const row of due) {
    const code = row.offer_code || SCAN_LEAD_OFFER_CODE
    const link = `${base}/scan?site=${encodeURIComponent(row.domain)}&promo=${encodeURIComponent(code)}`
    if (dryRun) continue
    try {
      await sendScanLeadReminderEmail({
        to: row.email,
        domain: row.domain,
        code,
        expiresAt: row.offer_expires_at,
        link
      }, normalizeUiLanguage(row.ui_language))
      result.sent++
    } catch (err) {
      result.failed++
      console.error('[scan-lead] reminder', row.email, (err as Error).message)
    }
  }
  return result
}
