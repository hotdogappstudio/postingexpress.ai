import { randomBytes, timingSafeEqual } from 'node:crypto'
import { getMeOrReject } from '../../../services/account.service'

/** The verified email inside a Google ID token. Supabase checks the token itself before anyone is signed in. */
function googleVerifiedEmail(idToken: string): string | null {
  const part = idToken.split('.')[1]
  if (!part) return null
  try {
    const payload = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as { email?: unknown, email_verified?: unknown }
    if (payload.email_verified !== true || typeof payload.email !== 'string') return null
    const email = payload.email.trim().toLowerCase()
    return email.includes('@') ? email : null
  } catch {
    return null
  }
}

/**
 * An account made earlier with this email and never confirmed may hold a password typed by someone else.
 * Google sign-in confirms the email, which would let that password in, so it is replaced with one nobody knows.
 * Same rule as Facebook, LINE and the other social logins.
 */
async function retireUnconfirmedPassword(event: Parameters<typeof useAdminSupabase>[0], email: string): Promise<boolean> {
  const admin = useAdminSupabase(event).auth.admin
  const { data: link, error } = await admin.generateLink({ type: 'magiclink', email })
  if (error) throw new Error(`could not check the account: ${error.message}`)
  const existing = link?.user
  if (!existing || existing.email_confirmed_at) return false
  const madeBefore = !!existing.created_at && Date.now() - new Date(existing.created_at).getTime() > 60_000
  if (link?.properties?.verification_type === 'signup' && !madeBefore) return false
  const { error: passwordError } = await admin.updateUserById(existing.id, { password: randomBytes(32).toString('base64url') })
  if (passwordError) throw new Error(`could not secure the unconfirmed account: ${passwordError.message}`)
  return true
}

// Where Google sends the person back. We swap the code for Google's ID token (server to server, so
// it can be trusted), then sign them in to Supabase with it. A brand-new person gets an account
// automatically: the database trigger `handle_new_user` creates their profile, plan and owner seat.
export default defineEventHandler(async (event) => {
  const cookies = parseCookies(event)
  const next = safeNext(cookies.sx_oauth_next)
  deleteCookie(event, 'sx_oauth_state', { path: '/' })
  deleteCookie(event, 'sx_oauth_next', { path: '/' })
  const fail = (code: string) => sendRedirect(event, `/login?error=${code}`)

  const { code, state, error } = getQuery(event) as Record<string, string | undefined>
  if (error) return fail(error === 'access_denied' ? 'denied' : 'failed')

  const expected = Buffer.from(cookies.sx_oauth_state ?? '')
  const given = Buffer.from(state ?? '')
  if (!code || !expected.length || expected.length !== given.length || !timingSafeEqual(expected, given)) return fail('failed')

  const { clientId, clientSecret } = useRuntimeConfig(event).googleLogin
  if (!clientId || !clientSecret) return fail('unavailable')

  event.context.sessionOnly = false
  deleteCookie(event, SESSION_ONLY_COOKIE, { path: '/' })

  try {
    const res = await loggedFetch('google', 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code, client_id: clientId, client_secret: clientSecret,
        redirect_uri: googleLoginRedirectUri(event), grant_type: 'authorization_code'
      }),
      signal: AbortSignal.timeout(15_000)
    })
    const tokens = await res.json().catch(() => ({})) as { id_token?: string; error?: string; error_description?: string }
    if (!tokens.id_token) {
      console.error('[google login] token exchange failed:', tokens.error, tokens.error_description)
      return fail('failed')
    }

    const email = googleVerifiedEmail(tokens.id_token)
    if (!email) {
      console.error('[google login] Google did not confirm an email address')
      return fail('failed')
    }
    // Before Supabase confirms the address: otherwise a password saved by an earlier unconfirmed sign-up still works.
    const replacedPassword = await retireUnconfirmedPassword(event, email)

    const { data, error: signInError } = await useServerSupabase(event).auth.signInWithIdToken({ provider: 'google', token: tokens.id_token })
    if (signInError || !data.user) {
      console.error('[google login] supabase sign-in failed:', signInError?.message ?? 'no user')
      return fail('failed')
    }
    if (replacedPassword) await useServerSupabase(event).auth.signOut({ scope: 'others' }).catch(() => null)

    event.context.user = data.user
    try {
      await getMeOrReject(event, data.user)
    } catch (err) {
      // Their seat on a team was turned off. getMeOrReject has already ended the session.
      return fail((err as { statusCode?: number }).statusCode === 403 ? 'disabled' : 'failed')
    }
  } catch (err) {
    console.error('[google login]', (err as Error).message)
    return fail('failed')
  }
  return sendRedirect(event, next)
})
