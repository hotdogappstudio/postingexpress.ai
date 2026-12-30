import type { SocialApp } from './meta'
import { SOCIAL_BUSY, SOCIAL_LAPSED, SOCIAL_NOT_ALLOWED, SOCIAL_REFUSED, socialCall, SocialError, type SocialLogin, type SocialOut, type SocialSent } from './net'

// X (Twitter). Our X app signs people in with OAuth 2.0 and PKCE (NUXT_SOCIAL_X_CLIENT_ID / _SECRET).
//
// X is the one network that charges for posting: every post made through its API is paid for from credit we buy in
// advance (see X_POST_WITH_LINK_USD in shared/utils/socialNetworks.ts). What each post cost is recorded where it is
// sent (publish.service.ts), and a post to X takes one of the account's monthly `x_posts`.
//
// The keys: the access key lasts 2 hours. The refresh key gets the next pair, works ONCE, and is replaced every time
// it is used, so a renewal is saved at once and two are never made at the same moment (see xAccess in
// accounts.service.ts). A refresh key that is not used for about six months stops working: the daily job renews
// every account once a week so a quiet one stays connected.
//
// Docs: https://docs.x.com/resources/fundamentals/authentication/oauth-2-0/authorization-code
//       https://docs.x.com/x-api/posts/creation-of-a-post

const ACCESS_LIFE = 2 * 3_600_000

/** X's screen where the person approves our app. `challenge` is the PKCE challenge made from the verifier we keep. */
export function xApproveUrl(app: SocialApp, redirectUri: string, state: string, challenge: string): string {
  const q = new URLSearchParams({
    response_type: 'code', client_id: app.clientId, redirect_uri: redirectUri, state,
    scope: 'tweet.read tweet.write users.read offline.access', code_challenge: challenge, code_challenge_method: 'S256'
  })
  // X reads the scopes apart by "%20", not by "+".
  return `https://x.com/i/oauth2/authorize?${q.toString().replace(/\+/g, '%20')}`
}

/** The two keys of one X account, and when the access key stops working. Sealed into `secret` in social_accounts. */
export interface XKeys { access: string; refresh: string; expires: string }

interface TokenAnswer { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string }

async function keys(app: SocialApp, form: Record<string, string>): Promise<XKeys> {
  const asked = Date.now()
  const res = await socialCall<TokenAnswer>('x', 'https://api.x.com/2/oauth2/token', {
    // Well under the time a renewal is held for one caller (see xAccess), so two never overlap.
    timeoutMs: 15_000,
    headers: { authorization: `Basic ${Buffer.from(`${app.clientId}:${app.clientSecret}`).toString('base64')}` },
    form: { ...form, client_id: app.clientId }
  })
  if (!res.ok || !res.body?.access_token || !res.body.refresh_token) {
    const detail = `${res.body?.error ?? ''} ${res.body?.error_description ?? ''}`.trim()
    // The code or the refresh key is no longer good. Anything else (X is down, our own secret is wrong) is not the person's to fix.
    if (res.status === 400 && /invalid_grant|invalid_request/i.test(res.body?.error ?? '')) throw new SocialError(SOCIAL_LAPSED, { lapsed: true, detail, status: res.status })
    throw new Error(`X token ${res.status} ${detail}`.trim())
  }
  return {
    access: res.body.access_token, refresh: res.body.refresh_token,
    // Counted on our own clock from before the call, so a key is never thought to last longer than it does.
    expires: new Date(asked + (Number(res.body.expires_in) > 0 ? Number(res.body.expires_in) * 1000 : ACCESS_LIFE)).toISOString()
  }
}

/** The account's first keys, its ID and its name, from the code X sent the person back with. */
export async function xFirstKeys(app: SocialApp, code: string, redirectUri: string, verifier: string): Promise<XKeys & { userId: string; username: string; name: string }> {
  const first = await keys(app, { grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier })
  const me = await socialCall<{ data?: { id?: string; username?: string; name?: string } }>('x', 'https://api.x.com/2/users/me', { headers: { authorization: `Bearer ${first.access}` } })
  if (!me.ok || !me.body?.data?.id) throw new Error(`X profile ${me.status}`)
  return { ...first, userId: me.body.data.id, username: me.body.data.username ?? '', name: (me.body.data.name ?? '').trim() }
}

/** The next pair of keys. The refresh key handed in stops working the moment X answers: save the new pair at once. */
export const xNextKeys = (app: SocialApp, refresh: string): Promise<XKeys> => keys(app, { grant_type: 'refresh_token', refresh_token: refresh })

interface XFault { title?: string; detail?: string; type?: string; errors?: { message?: string; detail?: string }[] }

export const X_NO_CREDIT = phrase('X is not taking posts from us right now. Your post is kept as a draft: please try again later.')

function refuse(status: number, body: XFault | null): never {
  const detail = body?.detail || body?.errors?.[0]?.message || body?.errors?.[0]?.detail || body?.title || ''
  // Our own X credit has run out: nothing the person did. The post goes back to a draft and staff are told.
  if (status === 402 || /credit|usage cap|spend cap|billing/i.test(`${body?.title ?? ''} ${body?.type ?? ''} ${detail}`)) {
    throw new SocialError(X_NO_CREDIT, { outOfCredit: true, detail, status })
  }
  if (status === 401) throw new SocialError(SOCIAL_LAPSED, { lapsed: true, detail, status })
  if (status === 429 || status >= 500) throw new SocialError(SOCIAL_BUSY, { detail, status })
  // 403 is also what X answers to a post it has already had ("duplicate content"), so it does not end the connection.
  if (status === 403 && /scope|not permitted|not authorized|forbidden for/i.test(detail) && !/duplicate/i.test(detail)) throw new SocialError(SOCIAL_NOT_ALLOWED, { detail, status })
  throw new SocialError(SOCIAL_REFUSED, { detail, status })
}

/** A post on X. X turns the link in it into a card by itself. */
export async function publishX(login: SocialLogin, post: SocialOut): Promise<SocialSent> {
  const res = await socialCall<{ data?: { id?: string } } & XFault>('x', 'https://api.x.com/2/tweets', {
    headers: { authorization: `Bearer ${login.access}` }, json: { text: post.text }
  })
  if (!res.ok || !res.body?.data?.id) refuse(res.status, res.body)
  const username = typeof login.settings.username === 'string' && login.settings.username ? login.settings.username : 'i'
  return { url: `https://x.com/${username}/status/${res.body.data.id}` }
}
