import { linkedinText } from '../../../shared/utils/socialNetworks'
import type { SocialApp } from './meta'
import { SOCIAL_BUSY, SOCIAL_LAPSED, SOCIAL_NOT_ALLOWED, SOCIAL_REFUSED, socialCall, SocialError, type SocialLogin, type SocialOut, type SocialSent } from './net'

// LinkedIn: posts on the person's own profile. (A company page needs LinkedIn's Community Management approval,
// which this app does not have.) Our LinkedIn app needs two products: "Share on LinkedIn" and "Sign In with
// LinkedIn using OpenID Connect".
//
// The key lasts 60 days. LinkedIn gives most apps no way to renew it, so after 60 days the person connects again:
// the Social tab says so a week ahead. When LinkedIn does send a renewal key with it, the daily job uses it.
//
// Docs: https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow
//       https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api

/**
 * The month of LinkedIn's API this file was written against. LinkedIn stops answering a version about a year after
 * it came out: move this forward (and read what changed) before November 2027.
 */
const VERSION = '202611'
const KEY_LIFE = 60 * 86_400_000

/** LinkedIn's screen where the person approves our app. It sends them back to `redirectUri` with a code. */
export function linkedinApproveUrl(app: SocialApp, redirectUri: string, state: string): string {
  const q = new URLSearchParams({ response_type: 'code', client_id: app.clientId, redirect_uri: redirectUri, state, scope: 'openid profile w_member_social' })
  return `https://www.linkedin.com/oauth/v2/authorization?${q}`
}

export interface LinkedinKeys { access: string; expires: string; refresh?: string }

interface TokenAnswer { access_token?: string; expires_in?: number; refresh_token?: string; error?: string; error_description?: string }

async function keys(app: SocialApp, form: Record<string, string>): Promise<LinkedinKeys> {
  const asked = Date.now()
  const res = await socialCall<TokenAnswer>('linkedin', 'https://www.linkedin.com/oauth/v2/accessToken', {
    form: { ...form, client_id: app.clientId, client_secret: app.clientSecret }
  })
  if (!res.ok || !res.body?.access_token) {
    const detail = `${res.body?.error ?? ''} ${res.body?.error_description ?? ''}`.trim()
    // The code or the renewal key is no longer good. Anything else (LinkedIn is down, our own secret is wrong) is not the person's to fix.
    if (res.status === 400 && /invalid_grant|invalid_request|expired|revoked/i.test(detail)) throw new SocialError(SOCIAL_LAPSED, { lapsed: true, detail, status: res.status })
    throw new Error(`LinkedIn token ${res.status} ${detail}`.trim())
  }
  return {
    access: res.body.access_token,
    // Counted on our own clock from before the call, so a key is never thought to last longer than it does.
    expires: new Date(asked + (Number(res.body.expires_in) > 0 ? Number(res.body.expires_in) * 1000 : KEY_LIFE)).toISOString(),
    ...(res.body.refresh_token ? { refresh: res.body.refresh_token } : {})
  }
}

/** The person's key, ID and name, from the code LinkedIn sent them back with. */
export async function linkedinFirstKeys(app: SocialApp, code: string, redirectUri: string): Promise<LinkedinKeys & { userId: string; name: string }> {
  const first = await keys(app, { grant_type: 'authorization_code', code, redirect_uri: redirectUri })
  const me = await socialCall<{ sub?: string; name?: string }>('linkedin', 'https://api.linkedin.com/v2/userinfo', { headers: { authorization: `Bearer ${first.access}` } })
  if (!me.ok || !me.body?.sub) throw new Error(`LinkedIn profile ${me.status}`)
  return { ...first, userId: me.body.sub, name: (me.body.name ?? '').trim() }
}

/** A new key from the renewal key, for the apps LinkedIn gives one to. */
export const linkedinNextKeys = (app: SocialApp, refresh: string): Promise<LinkedinKeys> => keys(app, { grant_type: 'refresh_token', refresh_token: refresh })

interface LinkedinFault { message?: string; status?: number; code?: string }

const headers = (access: string) => ({ authorization: `Bearer ${access}`, 'linkedin-version': VERSION, 'x-restli-protocol-version': '2.0.0' })

function refuse(status: number, body: LinkedinFault | null): never {
  const detail = body?.message ?? ''
  if (status === 401) throw new SocialError(SOCIAL_LAPSED, { lapsed: true, detail, status })
  if (status === 403) throw new SocialError(SOCIAL_NOT_ALLOWED, { lapsed: true, detail, status })
  if (status === 429 || status >= 500) throw new SocialError(SOCIAL_BUSY, { detail, status })
  throw new SocialError(SOCIAL_REFUSED, { detail, status })
}

/**
 * Puts the article's cover on LinkedIn, for the card under the post. LinkedIn does not read a page's own picture
 * when a post comes through its API, so without this the card has none. Returns LinkedIn's name for the picture, or
 * null when any step fails: the post then goes out with a plain card, which is better than not going out.
 */
async function uploadThumbnail(access: string, author: string, imageUrl: string): Promise<string | null> {
  try {
    const picture = await fetch(imageUrl, { signal: AbortSignal.timeout(20_000) })
    if (!picture.ok) return null
    const data = new Uint8Array(await picture.arrayBuffer())
    const start = await socialCall<{ value?: { uploadUrl?: string; image?: string } }>('linkedin', 'https://api.linkedin.com/rest/images?action=initializeUpload', {
      headers: headers(access), json: { initializeUploadRequest: { owner: author } }
    })
    const { uploadUrl, image } = start.body?.value ?? {}
    if (!start.ok || !uploadUrl || !image) return null
    const put = await socialCall('linkedin', uploadUrl, { method: 'PUT', headers: { authorization: `Bearer ${access}` }, bytes: { data, contentType: picture.headers.get('content-type') || 'image/jpeg' }, timeoutMs: 45_000 })
    return put.ok ? image : null
  } catch (err) {
    console.warn('[social] linkedin thumbnail', (err as Error).message)
    return null
  }
}

/** A post on the person's LinkedIn profile. With a link, the article is shown as a card under the words. */
export async function publishLinkedin(login: SocialLogin, post: SocialOut): Promise<SocialSent> {
  const author = `urn:li:person:${login.accountId}`
  const thumbnail = post.link && post.imageUrl ? await uploadThumbnail(login.access, author, post.imageUrl) : null
  const res = await socialCall<LinkedinFault>('linkedin', 'https://api.linkedin.com/rest/posts', {
    headers: headers(login.access),
    json: {
      author,
      commentary: linkedinText(post.text),
      visibility: 'PUBLIC',
      distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
      ...(post.link ? { content: { article: { source: post.link, title: post.title.slice(0, 200), description: post.description.slice(0, 250), ...(thumbnail ? { thumbnail } : {}) } } } : {}),
      lifecycleState: 'PUBLISHED',
      isReshareDisabledByAuthor: false
    }
  })
  if (res.status !== 201 && !res.ok) refuse(res.status, res.body)
  // LinkedIn answers with no body: the post's name is in a header.
  const id = res.headers.get('x-restli-id') ?? res.headers.get('x-linkedin-id')
  return { url: id ? `https://www.linkedin.com/feed/update/${id}/` : null }
}
