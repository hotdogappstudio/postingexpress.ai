import type { SocialApp } from './meta'
import { pause, SOCIAL_BUSY, SOCIAL_LAPSED, SOCIAL_NOT_ALLOWED, SOCIAL_REFUSED, socialCall, SocialError, type SocialLogin, type SocialOut, type SocialSent } from './net'

// Threads. It belongs to Meta but has its own app keys (NUXT_SOCIAL_THREADS_CLIENT_ID / _SECRET), its own approval
// screen and its own API.
//
// The key: the first one lasts an hour and is swapped at once for one that lasts 60 days. That one can be renewed
// for another 60 days any time after its first day, as long as it has not run out: the daily job does it
// (see keepSocialAlive). A key that ran out can only be replaced by the person connecting again.
//
// Docs: https://developers.facebook.com/docs/threads/get-started/get-access-tokens-and-permissions
//       https://developers.facebook.com/docs/threads/posts

const API = 'https://graph.threads.com'
const KEY_LIFE = 60 * 86_400_000

/** Threads' screen where the person approves our app. It sends them back to `redirectUri` with a code. */
export function threadsApproveUrl(app: SocialApp, redirectUri: string, state: string): string {
  const q = new URLSearchParams({ client_id: app.clientId, redirect_uri: redirectUri, scope: 'threads_basic,threads_content_publish', response_type: 'code', state })
  return `https://threads.com/oauth/authorize?${q}`
}

interface ThreadsFault { error?: { message?: string; code?: number; error_subcode?: number; error_user_msg?: string }; error_message?: string; error_type?: string }

/**
 * Threads does not find a post we have just handed over (its error 24, "media not found"). The post is there: it
 * takes Threads a few seconds to know about it everywhere. publishThreads waits and asks again.
 */
class NotThereYet extends SocialError {}

function refuse(status: number, body: ThreadsFault | null): never {
  const detail = body?.error?.error_user_msg || body?.error?.message || body?.error_message || ''
  const code = Number(body?.error?.code)
  if (code === 24 || body?.error?.error_subcode === 4279009) throw new NotThereYet(SOCIAL_BUSY, { detail, status })
  if (code === 190 || status === 401) throw new SocialError(SOCIAL_LAPSED, { lapsed: true, detail, status })
  if (code === 10 || (code >= 200 && code <= 299)) throw new SocialError(SOCIAL_NOT_ALLOWED, { lapsed: true, detail, status })
  if ([4, 17, 32, 613].includes(code) || status === 429 || status >= 500) throw new SocialError(SOCIAL_BUSY, { detail, status })
  throw new SocialError(SOCIAL_REFUSED, { detail, status })
}

async function threads<T>(path: string, init: { form?: Record<string, string>; query?: Record<string, string> } = {}): Promise<T> {
  const res = await socialCall<T & ThreadsFault>('threads', `${API}${path}${init.query ? `?${new URLSearchParams(init.query)}` : ''}`, init.form ? { form: init.form } : {})
  if (!res.ok || !res.body || res.body.error || res.body.error_message) refuse(res.status, res.body)
  return res.body
}

export interface ThreadsKeys { access: string; expires: string }

/**
 * The account's 60-day key, its ID and its name, from the code Threads sent the person back with.
 * The ID is read from the profile as text: in the key's own answer it is a number too long to be read exactly.
 */
