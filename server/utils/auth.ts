import type { User } from '@supabase/supabase-js'
import type { H3Event } from 'h3'

/**
 * The verified user for this request, or null. `getUser()` checks the token with
 * Supabase (unlike `getSession()`) and refreshes it, writing new cookies if needed.
 */
export async function getCurrentUser(event: H3Event): Promise<User | null> {
  if (event.context.user !== undefined) return event.context.user
  if (!isSupabaseConfigured(event) || !hasAuthCookie(event)) return (event.context.user = null)
  const { data } = await useServerSupabase(event).auth.getUser()
  return (event.context.user = data.user ?? null)
}

export async function requireUser(event: H3Event): Promise<User> {
  const user = await getCurrentUser(event)
  if (!user) throw createError({ statusCode: 401, message: 'Please log in to continue.' })
  return user
}

const hasAuthCookie = (event: H3Event) =>
  Object.keys(parseCookies(event)).some(name => name.startsWith('sb-') && name.includes('-auth-token'))
