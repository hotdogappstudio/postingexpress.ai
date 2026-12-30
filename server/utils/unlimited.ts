import type { H3Event } from 'h3'

/**
 * Testing accounts with no usage limits (scans, articles, websites, team seats).
 * Set NUXT_UNLIMITED_EMAILS to a comma-separated list of the account owners' emails, e.g. 23456@gmail.com.
 * Empty (the default) means nobody is unlimited, so this does nothing in production unless you opt in.
 * It only lifts the plan allowances; the account still needs an active plan, and rate limits and each scan's cost ceiling still apply.
 */
export const UNLIMITED = 9999

const emails = () => new Set(
  String(useRuntimeConfig().unlimitedEmails ?? '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean)
)

export const isUnlimitedEmail = (email: string | null | undefined) => !!email && emails().has(email.toLowerCase())

const cache = new Map<string, { value: boolean; until: number }>()

/** For code that only knows the account id. The result is remembered for a minute. */
export async function isUnlimitedAccount(accountId: string, event?: H3Event): Promise<boolean> {
  if (!emails().size) return false
  const hit = cache.get(accountId)
  if (hit && hit.until > Date.now()) return hit.value
  const { data } = await useAdminSupabase(event).auth.admin.getUserById(accountId)
  const value = isUnlimitedEmail(data.user?.email)
  cache.set(accountId, { value, until: Date.now() + 60_000 })
  return value
}
