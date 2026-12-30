/**
 * Remembers the website from a free `/scan` check across social login and a cancelled Stripe checkout.
 * sessionStorage covers the same tab; the cookie lets the /app middleware send a free account back to
 * `/scan?site=…` instead of an empty `/free-check`.
 */
import { cleanDomain } from './domain'

export const SCAN_HOST_STORAGE_KEY = 'sx_scan_host'
export const SCAN_HOST_COOKIE = 'sx_scan_host'

export function rememberScanHost (host: string) {
  const clean = cleanDomain(host)
  if (!clean || typeof sessionStorage === 'undefined') return
  try { sessionStorage.setItem(SCAN_HOST_STORAGE_KEY, clean) } catch { /* private mode */ }
}

export function readStoredScanHost (): string {
  if (typeof sessionStorage === 'undefined') return ''
  try { return cleanDomain(sessionStorage.getItem(SCAN_HOST_STORAGE_KEY) || '') } catch { return '' }
}
