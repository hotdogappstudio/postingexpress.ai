import { shopifyCanWriteBlog } from '../../../shared/utils/blogPlatforms'
import { BlogError, blogFetch, blogJson, escapeHtml, type BlogLogin, type BlogPost } from './blog'

// Publishing to a Shopify store's blog through the GraphQL Admin API.
//
// How we sign in: the store owner creates their own app in the Shopify Dev Dashboard, gives it the `write_content`
// permission and installs it on their store. They paste the app's client ID and client secret here. We swap those
// for a token that lasts 24 hours each time we need one ("client credentials grant"), so no token is ever stored.
// Shopify only allows this when the app and the store belong to the same Shopify organization.
// Docs: https://shopify.dev/docs/apps/build/authentication-authorization/client-credentials-grant
//       https://shopify.dev/docs/api/admin-graphql/latest/mutations/articleCreate

/** Shopify keeps each API version for at least a year. Move this forward before 2026-10 is retired. */
const API_VERSION = '2026-10'

export interface ShopifyBlog { id: string; title: string; handle: string }
/** What is kept with the connection (see `settings` in site_connections). */
export interface ShopifySettings { blogId: string; blogHandle: string; blogTitle: string; shopUrl: string; author: string }

const clean = (text: string) => text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300)

/** Swaps the app's client ID and secret for a 24-hour token. Returns the token and the permissions it carries. */
async function shopifyToken(store: string, clientId: string, clientSecret: string): Promise<{ token: string; scope: string }> {
  const res = await blogFetch('shopify', `https://${store}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret }).toString()
  })
  const text = await res.text().catch(() => '')
  if (res.ok) {
    let json: { access_token?: string; scope?: string } | null = null
    try { json = JSON.parse(text) } catch { /* not JSON: handled below */ }
    if (json?.access_token) return { token: json.access_token, scope: json.scope ?? '' }
    throw new BlogError(phrase('Shopify did not give us access. Check that the app is installed on your store.'))
  }
  if (res.status === 404) throw new BlogError(`We could not find a Shopify store at ${store}. Check the address.`)
  if (/shop_not_permitted/i.test(text)) {
    throw new BlogError(phrase('Shopify did not let this app sign in to this store. The app has to be created in the same Shopify organization that owns the store, and be installed on it.'))
  }
  if (/invalid_client|application_cannot_be_found|invalid.*client/i.test(text) || res.status === 401) {
    throw new BlogError(phrase('Shopify turned down this client ID and client secret. Copy both again from your app\'s Settings page in the Dev Dashboard.'))
  }
  throw new BlogError(`We could not sign in to Shopify. Check that the app is installed on your store.${clean(text) ? ` Shopify said: ${clean(text)}` : ''}`)
}

interface GqlError { message?: string; extensions?: { code?: string } }

async function gql<T>(store: string, token: string, query: string, variables?: Record<string, unknown>): Promise<T> {
  const res = await blogFetch('shopify', `https://${store}/admin/api/${API_VERSION}/graphql.json`, {
    method: 'POST', headers: { 'x-shopify-access-token': token }, body: JSON.stringify({ query, variables })
  })
  const json = await blogJson<{ data?: T; errors?: GqlError[] | string }>(res)
  const errors = Array.isArray(json?.errors) ? json.errors : json?.errors ? [{ message: String(json.errors) }] : []
  if (errors.some(e => e.extensions?.code === 'ACCESS_DENIED' || /access denied/i.test(e.message ?? ''))) {
    throw new BlogError(phrase('This Shopify app is not allowed to manage blog posts. Add the write_content permission to the app, release the new version, approve it on your store, then try again.'))
  }
  if (res.status === 401 || res.status === 403) throw new BlogError(phrase('Shopify no longer accepts this connection. Disconnect the blog and connect Shopify again.'))
  if (res.status === 402 || res.status === 423) throw new BlogError(phrase('This Shopify store is paused or locked, so nothing can be published to it right now.'))
  if (res.status === 429 || errors.some(e => e.extensions?.code === 'THROTTLED')) throw new BlogError(phrase('Shopify is busy right now. Please try again in a minute.'))
  if (!res.ok || errors.length || !json?.data) {
    const said = clean(errors.map(e => e.message ?? '').filter(Boolean).join(' '))
    throw new BlogError(`Shopify could not do that.${said ? ` Shopify said: ${said}` : ''}`)
  }
  return json.data
}

