// What every social network's file shares: the post as it is handed over, the error whose message is shown to the
// person, and one careful way to call a network. The files next to this one (meta.ts, threads.ts, linkedin.ts, x.ts,
// telegram.ts, googleBusiness.ts) only talk to their network; who may post what and when is in publish.service.ts.

/**
 * Something the person can act on. `message` is one of our own sentences in English with {network} in it: the
 * page and the server put the network's name in and translate it. `detail` is what the network itself answered.
 * `lapsed`: the network no longer accepts the connection, so the person has to connect again.
 * `outOfCredit`: X has no credit left on our account (X only): nothing the person did, and nothing they can fix.
 */
export class SocialError extends Error {
  lapsed: boolean
  outOfCredit: boolean
  detail: string
  status?: number
  constructor(message: string, opts: { lapsed?: boolean; outOfCredit?: boolean; detail?: string; status?: number } = {}) {
    super(message)
    this.lapsed = !!opts.lapsed
    this.outOfCredit = !!opts.outOfCredit
    this.detail = (opts.detail ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)
    this.status = opts.status
  }
}

export const SOCIAL_LAPSED = phrase('{network} no longer accepts this connection. Connect {network} again in the Social tab.')
export const SOCIAL_NOT_ALLOWED = phrase('{network} does not let our app do this. Connect {network} again in the Social tab and approve everything it asks for.')
export const SOCIAL_BUSY = phrase('{network} is busy right now. Please try again in a few minutes.')
export const SOCIAL_REFUSED = phrase('{network} did not accept this post.')
export const SOCIAL_UNREACHABLE = phrase('We could not reach {network}. Please try again in a few minutes.')
export const SOCIAL_NEEDS_PICTURE = phrase('{network} takes no post without a picture. Give the article a cover picture first.')

/** A post as a network's file gets it. */
export interface SocialOut {
  /** The whole post: the words, the link (where the network shows one) and the hashtags. */
  text: string
  /** The article's address, for the networks that have their own place for it. */
  link: string | null
  /** The article's cover as a JPEG at a public address. */
  imageUrl: string | null
  /** The picture was made by our AI, not uploaded by the person. Instagram is told, so it can label the post. */
  aiPicture?: boolean
  /** The article's title and description, for the networks that show the link as a card. */
  title: string
  description: string
  /** The language the post is written in, as we name it, e.g. "Traditional Chinese". */
  language: string
}

/**
 * Whether a post's picture is one the person uploaded themselves, so it is not called AI-made.
 * `picture` is the post's picture in storage: the article's cover itself, or the JPEG made from it, which sits in
 * the same folder under the name `social-<the cover's name>.jpg` (see socialImage in posts.service.ts).
 * `uploads` are the article's uploaded pictures (`articles.image_uploads`).
 */
export function isOwnPicture(picture: string | null, uploads: string[] | null | undefined): boolean {
  if (!picture) return false
  const parts = (path: string) => { const at = path.lastIndexOf('/'); return { folder: path.slice(0, at + 1), name: path.slice(at + 1).replace(/\.[^.]+$/, '') } }
  const mine = parts(picture)
  return (uploads ?? []).some((upload) => {
    if (upload === picture) return true
    const theirs = parts(upload)
    return theirs.folder === mine.folder && mine.name === `social-${theirs.name}`
  })
}

/** The connected account, opened, as a network's file gets it. */
export interface SocialLogin {
  /** The network's own ID of the account (see social_accounts.account_id). */
  accountId: string
  /** The key that does the work. Empty for Telegram and Google, which post with keys of our own. */
  access: string
  settings: Record<string, unknown>
}

/** Where the post is on the network. Null when the network gives no address for it. */
export interface SocialSent { url: string | null }

export interface SocialAnswer<T> { status: number; ok: boolean; body: T | null; headers: Headers }

interface CallInit {
  method?: 'GET' | 'POST' | 'PUT'
  headers?: Record<string, string>
  /** Sent as a form (application/x-www-form-urlencoded). */
  form?: Record<string, string>
  /** Sent as JSON. */
  json?: unknown
  /** Sent as they are (a picture). */
  bytes?: { data: Uint8Array; contentType: string }
  timeoutMs?: number
  /** Telegram only: its key is part of the address, so the call is never written to the debug log. */
  quiet?: boolean
}

/**
 * One call to a social network. Only https, and a redirect is refused so a key is never sent on to another address.
 * The answer is read as JSON when it is JSON; a network failure or a timeout is thrown as it is.
 */
export async function socialCall<T>(service: string, url: string, init: CallInit = {}): Promise<SocialAnswer<T>> {
  if (!url.startsWith('https://')) throw new Error(`${service}: not an https address`)
  const body = init.form ? new URLSearchParams(init.form).toString() : init.json !== undefined ? JSON.stringify(init.json) : init.bytes?.data
  const request: RequestInit = {
    method: init.method ?? (body ? 'POST' : 'GET'),
    redirect: 'manual',
    signal: AbortSignal.timeout(init.timeoutMs ?? 30_000),
    headers: {
      accept: 'application/json',
      ...(init.form ? { 'content-type': 'application/x-www-form-urlencoded' } : init.json !== undefined ? { 'content-type': 'application/json' } : init.bytes ? { 'content-type': init.bytes.contentType } : {}),
      ...init.headers
    },
    body: body as BodyInit | undefined
  }
  const res = init.quiet ? await fetch(url, request) : await loggedFetch(service, url, request)
  if (res.status >= 300 && res.status < 400) throw new Error(`${service}: sent us to another address`)
  const text = await res.text().catch(() => '')
  let parsed: T | null = null
  try { parsed = text ? JSON.parse(text) as T : null } catch { /* not JSON: the status says what happened */ }
  return { status: res.status, ok: res.ok, body: parsed, headers: res.headers }
}

/** A short wait between two checks of something a network is still working on. */
export const pause = (ms: number) => new Promise<void>(done => setTimeout(done, ms))
