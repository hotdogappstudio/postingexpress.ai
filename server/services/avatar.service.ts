import type { User } from '@supabase/supabase-js'
import type { H3Event } from 'h3'

/**
 * The picture of the account a customer logs in with (Google, Facebook, LINE, Naver, LinkedIn), kept so the review
 * form can offer it as their profile picture and they do not have to upload one.
 *
 * Facebook, LINE, Naver and LinkedIn give the picture's address at login (see server/utils/social-login.ts), and it
 * is copied here in the background, after the person is already logged in: it never slows a login down and can
 * never stop one. Google's address is in the login's own details, and is copied the first time the form asks.
 *
 * The copy is private: one file per person in the `account-avatars` bucket, which nobody can read but the server.
 * It only becomes public when the customer uses it in a review, as a small copy made in their own browser.
 */

const MAX_BYTES = 2 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

// Only the picture servers of the logins we offer are ever asked for a picture.
const HOSTS = [/(^|\.)googleusercontent\.com$/, /(^|\.)fbcdn\.net$/, /(^|\.)fbsbx\.com$/, /^graph\.facebook\.com$/, /(^|\.)line-scdn\.net$/, /(^|\.)pstatic\.net$/, /(^|\.)licdn\.com$/]
// The grey "no picture" drawing some of them hand out instead of nothing.
const PLACEHOLDER = /\/static\/pwe\/|img_profile\.png|default-user|\/silhouette/i

export interface SocialPhoto { bytes: Uint8Array; type: string }

async function fetchPicture(url: string): Promise<SocialPhoto | null> {
  let current = url
  for (let hop = 0; hop < 4; hop++) {
    let u: URL
    try {
      u = new URL(current)
    } catch {
      return null
    }
    const host = u.hostname.toLowerCase()
    if (u.protocol !== 'https:' || u.port || PLACEHOLDER.test(u.pathname) || !HOSTS.some(h => h.test(host)) || !(await isPublicHost(host))) return null

    const res = await publicFetch(current, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { accept: 'image/webp,image/jpeg,image/png,image/gif' } })
    const location = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel()
      current = new URL(location, current).toString()
      continue
    }
    const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase()
    if (!res.ok || !res.body || !TYPES.includes(type)) {
      await res.body?.cancel()
      return null
    }
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_BYTES) { await reader.cancel(); return null }
      chunks.push(value)
    }
    const bytes = new Uint8Array(Buffer.concat(chunks))
    return looksLikeFile(type, bytes) ? { bytes, type } : null
  }
  return null
}

/**
 * Copies the picture at `url` as this person's account picture, and hands it back. Null when there is none to copy.
 * Whatever goes wrong, this only answers null: a login must never fail because of a picture.
 */
export async function rememberSocialPhoto(event: H3Event, userId: string, url: string | null | undefined): Promise<SocialPhoto | null> {
  try {
    if (!url || !isSupabaseConfigured(event)) return null
    const picture = await fetchPicture(url)
    if (!picture) return null
    const { error } = await useAdminSupabase(event).storage.from(ACCOUNT_AVATARS_BUCKET)
      .upload(userId, picture.bytes, { contentType: picture.type, upsert: true })
    if (error) throw new Error(error.message)
    return picture
  } catch (err) {
    console.warn('[avatar] copy account picture:', (err as Error).message)
    return null
  }
}

/** The address of a Google account's picture, from the details Google gave when the person logged in. */
export function googlePhotoUrl(user: User): string | null {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>
  const url = [meta.avatar_url, meta.picture].find((v): v is string => typeof v === 'string' && v.startsWith('https://'))
  // Google hands out a tiny copy by default ("=s96-c"); the same address gives a larger one when asked.
  return url ? url.replace(/=s\d+(-c)?$/, '=s320-c') : null
}

/** True when the review form can offer this person the picture of their account. */
export async function hasSocialPhoto(event: H3Event, user: User): Promise<boolean> {
  if (googlePhotoUrl(user)) return true
  const { data, error } = await useAdminSupabase(event).storage.from(ACCOUNT_AVATARS_BUCKET).info(user.id)
  return !error && !!data
}

/** This person's account picture, or null when we have none. */
export async function socialPhoto(event: H3Event, user: User): Promise<SocialPhoto | null> {
  const { data } = await useAdminSupabase(event).storage.from(ACCOUNT_AVATARS_BUCKET).download(user.id)
  if (data && data.size > 0 && TYPES.includes(data.type)) return { bytes: new Uint8Array(await data.arrayBuffer()), type: data.type }
  return rememberSocialPhoto(event, user.id, googlePhotoUrl(user))
}
