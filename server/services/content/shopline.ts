import { shoplineLocale } from '../../../shared/utils/blogPlatforms'
import { BlogError, blogFetch, blogJson, escapeHtml, type BlogLogin, type BlogPost } from './blog'

// Publishing to a SHOPLINE shop's blog through SHOPLINE Open API. This is the SHOPLINE that Hong Kong and Taiwan
// shops use (admin.shoplineapp.com). The other SHOPLINE (yourshop.myshopline.com) has a different API and is not
// covered here.
//
// How we sign in: the shop owner makes an access token in SHOPLINE Admin (Settings, Staff Settings, API Auth) and
// pastes it here. SHOPLINE has to switch on Open API for the shop first; the owner asks their SHOPLINE contact.
// Docs: https://open-api.docs.shoplineapp.com/docs/getting-started
//       https://open-api.docs.shoplineapp.com/reference/post_posts

const API = 'https://open.shopline.io/v1'

/** What is kept with the connection (see `settings` in site_connections). */
export interface ShoplineSettings { handle: string; shopUrl: string; locales: string[]; defaultLocale: string | null }

const clean = (text: string) => text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300)

/** SHOPLINE asks for a User-Agent on every call, and for it to be the shop's handle. */
function call(token: string, handle: string, path: string, body?: unknown): Promise<Response> {
  return blogFetch('shopline', `${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${token}`, 'user-agent': handle || 'PostingExpress' },
    body: body ? JSON.stringify(body) : undefined
  })
}

async function refuse(res: Response, fallback: string): Promise<never> {
  const json = await blogJson<{ message?: unknown; error?: unknown; code?: unknown }>(res)
  const said = clean([json?.message, json?.error].filter((v): v is string => typeof v === 'string').join(' '))
  if (res.status === 401) throw new BlogError(phrase('SHOPLINE turned down this access token. Make a new one in SHOPLINE Admin (Settings, Staff Settings, API Auth) and paste it again.'))
  if (res.status === 403) throw new BlogError(phrase('This access token is not allowed to manage blog posts. In SHOPLINE Admin, open Settings, Staff Settings, API Auth, tick the blog post permissions, and make a new token.'))
  if (res.status === 429) throw new BlogError(phrase('SHOPLINE is busy right now. Please try again in a minute.'))
  if (res.status === 503 || res.status === 504) throw new BlogError(phrase('SHOPLINE\'s blog service is not answering right now. Please try again in a few minutes.'))
  throw new BlogError(`${fallback}${said ? ` SHOPLINE said: ${said}` : ''}`)
}

interface TokenInfo { merchant?: { _id?: string; handle?: string; name?: string } }
interface Merchant { name?: string; handle?: string; custom_domain?: string; brand_home_url?: string; default_language_code?: string; supported_languages?: string[] }

/** Checks the token, that it can read the shop's blog, and reads the shop's name, address and languages. */
export async function connectShopline(token: string): Promise<{ shopName: string; settings: ShoplineSettings }> {
  const info = await call(token, '', '/token/info')
  if (!info.ok) await refuse(info, phrase('We could not sign in to SHOPLINE.'))
  const merchant = (await blogJson<TokenInfo>(info))?.merchant
  if (!merchant?.handle) throw new BlogError(phrase('SHOPLINE accepted the token but did not say which shop it belongs to. Make a new token and try again.'))
  const handle = merchant.handle

  const posts = await call(token, handle, '/posts?per_page=1')
  if (!posts.ok) await refuse(posts, phrase('We could not read your SHOPLINE blog.'))

  // The shop's address and languages. Not every token may read these; the post still goes out without them.
  let shop: Merchant = {}
  if (merchant._id) {
    const res = await call(token, handle, `/merchants/${encodeURIComponent(merchant._id)}`).catch(() => null)
    if (res?.ok) shop = await blogJson<Merchant>(res) ?? {}
  }
  const shopUrl = shop.custom_domain ? `https://${shop.custom_domain.replace(/^https?:\/\//, '')}` : shop.brand_home_url || `https://${handle}.shoplineapp.com`
  return {
    shopName: shop.name || merchant.name || handle,
    settings: {
      handle,
      shopUrl: shopUrl.replace(/\/+$/, ''),
      locales: Array.isArray(shop.supported_languages) ? shop.supported_languages.filter(l => typeof l === 'string') : [],
      defaultLocale: shop.default_language_code || null
    }
  }
}

interface Created { id?: string; link?: { url_link?: string } | null }

/**
 * Publishes the article on the shop's blog. Returns the post's address.
 * SHOPLINE's "create a post" has no cover picture field, so the picture is placed at the top of the article.
 */
export async function publishShopline(login: BlogLogin, post: BlogPost): Promise<string> {
  const s = login.settings as Partial<ShoplineSettings>
  const handle = s.handle ?? ''
  const locale = shoplineLocale(post.language, s.locales ?? [], s.defaultLocale)
  const picture = post.image ? `<p><img src="${escapeHtml(post.image.url)}" alt="${escapeHtml(post.image.alt)}"></p>` : ''
  const body = (withLink: boolean) => ({
    post: {
      status: 'publish',
      title_translations: { [locale]: post.title },
      content_translations: { [locale]: picture + post.html },
      ...(withLink && post.slug ? { link: { url_link: post.slug } } : {}),
      seo_metadatas: [
        { key: 'seo_title', value_translations: { [locale]: post.title } },
        ...(post.excerpt ? [{ key: 'seo_meta_description', value_translations: { [locale]: post.excerpt } }] : [])
      ]
    }
  })

  let res = await call(login.password, handle, '/posts', body(true))
  // 422 is also what SHOPLINE answers when another post or category already has this address: let it make its own.
  if (res.status === 422 && post.slug) res = await call(login.password, handle, '/posts', body(false))
  if (!res.ok) await refuse(res, phrase('We could not publish the post.'))
  const created = await blogJson<Created>(res)
  const shopUrl = (s.shopUrl || login.apiRoot).replace(/\/+$/, '')
  const slug = created?.link?.url_link
  // Without the post's own address, the blog's front page is where it can be found.
  return slug ? `${shopUrl}/blog/posts/${encodeURIComponent(slug)}` : `${shopUrl}/blog/posts`
}
