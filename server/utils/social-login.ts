import { randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import { rememberSocialPhoto } from '../services/avatar.service'

// "Continue with Facebook / LINE / Naver / LinkedIn". Supabase can't sign people in with an ID token from
// these, so we do the OAuth steps ourselves: send the person to the provider, swap the returned code for
// their profile (server to server, so it can be trusted), then sign them in to Supabase by email.
// Only an email the provider says is theirs is accepted. Google keeps its own routes (google-login.ts).

export type SocialProviderId = 'facebook' | 'line' | 'naver' | 'linkedin'

export interface SocialProfile {
  email: string
  name: string
  /** The address of the account's picture, when the provider gives one. Only used to offer it in the review form. */
  picture?: string
}

interface SocialProvider {
  id: SocialProviderId
  authorizeUrl: string
  /** Empty when the provider has no scope setting on the link. */
  scope: string
  /** Extra query values for the authorize link. */
  extra?: Record<string, string>
  /** Swap the code for the person's profile. Throws a short message when something is wrong. */
  profile: (code: string, clientId: string, clientSecret: string, redirectUri: string, state: string) => Promise<SocialProfile>
}

const FACEBOOK_VERSION = 'v21.0'

async function json<T>(res: Response): Promise<T> {
  return (await res.json().catch(() => ({}))) as T
}

const providers: Record<SocialProviderId, SocialProvider> = {
  facebook: {
    id: 'facebook',
    authorizeUrl: `https://www.facebook.com/${FACEBOOK_VERSION}/dialog/oauth`,
    scope: 'email,public_profile',
    async profile(code, clientId, clientSecret, redirectUri) {
      const tokenUrl = new URL(`https://graph.facebook.com/${FACEBOOK_VERSION}/oauth/access_token`)
      tokenUrl.search = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, code }).toString()
      const token = await json<{ access_token?: string; error?: { message?: string } }>(
        await loggedFetch('facebook', tokenUrl.toString(), { signal: AbortSignal.timeout(15_000) })
      )
      if (!token.access_token) throw new Error(`token exchange failed: ${token.error?.message ?? 'no access token'}`)

      // The picture is part of the public profile the person already agreed to share: no extra permission is asked for.
      const me = await json<{ name?: string; email?: string; picture?: { data?: { url?: string; is_silhouette?: boolean } } }>(
        await loggedFetch('facebook', `https://graph.facebook.com/me?${new URLSearchParams({ fields: 'id,name,email,picture.width(320).height(320)', access_token: token.access_token })}`, { signal: AbortSignal.timeout(15_000) })
      )
      // Some Facebook accounts only have a phone number, so there is no email to sign in with.
      if (!me.email) throw new Error('no_email')
      // Someone without a picture gets Facebook's grey outline: that is not a picture of them.
      return { email: me.email, name: me.name ?? '', picture: me.picture?.data?.is_silhouette ? undefined : me.picture?.data?.url }
    }
  },

  line: {
    id: 'line',
    authorizeUrl: 'https://access.line.me/oauth2/v2.1/authorize',
    scope: 'profile openid email',
    async profile(code, clientId, clientSecret, redirectUri) {
      const token = await json<{ id_token?: string; error?: string; error_description?: string }>(
        await loggedFetch('line', 'https://api.line.me/oauth2/v2.1/token', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: clientId, client_secret: clientSecret }),
          signal: AbortSignal.timeout(15_000)
        })
      )
      if (!token.id_token) throw new Error(`token exchange failed: ${token.error_description ?? token.error ?? 'no id token'}`)

      // LINE checks the ID token's signature and audience for us, and returns the email inside it.
      const me = await json<{ email?: string; name?: string; picture?: string; error?: string; error_description?: string }>(
        await loggedFetch('line', 'https://api.line.me/oauth2/v2.1/verify', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ id_token: token.id_token, client_id: clientId }),
          signal: AbortSignal.timeout(15_000)
        })
      )
      if (me.error) throw new Error(`id token rejected: ${me.error_description ?? me.error}`)
      // The email is only shared when the app has LINE's "Email address permission" approved and the person agrees.
      if (!me.email) throw new Error('no_email')
      return { email: me.email, name: me.name ?? '', picture: me.picture }
    }
  },

  naver: {
    id: 'naver',
    authorizeUrl: 'https://nid.naver.com/oauth2.0/authorize',
    // Naver has no scope setting here: the data we may read (email, name) is chosen in the Naver developer console.
    scope: '',
    async profile(code, clientId, clientSecret, redirectUri, state) {
      // Naver requires the same `state` back when swapping the code.
      const token = await json<{ access_token?: string; error?: string; error_description?: string }>(
        await loggedFetch('naver', 'https://nid.naver.com/oauth2.0/token', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'authorization_code', code, state, redirect_uri: redirectUri, client_id: clientId, client_secret: clientSecret }),
          signal: AbortSignal.timeout(15_000)
        })
      )
      if (!token.access_token) throw new Error(`token exchange failed: ${token.error_description ?? token.error ?? 'no access token'}`)

      const me = await json<{ resultcode?: string; response?: { email?: string; name?: string; nickname?: string; profile_image?: string } }>(
        await loggedFetch('naver', 'https://openapi.naver.com/v1/nid/me', {
          headers: { authorization: `Bearer ${token.access_token}` },
          signal: AbortSignal.timeout(15_000)
        })
      )
      // The email is only there when the person agreed to share it and "email" is switched on for the app in Naver.
      if (me.resultcode !== '00' || !me.response?.email) throw new Error('no_email')
      // The picture is only there when "profile image" is switched on for the app in Naver. Without it nothing changes.
      return { email: me.response.email, name: me.response.name || me.response.nickname || '', picture: me.response.profile_image }
    }
  },

  linkedin: {
    id: 'linkedin',
    authorizeUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    scope: 'openid profile email',
    async profile(code, clientId, clientSecret, redirectUri) {
      const token = await json<{ access_token?: string; error?: string; error_description?: string }>(
        await loggedFetch('linkedin', 'https://www.linkedin.com/oauth/v2/accessToken', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: clientId, client_secret: clientSecret }),
          signal: AbortSignal.timeout(15_000)
        })
      )
      if (!token.access_token) throw new Error(`token exchange failed: ${token.error_description ?? token.error ?? 'no access token'}`)

      const me = await json<{ email?: string; email_verified?: boolean | string; name?: string; picture?: string }>(
        await loggedFetch('linkedin', 'https://api.linkedin.com/v2/userinfo', {
          headers: { authorization: `Bearer ${token.access_token}` },
          signal: AbortSignal.timeout(15_000)
        })
      )
      // An email LinkedIn has not confirmed could belong to someone else, so it is never used to sign in.
      const verified = me.email_verified === true || me.email_verified === 'true'
      if (!me.email || !verified) throw new Error('no_email')
      return { email: me.email, name: me.name ?? '', picture: me.picture }
    }
  }
}