export async function threadsFirstKeys(app: SocialApp, code: string, redirectUri: string): Promise<ThreadsKeys & { userId: string; username: string }> {
  const asked = Date.now()
  const short = await threads<{ access_token?: string }>('/oauth/access_token', {
    // Threads adds "#_" to the address it sends the person back to; it is not part of the code.
    form: { client_id: app.clientId, client_secret: app.clientSecret, grant_type: 'authorization_code', redirect_uri: redirectUri, code: code.replace(/#_$/, '') }
  })
  if (!short.access_token) throw new Error('Threads gave no key')
  const long = await threads<{ access_token?: string; expires_in?: number }>('/access_token', {
    query: { grant_type: 'th_exchange_token', client_secret: app.clientSecret, access_token: short.access_token }
  })
  if (!long.access_token) throw new Error('Threads gave no long-lived key')
  const me = await threads<{ id?: string; username?: string }>('/v1.0/me', { query: { fields: 'id,username', access_token: long.access_token } })
  if (!me.id) throw new Error('Threads gave no account ID')
  return { access: long.access_token, expires: expiry(asked, long.expires_in), userId: String(me.id), username: me.username ?? '' }
}

/** Counted on our own clock from before the call, so a key is never thought to last longer than it does. */
const expiry = (asked: number, seconds?: number) => new Date(asked + (Number(seconds) > 0 ? Number(seconds) * 1000 : KEY_LIFE)).toISOString()

/** The same key for another 60 days. Throws a SocialError marked `lapsed` when Threads no longer knows the key. */
export async function threadsNextKeys(access: string): Promise<ThreadsKeys> {
  const asked = Date.now()
  const next = await threads<{ access_token?: string; expires_in?: number }>('/refresh_access_token', { query: { grant_type: 'th_refresh_token', access_token: access } })
  if (!next.access_token) throw new Error('Threads gave no renewed key')
  return { access: next.access_token, expires: expiry(asked, next.expires_in) }
}

/** How long Threads is given to get a post ready (and to fetch its picture): 12 checks, 3 seconds apart. */
const READY_CHECKS = 12
/** How often publishing is tried again when Threads does not find the post yet: after 3, 6 and 9 seconds. */
const PUBLISH_RETRIES = 3
/** How often the address of a post that is out is asked for, 3 seconds apart. */
const ADDRESS_TRIES = 3

/**
 * A post on Threads, in Threads' two steps: hand the post over, then publish it. The article's cover goes out as
 * the post's picture, and the article's address stays in the words, where Threads makes it a link. A card under the
 * words (`link_attachment`) would show whatever picture the linked page names as its own, which is the website's
 * logo and not the cover when the post links to the home page, and Threads takes a card on a text post only. So the
 * card is kept for a post that has no cover.
 */
export async function publishThreads(login: SocialLogin, post: SocialOut, wait = 3000): Promise<SocialSent> {
  const account = encodeURIComponent(login.accountId)
  const picture = !!post.imageUrl
  const made = await threads<{ id?: string }>(`/v1.0/${account}/threads`, {
    form: {
      media_type: picture ? 'IMAGE' : 'TEXT', text: post.text, access_token: login.access,
      ...(picture ? { image_url: post.imageUrl! } : post.link ? { link_attachment: post.link } : {})
    }
  })
  if (!made.id) throw new SocialError(SOCIAL_REFUSED, { detail: 'Threads gave no container ID' })
  const readState = () => threads<{ status?: string; error_message?: string }>(`/v1.0/${made.id}`, { query: { fields: 'status,error_message', access_token: login.access } })
  // Threads asks us to wait until it says the post is ready: words are ready almost at once, a picture has to be
  // fetched and checked first. Publishing before that is refused. A post just handed over is sometimes not found
  // at all for a moment, so the first look waits a little, and "not found" counts as "not ready yet".
  await pause(wait)
  for (let checks = 0; checks < READY_CHECKS; checks++) {
    const last = checks === READY_CHECKS - 1
    let state: { status?: string; error_message?: string }
    try { state = await readState() } catch (err) {
      if (!(err instanceof NotThereYet) || last) throw err
      await pause(wait)
      continue
    }
    if (state.status === 'FINISHED' || state.status === 'PUBLISHED') break
    if (state.status === 'ERROR' || state.status === 'EXPIRED') throw new SocialError(SOCIAL_REFUSED, { detail: state.error_message || (picture ? 'Threads could not use the picture' : 'Threads could not use the post') })
    // Words with no state given: nothing to wait for.
    if (!picture && state.status !== 'IN_PROGRESS') break
    if (last) throw new SocialError(SOCIAL_BUSY, { detail: picture ? 'Threads was still working on the picture' : 'Threads was still working on the post' })
    await pause(wait)
  }
  // Publishing can also answer "not found" for a post Threads has just called ready. Sending the same post again is
  // safe: Threads never publishes one twice, it gives back the post that is already out.
  let sent: { id?: string } | undefined
  for (let tries = 0; !sent; tries++) {
    try {
      sent = await threads<{ id?: string }>(`/v1.0/${account}/threads_publish`, { form: { creation_id: made.id, access_token: login.access } })
    } catch (err) {
      if (!(err instanceof NotThereYet)) throw err
      if (tries === PUBLISH_RETRIES) {
        // Still not found. If it went out all the same, say so, so the person does not send it a second time.
        const state = await readState().catch(() => null)
        if (state?.status === 'PUBLISHED') return { url: null }
        throw err
      }
      await pause(wait * (tries + 1))
    }
  }
  if (!sent.id) throw new SocialError(SOCIAL_REFUSED, { detail: 'Threads gave no post ID' })
  // The post is out. Its address is nice to have, so failing to read it must not look like a failed post. A fresh
  // post is often "not found" for a few seconds, so the address is asked for up to three times. Only while Threads
  // itself answers: a call that got no answer is not made again, or sending would take minutes.
  for (let tries = 0; tries < ADDRESS_TRIES; tries++) {
    if (tries) await pause(wait)
    try {
      const { permalink } = await threads<{ permalink?: string }>(`/v1.0/${sent.id}`, { query: { fields: 'permalink', access_token: login.access } })
      if (permalink) return { url: permalink }
    } catch (err) {
      if (!(err instanceof SocialError) || err.lapsed) break
    }
  }
  return { url: null }
}