export type ShopifyConnect =
  | { ok: true; store: string; shopName: string; settings: ShopifySettings }
  /** The store has several blogs and none was chosen yet. */
  | { ok: false; blogs: ShopifyBlog[] }

/** Signs in, checks the app may write blog posts, and finds the blog to post in. `store` is "name.myshopify.com". */
export async function connectShopify(store: string, clientId: string, clientSecret: string, blogId?: string): Promise<ShopifyConnect> {
  const { token, scope } = await shopifyToken(store, clientId, clientSecret)
  if (!shopifyCanWriteBlog(scope)) {
    throw new BlogError(phrase('This Shopify app is not allowed to manage blog posts yet. Add the write_content permission to the app, release the new version, approve it on your store, then connect again.'))
  }
  const data = await gql<{ shop: { name: string; primaryDomain?: { url?: string } | null }; blogs: { nodes: ShopifyBlog[] } }>(
    store, token, '{ shop { name primaryDomain { url } } blogs(first: 50) { nodes { id title handle } } }'
  )
  const blogs = data.blogs.nodes
  if (!blogs.length) throw new BlogError(phrase('This store has no blog yet. Add one in Shopify (Content, then Blog posts, then Manage blogs) and connect again.'))
  const blog = blogId ? blogs.find(b => b.id === blogId) : blogs.length === 1 ? blogs[0] : undefined
  if (blogId && !blog) throw new BlogError(phrase('That blog is no longer in your store. Please choose again.'))
  if (!blog) return { ok: false, blogs }
  return {
    ok: true, store, shopName: data.shop.name,
    settings: {
      blogId: blog.id, blogHandle: blog.handle, blogTitle: blog.title,
      shopUrl: (data.shop.primaryDomain?.url || `https://${store}`).replace(/\/+$/, ''),
      author: data.shop.name
    }
  }
}

interface UserError { code?: string; field?: string[] | null; message?: string }
interface Created { articleCreate: { article: { id: string; handle: string; blog?: { handle?: string } | null } | null; userErrors: UserError[] } }

const CREATE = `mutation CreateArticle($article: ArticleCreateInput!) {
  articleCreate(article: $article) {
    article { id handle blog { handle } }
    userErrors { code field message }
  }
}`

/** Publishes the article in the connected blog, with its picture as the featured image. Returns the post's address. */
export async function publishShopify(login: BlogLogin, post: BlogPost): Promise<string> {
  const store = new URL(login.apiRoot).host
  const s = login.settings as Partial<ShopifySettings>
  if (!s.blogId) throw new BlogError(phrase('This Shopify connection is missing its blog. Disconnect the blog and connect Shopify again.'))
  const { token } = await shopifyToken(store, login.username, login.password)

  const article = (withHandle: boolean) => ({
    blogId: s.blogId,
    title: post.title,
    author: { name: s.author || 'Blog' },
    body: post.html,
    ...(post.excerpt ? { summary: `<p>${escapeHtml(post.excerpt)}</p>` } : {}),
    ...(withHandle && post.slug ? { handle: post.slug } : {}),
    isPublished: true,
    // Shopify fetches the picture from this public address and keeps its own copy.
    ...(post.image ? { image: { url: post.image.url, altText: post.image.alt } } : {})
  })

  let result = (await gql<Created>(store, token, CREATE, { article: article(true) })).articleCreate
  // Another article already has this address: let Shopify make one from the title instead.
  if (!result.article && post.slug && result.userErrors.some(e => e.field?.includes('handle') || /handle/i.test(e.message ?? ''))) {
    result = (await gql<Created>(store, token, CREATE, { article: article(false) })).articleCreate
  }
  if (!result.article) {
    const said = clean(result.userErrors.map(e => e.message ?? '').filter(Boolean).join(' '))
    throw new BlogError(`We could not publish the post.${said ? ` Shopify said: ${said}` : ''}`)
  }
  const shopUrl = (s.shopUrl || `https://${store}`).replace(/\/+$/, '')
  return `${shopUrl}/blogs/${result.article.blog?.handle || s.blogHandle}/${result.article.handle}`
}
