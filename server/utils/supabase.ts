import { createServerClient } from '@supabase/ssr'
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import type { H3Event } from 'h3'

declare module 'h3' {
  interface H3EventContext {
    supabase?: SupabaseClient
    user?: User | null
    me?: Me | null
    sessionOnly?: boolean
  }
}

/** Set when the user unticks "Keep me logged in": auth cookies then expire with the browser session. */
export const SESSION_ONLY_COOKIE = 'sx_session_only'

function supabaseConfig(event?: H3Event) {
  const { supabase } = useRuntimeConfig(event)
  const ready = !!supabase.url && !!supabase.anonKey && !supabase.url.includes('YOUR-PROJECT')
  return { ...supabase, ready }
}

export const isSupabaseConfigured = (event?: H3Event) => supabaseConfig(event).ready

/**
 * Supabase client acting as the logged-in user (anon key + session cookies),
 * so Row Level Security still applies. One client per request.
 */
export function useServerSupabase(event: H3Event): SupabaseClient {
  if (event.context.supabase) return event.context.supabase
  const config = supabaseConfig(event)
  if (!config.ready) {
    throw createError({ statusCode: 503, message: 'Login is not available yet: Supabase keys are missing in .env.' })
  }

  const client = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => Object.entries(parseCookies(event)).map(([name, value]) => ({ name, value })),
      setAll: (cookies, headers?: Record<string, string>) => {
        const sessionOnly = event.context.sessionOnly ?? parseCookies(event)[SESSION_ONLY_COOKIE] === '1'
        for (const { name, value, options } of cookies) {
          const { maxAge, expires, ...rest } = options
          const removing = maxAge === 0 || !value
          setCookie(event, name, value, {
            ...rest,
            ...(sessionOnly && !removing ? {} : { maxAge, expires }),
            path: '/', httpOnly: true, sameSite: 'lax', secure: !import.meta.dev
          })
        }
        for (const [key, value] of Object.entries(headers ?? {})) setResponseHeader(event, key, value)
      }
    }
  })
  event.context.supabase = client
  return client
}

/** Bypasses Row Level Security. Only for trusted jobs such as billing webhooks. */
export function useAdminSupabase(event?: H3Event): SupabaseClient {
  const config = supabaseConfig(event)
  if (!config.ready || !config.serviceKey) {
    throw createError({ statusCode: 503, message: 'Supabase service key is not configured.' })
  }
  return createClient(config.url, config.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
}

/** Notes on the login that the person chose this password themselves (see `hasOwnPassword`). Never fails the request. */
export async function markPasswordChosen(userId: string): Promise<void> {
  const { error } = await useAdminSupabase().auth.admin.updateUserById(userId, { app_metadata: { password_chosen: true } })
  if (error) console.error('[password] mark chosen', error.message)
}
