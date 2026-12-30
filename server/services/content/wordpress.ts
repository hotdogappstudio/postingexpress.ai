// Publishing to a self-hosted WordPress site through its built-in REST API, signed in with an
// application password (Users → Profile → Application Passwords). WordPress.com sites need OAuth instead.

import { BlogError, webLink } from './blog'

export class WordPressError extends BlogError {}

export interface WordPressLogin { apiRoot: string; username: string; password: string }

/** `root` is either https://site/wp-json or https://site/?rest_route= (sites without pretty links). */
const wpUrl = (root: string, path: string, query?: Record<string, string>) =>
  `${root}${path}${query ? (root.includes('?') ? '&' : '?') + new URLSearchParams(query).toString() : ''}`

const authHeader = (l: Pick<WordPressLogin, 'username' | 'password'>) => `Basic ${Buffer.from(`${l.username}:${l.password}`).toString('base64')}`

/** Every call goes to a public https address, and redirects are refused so credentials never follow them elsewhere. */
async function wpFetch(url: string, init: { method?: string; headers?: Record<string, string>; body?: BodyInit } = {}): Promise<Response> {
  const u = new URL(url)
  if (u.protocol !== 'https:') throw new WordPressError(phrase('Your blog must use a secure https:// address.'))
  if (!(await isPublicHost(u.hostname))) throw new WordPressError(phrase('This address is not a public website.'))
  const res = await publicFetch(url, {
    method: init.method ?? 'GET',
    body: init.body,
    redirect: 'manual',
    signal: AbortSignal.timeout(45_000),
    headers: { 'user-agent': CRAWLER_UA, accept: 'application/json', ...init.headers }
  })
  if (res.status >= 300 && res.status < 400) {
    const to = res.headers.get('location')
    throw new WordPressError(to ? `Your blog sends visitors to ${new URL(to, url).origin}. Connect with that address instead.` : phrase('Your blog redirected us somewhere else.'))
  }
  return res
}

async function wpError(res: Response, fallback: string): Promise<never> {
  const body = await res.json().catch(() => null) as { message?: string; code?: string } | null
  if (res.status === 401) throw new WordPressError(phrase('WordPress turned down this username and application password. Check both and try again.'))
  if (res.status === 403) throw new WordPressError(body?.message ? `WordPress said: ${body.message.replace(/<[^>]+>/g, '')}` : phrase('This WordPress user is not allowed to do that.'))
  throw new WordPressError(body?.message ? `${fallback} WordPress said: ${body.message.replace(/<[^>]+>/g, '')}` : fallback)
}

/** Finds the API, checks the login and that the user may publish posts. Returns the API root and the user's name. */
export async function connectWordPress(siteUrl: string, username: string, password: string): Promise<{ apiRoot: string; name: string }> {
  const base = siteUrl.replace(/\/+$/, '')
  for (const root of [`${base}/wp-json`, `${base}/?rest_route=`]) {
    const res = await wpFetch(wpUrl(root, '/wp/v2/users/me', { context: 'edit' }), { headers: { authorization: authHeader({ username, password }) } })
    if (res.status === 404) continue
    if (!res.ok) await wpError(res, phrase('We could not sign in to WordPress.'))
    const me = await res.json().catch(() => null) as { id?: number; name?: string; capabilities?: Record<string, boolean> } | null
    if (!me?.id) continue
    if (me.capabilities && !me.capabilities.publish_posts) {
      throw new WordPressError(phrase('This WordPress user cannot publish posts. Use an Author, Editor or Administrator account.'))
    }
    return { apiRoot: root, name: me.name || username }
  }
  throw new WordPressError(phrase('We could not find WordPress at this address. Check it is your WordPress site and that its REST API is not switched off.'))
}

/** What WordPress says about where the site's posts are listed. See BlogPageFacts in shared/utils/blogPlatforms.ts. */
export interface WordPressBlogPage {
  /** The home page itself lists the posts. Null when WordPress would not say (only an Administrator may ask). */
  homeIsBlog: boolean | null
  /** The page chosen to list the posts (Settings, Reading, Posts page), when the home page is a fixed page. */
  blogUrl: string | null
  /** The home page is a fixed page and no page was chosen to list the posts. */
  noBlogPage: boolean
  /** Where the latest posts are. */
  postUrls: string[]
}

/**
 * Asks WordPress where visitors find the posts, for the "is your blog in your menu?" check. Nothing here is
 * required: whatever WordPress will not answer is left unknown, and this never throws.
 */
export async function wordpressBlogPage(login: WordPressLogin): Promise<WordPressBlogPage> {
  const found: WordPressBlogPage = { homeIsBlog: null, blogUrl: null, noBlogPage: false, postUrls: [] }
  const ask = async <T>(path: string, query?: Record<string, string>): Promise<T | null> => {
    try {
      const res = await wpFetch(wpUrl(login.apiRoot, path, query), { headers: { authorization: authHeader(login) } })
      return res.ok ? await res.json() as T : null
    } catch {
      return null
    }
  }

  const settings = await ask<{ show_on_front?: string; page_for_posts?: number }>('/wp/v2/settings')
  if (settings?.show_on_front === 'posts') return { ...found, homeIsBlog: true }
  if (settings?.show_on_front === 'page') {
    found.homeIsBlog = false
    const id = Number(settings.page_for_posts) || 0
    const page = id > 0 ? await ask<{ link?: string }>(`/wp/v2/pages/${id}`, { _fields: 'link' }) : null
    if (webLink(page?.link)) found.blogUrl = webLink(page?.link)
    else if (id <= 0) found.noBlogPage = true
  }
  const posts = await ask<{ link?: string }[]>('/wp/v2/posts', { per_page: '5', _fields: 'link' })
  if (Array.isArray(posts)) found.postUrls = posts.map(p => webLink(p?.link)).filter((l): l is string => !!l)
  return found
}

export interface WordPressPost {
  title: string
  html: string
  excerpt: string
  slug: string
  image: { data: Buffer; contentType: string; filename: string; alt: string } | null
}

/** Uploads the picture, then publishes the post with it as the featured image. Returns the post's address. */
export async function publishWordPress(login: WordPressLogin, post: WordPressPost): Promise<string> {
  const authorization = authHeader(login)
  let featured: number | undefined
  if (post.image) {
    const media = await wpFetch(wpUrl(login.apiRoot, '/wp/v2/media'), {
      method: 'POST',
      headers: { authorization, 'content-type': post.image.contentType, 'content-disposition': `attachment; filename="${post.image.filename}"` },
      body: new Uint8Array(post.image.data)
    })
    if (!media.ok) await wpError(media, phrase('We could not upload the picture.'))
    featured = (await media.json() as { id: number }).id
    // The description is a nice-to-have; the post still goes out without it.
    await wpFetch(wpUrl(login.apiRoot, `/wp/v2/media/${featured}`), {
      method: 'POST', headers: { authorization, 'content-type': 'application/json' }, body: JSON.stringify({ alt_text: post.image.alt })
    }).catch(() => null)
  }
  const res = await wpFetch(wpUrl(login.apiRoot, '/wp/v2/posts'), {
    method: 'POST',
    headers: { authorization, 'content-type': 'application/json' },
    body: JSON.stringify({ title: post.title, content: post.html, excerpt: post.excerpt, slug: post.slug, status: 'publish', ...(featured ? { featured_media: featured } : {}) })
  })
  if (!res.ok) await wpError(res, phrase('We could not publish the post.'))
  const created = await res.json() as { link?: string }
  const link = webLink(created.link)
  if (!link) throw new WordPressError(phrase('WordPress published the post but did not tell us its address.'))
  return link
}
