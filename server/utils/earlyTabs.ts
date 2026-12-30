import type { H3Event } from 'h3'

/**
 * Accounts that open the dashboard tabs customers still see as "Coming soon" (Local, Social, Ads and AI PR), so the
 * owner can try them on the live website before they are released. An account is named by the email of its owner.
 * Set by the owner on 29 December 2026.
 *
 * It opens tabs only: the account's plan, its allowances and what it pays stay as they are (an account with no
 * limits is another thing, see unlimited.ts). For every other account nothing changes: the tabs stay "Coming soon"
 * and the server refuses their requests. The dashboard is told through `Account.earlyTabs`.
 */
const EARLY_TAB_EMAILS: readonly string[] = ['hotdogappstudio@gmail.com']

/** Only an address its owner has confirmed counts, so nobody gets in by typing someone else's email at sign-up. */
export const isEarlyTabsUser = (user: { email?: string | null; email_confirmed_at?: string | null } | null | undefined): boolean =>
  !!user?.email && !!user.email_confirmed_at && EARLY_TAB_EMAILS.includes(user.email.trim().toLowerCase())

const cache = new Map<string, { value: boolean; until: number }>()

/** Whether the account opens those tabs. `accountId` is its owner's login. The result is remembered for a minute. */
export async function isEarlyTabsAccount(accountId: string, event?: H3Event): Promise<boolean> {
  if (!EARLY_TAB_EMAILS.length) return false
  // The owner is the one asking: their login was checked for this request already, so nothing more is looked up.
  const asking = event?.context.workspace?.user
  if (asking?.id === accountId) return isEarlyTabsUser(asking)
  const hit = cache.get(accountId)
  if (hit && hit.until > Date.now()) return hit.value
  const { data } = await useAdminSupabase(event).auth.admin.getUserById(accountId)
  const value = isEarlyTabsUser(data.user)
  cache.set(accountId, { value, until: Date.now() + 60_000 })
  return value
}
