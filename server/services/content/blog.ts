// What every blog platform (WordPress, Shopify, SHOPLINE, Wix) shares: the article as it is handed over for
// publishing, the error whose message is shown to the person, and a careful way to call the platform.

/** Something the person can act on, such as a wrong key or a missing permission. Its message is shown as it is. */
export class BlogError extends Error {}

export interface BlogPost {
  title: string
  html: string
  /** The meta description, as plain text. */
  excerpt: string
  slug: string
  /** The language the article is written in, as we name it, e.g. "Traditional Chinese". */
  language: string
  /** The cover picture: its bytes (WordPress uploads them) and its public address (the others fetch it from there). */
  image: { data: Buffer; contentType: string; filename: string; alt: string; url: string } | null
}

/** The stored connection, opened, as each platform's publish function gets it. */
export interface BlogLogin {
  platform: BlogPlatform
  /** WordPress: the REST API root. The others: the shop's or site's address. */
  apiRoot: string
  username: string
  password: string
  settings: Record<string, unknown>
}

/**
 * An address a blog gave us, kept only when it is a web address. The blog is the customer's own server and what it
 * answers ends up as a link in the dashboard and the admin area, where a `javascript:` address would run.
 */
export function webLink(link: unknown): string | null {
  if (typeof link !== 'string') return null
  try {
    return ['http:', 'https:'].includes(new URL(link).protocol) ? link : null
  } catch {
    return null
  }
}

export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * One call to a blog platform. Only https, only public hosts, and redirects are refused so a key is never sent
 * on to another address. A network failure or timeout is thrown as it is (the caller says "could not reach").
 */
export async function blogFetch(service: string, url: string, init: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number } = {}): Promise<Response> {
  const u = new URL(url)
  if (u.protocol !== 'https:') throw new BlogError(phrase('The address must start with https://.'))
  if (!(await isPublicHost(u.hostname))) throw new BlogError(phrase('This address is not a public website.'))
  const res = await loggedFetch(service, url, {
    method: init.method ?? 'GET',
    body: init.body,
    redirect: 'manual',
    signal: AbortSignal.timeout(init.timeoutMs ?? 45_000),
    headers: { accept: 'application/json', ...(init.body ? { 'content-type': 'application/json' } : {}), ...init.headers }
  }, publicFetch)
  if (res.status >= 300 && res.status < 400) throw new BlogError(phrase('The platform sent us to another address, so we stopped. Check the address you entered.'))
  return res
}

/** The answer as JSON, or null when it is not JSON (an error page, an empty body). */
export const blogJson = async <T>(res: Response): Promise<T | null> => await res.json().catch(() => null) as T | null
