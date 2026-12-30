import { pause, SOCIAL_BUSY, SOCIAL_LAPSED, SOCIAL_NEEDS_PICTURE, SOCIAL_NOT_ALLOWED, SOCIAL_REFUSED, socialCall, SocialError, type SocialLogin, type SocialOut, type SocialSent } from './net'

// Facebook Pages and Instagram, through Meta's Graph API. One approval covers both: the person approves our Meta
// app, chooses a Facebook Page, and the Instagram business account linked to that Page comes with it.
//
// The keys: the person's own key is swapped for a long-lived one, and a Page's key read with a long-lived key does
// not run out. It stops working when the person changes their Facebook password, removes our app, or loses their
// role on the Page: Meta then answers with error 190, and the person connects again.
//
// Docs: https://developers.facebook.com/docs/pages-api/posts
//       https://developers.facebook.com/docs/instagram-platform/content-publishing

/** The version of the Graph API this file was written against. Meta keeps a version alive for about two years. */
const VERSION = 'v27.0'
const GRAPH = `https://graph.facebook.com/${VERSION}`

/**
 * Our app at a network (NUXT_SOCIAL_<NETWORK>_CLIENT_ID and _CLIENT_SECRET). `configId` is Meta's alone: the ID of a
 * "configuration" made in the Meta app under Facebook Login for Business (NUXT_SOCIAL_META_CONFIG_ID, optional).
 */
export interface SocialApp { clientId: string; clientSecret: string; configId?: string }

/**
 * What we ask the person to allow: see their Pages, post to a Page, and post to the Instagram account linked to it.
 * `business_management` is there for the first of these: a Page that sits in a business portfolio (Meta Business
 * Suite) is left out of the person's list of Pages without it, and the list comes back empty. Meta puts it into
 * both of the app's use cases by itself, as a permission they cannot do without.
 */
export const META_SCOPES = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'instagram_basic', 'instagram_content_publish', 'business_management']

/**
 * Meta's screen where the person approves our app. It sends them back to `redirectUri` with a code.
 * What is asked for is either the list above or, when a configuration ID is set, what that configuration holds in
 * the Meta app: Meta prefers the configuration for Facebook Login for Business and says not to send both.
 * The configuration must give a User access token and hold at least the permissions in META_SCOPES.
 */
export function metaApproveUrl(app: SocialApp, redirectUri: string, state: string): string {
  const q = new URLSearchParams({
    client_id: app.clientId, redirect_uri: redirectUri, state, response_type: 'code',
    ...(app.configId ? { config_id: app.configId } : { scope: META_SCOPES.join(',') })
  })
  return `https://www.facebook.com/${VERSION}/dialog/oauth?${q}`
}

interface MetaFault { error?: { message?: string; type?: string; code?: number; error_subcode?: number; error_user_msg?: string } }

/** Puts Meta's refusal into one of our sentences. 190: the key is no longer good. 10 and 200 to 299: a permission is missing. */
function refuse(status: number, body: MetaFault | null): never {
  const e = body?.error
  const detail = e?.error_user_msg || e?.message || ''
  const code = Number(e?.code)
  if (code === 190 || status === 401) throw new SocialError(SOCIAL_LAPSED, { lapsed: true, detail, status })
  if (code === 10 || (code >= 200 && code <= 299)) throw new SocialError(SOCIAL_NOT_ALLOWED, { lapsed: true, detail, status })
  if ([4, 17, 32, 341, 613].includes(code) || e?.error_subcode === 2207042 || status === 429 || status >= 500) throw new SocialError(SOCIAL_BUSY, { detail, status })
  throw new SocialError(SOCIAL_REFUSED, { detail, status })
}

async function graph<T>(path: string, init: { form?: Record<string, string>; query?: Record<string, string> } = {}): Promise<T> {
  const url = `${path.startsWith('https://') ? path : `${GRAPH}${path}`}${init.query ? `?${new URLSearchParams(init.query)}` : ''}`
  const res = await socialCall<T & MetaFault>('meta', url, init.form ? { form: init.form } : {})
  if (!res.ok || !res.body || res.body.error) refuse(res.status, res.body)
  return res.body
}

/**
 * The person's own key, from the code Meta sent them back with, swapped for the long-lived kind so that the Page
 * keys read with it do not run out.
 */
export async function metaUserKey(app: SocialApp, code: string, redirectUri: string): Promise<string> {
  const first = await graph<{ access_token?: string }>('/oauth/access_token', {
    query: { client_id: app.clientId, client_secret: app.clientSecret, redirect_uri: redirectUri, code }
  })
  if (!first.access_token) throw new Error('Meta gave no key')
  const long = await graph<{ access_token?: string }>('/oauth/access_token', {
    query: { grant_type: 'fb_exchange_token', client_id: app.clientId, client_secret: app.clientSecret, fb_exchange_token: first.access_token }
  })
  if (!long.access_token) throw new Error('Meta gave no long-lived key')
  return long.access_token
}

/** A Facebook Page the person manages, its own key, and the Instagram business account linked to it (if any). */
export interface MetaPage { id: string; name: string; access: string; instagram: { id: string; username: string } | null }

interface PageRow { id?: string; name?: string; access_token?: string; instagram_business_account?: { id?: string; username?: string } }