export const isSocialProvider = (value: unknown): value is SocialProviderId =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(providers, value)

export const getSocialProvider = (id: SocialProviderId) => providers[id]

/** The client id and secret saved in .env for this provider. */
export function socialCredentials(event: H3Event, id: SocialProviderId): { clientId: string; clientSecret: string } {
  const config = useRuntimeConfig(event)
  const { clientId, clientSecret } = config[`${id}Login` as `${SocialProviderId}Login`]
  return { clientId, clientSecret }
}

/** Where the provider sends the person back. Must be listed in the provider's developer console. */
export const socialRedirectUri = (event: H3Event, id: SocialProviderId) =>
  `${getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin}/api/auth/${id}/callback`

/**
 * Signs the person in to Supabase as the owner of this (provider-confirmed) email, creating the account
 * first if it is new. The database trigger `handle_new_user` then gives them a profile, plan and owner seat.
 * Returns the signed-in user.
 */
export async function signInWithConfirmedEmail(event: H3Event, profile: SocialProfile) {
  const email = profile.email.trim().toLowerCase()
  const admin = useAdminSupabase(event).auth.admin
  const newLink = () => admin.generateLink({ type: 'magiclink', email, options: { data: { full_name: profile.name } } })
  let { data: link, error: linkError } = await newLink()

  // An account made earlier with this email and never confirmed may hold a password typed by someone else (anyone can
  // sign up with any email). Logging in here confirms the email, which would let that password in, so it is replaced
  // with one nobody knows first. Supabase cancels earlier links when a password changes, so the link is made again.
  const existing = link?.user
  const madeBefore = !!existing?.created_at && Date.now() - new Date(existing.created_at).getTime() > 60_000
  let replacedPassword = false
  if (!linkError && existing && !existing.email_confirmed_at && (link?.properties?.verification_type !== 'signup' || madeBefore)) {
    const { error: passwordError } = await admin.updateUserById(existing.id, { password: randomBytes(32).toString('base64url') })
    if (passwordError) throw new Error(`could not secure the unconfirmed account: ${passwordError.message}`)
    replacedPassword = true
    const again = await newLink()
    link = again.data
    linkError = again.error
  }
  const tokenHash = link?.properties?.hashed_token
  if (linkError || !tokenHash) throw new Error(`could not prepare sign-in: ${linkError?.message ?? 'no token'}`)

  // The server redeems the one-time token straight away, so it never reaches the browser or an inbox.
  // For an email with no account yet, Supabase makes the account and hands back a "signup" link instead of a
  // "magiclink" one, and it only accepts a link redeemed as the kind it is.
  const type = link?.properties?.verification_type === 'signup' ? 'signup' : 'magiclink'
  const { data, error } = await useServerSupabase(event).auth.verifyOtp({ token_hash: tokenHash, type })
  if (error || !data.user) throw new Error(`sign-in failed: ${error?.message ?? 'no user'}`)
  if (replacedPassword) await useServerSupabase(event).auth.signOut({ scope: 'others' }).catch(() => null)

  // The person is logged in. Their account picture is copied in the background for the review form
  // (see avatar.service.ts): it cannot slow this login down, and whatever goes wrong with it is ignored.
  if (profile.picture) {
    const job = rememberSocialPhoto(event, data.user.id, profile.picture).catch(() => null)
    event.waitUntil?.(job)
  }
  return data.user
}