/** The Pages the person manages and let us see (at most 100). */
export async function metaPages(userKey: string): Promise<MetaPage[]> {
  const res = await graph<{ data?: PageRow[] }>('/me/accounts', {
    query: { fields: 'id,name,access_token,instagram_business_account{id,username}', limit: '100', access_token: userKey }
  })
  return (res.data ?? []).filter(p => p.id && p.access_token).map(p => ({
    id: String(p.id), name: (p.name ?? '').trim() || String(p.id), access: p.access_token!,
    instagram: p.instagram_business_account?.id ? { id: String(p.instagram_business_account.id), username: p.instagram_business_account.username ?? '' } : null
  }))
}

/**
 * What the person allowed on Meta's screen, and what they declined, by permission name. Only read when no Page came
 * back, so the server log can say why: a permission was declined, or no Page was ticked on Meta's screen.
 */
export async function metaGranted(userKey: string): Promise<{ granted: string[]; declined: string[] }> {
  const res = await graph<{ data?: { permission?: string; status?: string }[] }>('/me/permissions', { query: { access_token: userKey } })
  const names = (status: string) => (res.data ?? []).filter(p => p.permission && p.status === status).map(p => String(p.permission))
  return { granted: names('granted'), declined: names('declined') }
}

/**
 * A post on a Facebook Page. The article's cover goes out as the post's picture (Facebook fetches it from its
 * public address), with the words as its caption: the article's address is in the words, where Facebook makes it a
 * link. A card under the words (`link`) shows whatever picture the linked page names as its own, which is the
 * website's logo and not the cover when the post links to the home page. So the card is kept for a post that has
 * no cover.
 */
export async function publishFacebook(login: SocialLogin, post: SocialOut): Promise<SocialSent> {
  const page = encodeURIComponent(login.accountId)
  // A picture post answers with the picture's ID and the ID of the post that carries it.
  const res = post.imageUrl
    ? await graph<{ id?: string; post_id?: string }>(`/${page}/photos`, { form: { url: post.imageUrl, caption: post.text, access_token: login.access } })
    : await graph<{ id?: string; post_id?: string }>(`/${page}/feed`, { form: { message: post.text, ...(post.link ? { link: post.link } : {}), access_token: login.access } })
  const id = res.post_id || res.id
  if (!id) throw new SocialError(SOCIAL_REFUSED, { detail: 'Facebook gave no post ID' })
  return { url: `https://www.facebook.com/${id}` }
}

/** How long Instagram is given to fetch and check the picture before the post is sent: 20 checks, 3 seconds apart. */
const INSTAGRAM_CHECKS = 20
/** How often the address of a post that is out is asked for, 3 seconds apart. */
const INSTAGRAM_ADDRESS_TRIES = 3

/**
 * A picture post on Instagram, in Instagram's two steps: hand over the picture and the caption (Instagram fetches
 * the picture from its public address, JPEG only), then publish it once Instagram says it is ready.
 * A picture our AI made is said to be so (`is_ai_generated`), and Instagram labels the post; a picture the person
 * uploaded is not.
 */
export async function publishInstagram(login: SocialLogin, post: SocialOut, wait = 3000): Promise<SocialSent> {
  if (!post.imageUrl) throw new SocialError(SOCIAL_NEEDS_PICTURE)
  const account = encodeURIComponent(login.accountId)
  const made = await graph<{ id?: string }>(`/${account}/media`, {
    form: { image_url: post.imageUrl, caption: post.text, ...(post.aiPicture ? { is_ai_generated: 'true' } : {}), access_token: login.access }
  })
  if (!made.id) throw new SocialError(SOCIAL_REFUSED, { detail: 'Instagram gave no container ID' })
  for (let checks = 0; checks < INSTAGRAM_CHECKS; checks++) {
    const state = await graph<{ status_code?: string; status?: string }>(`/${made.id}`, { query: { fields: 'status_code,status', access_token: login.access } })
    if (state.status_code === 'FINISHED' || state.status_code === 'PUBLISHED') break
    if (state.status_code === 'ERROR' || state.status_code === 'EXPIRED') throw new SocialError(SOCIAL_REFUSED, { detail: state.status ?? 'Instagram could not use the picture' })
    if (checks === INSTAGRAM_CHECKS - 1) throw new SocialError(SOCIAL_BUSY, { detail: 'Instagram was still working on the picture' })
    await pause(wait)
  }
  const sent = await graph<{ id?: string }>(`/${account}/media_publish`, { form: { creation_id: made.id, access_token: login.access } })
  if (!sent.id) throw new SocialError(SOCIAL_REFUSED, { detail: 'Instagram gave no post ID' })
  // The post is out. Its address is nice to have, so failing to read it must not look like a failed post. A fresh
  // post may not be readable for a few seconds, so the address is asked for up to three times. Only while Instagram
  // itself answers: a call that got no answer is not made again, or sending would take minutes.
  for (let tries = 0; tries < INSTAGRAM_ADDRESS_TRIES; tries++) {
    if (tries) await pause(wait)
    try {
      const { permalink } = await graph<{ permalink?: string }>(`/${sent.id}`, { query: { fields: 'permalink', access_token: login.access } })
      if (permalink) return { url: permalink }
    } catch (err) {
      if (!(err instanceof SocialError) || err.lapsed) break
    }
  }
  return { url: null }
}
