import { splitHtmlBlocks, wixPageUrl } from '../../../shared/utils/blogPlatforms'
import { BlogError, blogFetch, blogJson, type BlogLogin, type BlogPost } from './blog'

// Publishing to a Wix site's blog through Wix's REST API.
//
// How we sign in: the site owner makes an API key in their Wix account (API Keys Manager) with permission for the
// site's blog and media, and pastes it here together with the site's ID. Every call carries both.
//
// Three things Wix does differently from the other platforms:
//   1. It does not take HTML. The article is first turned into Wix's own format ("Ricos") by Wix's converter,
//      which takes at most 30,000 characters per call, so a long article is converted in pieces and joined.
//   2. The cover picture is first copied into the site's Media Manager from its public address.
//   3. A post needs an author, who must be a member of the site. We post as the author of the site's latest post.
// Docs: https://dev.wix.com/docs/api-reference/business-solutions/blog/draft-posts/create-draft-post
//       https://dev.wix.com/docs/api-reference/assets/rich-content/ricos-documents/convert-to-ricos-document
//       https://dev.wix.com/docs/api-reference/assets/media/media-manager/files/import-file

const API = 'https://www.wixapis.com'
/** Wix's converter refuses more than this many characters in one call. */
const CONVERT_LIMIT = 30_000
/** Pieces are cut a little shorter than the limit. */
const CONVERT_PIECE = 28_000
/** What our articles can contain, in Wix's words. Lists, quotes and bold text need no plugin. */
const PLUGINS = ['HEADING', 'LINK', 'DIVIDER', 'TABLE', 'CODE_BLOCK']

/** What is kept with the connection (see `settings` in site_connections). */
export interface WixSettings { memberId: string | null }

interface WixKey { apiKey: string; siteId: string }
interface WixProblem { message?: string; details?: { applicationError?: { code?: string; description?: string } } }

const clean = (text: string) => text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300)

function call(key: WixKey, path: string, body?: unknown, timeoutMs?: number): Promise<Response> {
  return blogFetch('wix', `${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: key.apiKey, 'wix-site-id': key.siteId },
    body: body ? JSON.stringify(body) : undefined,
    timeoutMs
  })
}

async function refuse(res: Response, fallback: string): Promise<never> {
  const json = await blogJson<WixProblem>(res)
  const code = json?.details?.applicationError?.code ?? ''
  const said = clean(json?.details?.applicationError?.description || json?.message || '')
  if (code === 'BLOG_NOT_INSTALLED' || res.status === 428) throw new BlogError(phrase('This Wix site has no blog yet. Add Wix Blog to the site first, then try again.'))
  if (/post owner|owner information|member_?id/i.test(`${code} ${said}`)) {
    throw new BlogError(phrase('Wix needs to know which author to publish as. Write one post in your Wix blog yourself (a draft is enough), then try again.'))
  }
  if (res.status === 401) throw new BlogError(phrase('Wix turned down this API key. Copy the whole key again from the API Keys Manager in your Wix account.'))
  if (res.status === 403) throw new BlogError(phrase('This API key is not allowed to do that. In the API Keys Manager, give the key permission for your site\'s blog and media, then try again.'))
  if (res.status === 404) throw new BlogError(phrase('Wix could not find a site with this site ID. Copy it again from your site\'s dashboard address.'))
  if (res.status === 429) throw new BlogError(phrase('Wix is busy right now. Please try again in a minute.'))
  throw new BlogError(`${fallback}${said ? ` Wix said: ${said}` : ''}`)
}

/**
 * The author to publish as: whoever wrote the site's most recently edited draft, or else its newest published post.
 * Wix keeps the two in separate lists, and a post that has been published is no longer in the drafts list.
 * Null when the blog has no posts at all.
 */
async function latestAuthor(key: WixKey): Promise<string | null> {
  const drafts = await call(key, '/blog/v3/draft-posts?paging.limit=1')
  if (!drafts.ok) await refuse(drafts, phrase('We could not read your Wix blog.'))
  const fromDraft = (await blogJson<{ draftPosts?: { memberId?: string }[] }>(drafts))?.draftPosts?.[0]?.memberId
  if (fromDraft) return fromDraft
  // A key that may not read the published posts still connects.
  const posts = await call(key, '/blog/v3/posts?paging.limit=1&sort=PUBLISHED_DATE_DESC')
  return posts.ok ? (await blogJson<{ posts?: { memberId?: string }[] }>(posts))?.posts?.[0]?.memberId ?? null : null
}

/** Checks the key and the site ID, that the key can manage the blog, and finds the author to publish as. */
export async function connectWix(apiKey: string, siteId: string): Promise<{ authorName: string | null; settings: WixSettings }> {
  const key = { apiKey, siteId }
  const memberId = await latestAuthor(key)
  let authorName: string | null = null
  if (memberId) {
    // The name is only shown on the Integrations page ("publishing as ..."). A key without access to members still connects.
    const res = await call(key, `/members/v1/members/${encodeURIComponent(memberId)}?fieldsets=PUBLIC`).catch(() => null)
    if (res?.ok) authorName = (await blogJson<{ member?: { profile?: { nickname?: string } } }>(res))?.member?.profile?.nickname || null
  }
  return { authorName, settings: { memberId } }
}

interface RicosDocument { nodes?: unknown[]; metadata?: unknown; documentStyle?: unknown }

/** The article in Wix's own format. Long articles are converted piece by piece, in order, and joined. */
async function toRicos(key: WixKey, html: string): Promise<RicosDocument> {
  const pieces = splitHtmlBlocks(html, CONVERT_PIECE)
  if (pieces.some(p => p.length > CONVERT_LIMIT)) {
    throw new BlogError(phrase('One part of this article (a very long table, list or paragraph) is too long for Wix. Split it into smaller parts and publish again.'))
  }
  const documents: RicosDocument[] = []
  for (const piece of pieces) {
    const res = await call(key, '/ricos/v1/ricos-document/convert/to-ricos', { html: piece, options: { plugins: PLUGINS } })
    if (!res.ok) await refuse(res, phrase('Wix could not read the article\'s formatting.'))
    const document = (await blogJson<{ document?: RicosDocument }>(res))?.document
    if (!document?.nodes) throw new BlogError(phrase('Wix could not read the article\'s formatting.'))
    documents.push(document)
  }
  return { ...documents[0], nodes: documents.flatMap(d => d.nodes ?? []) }
}

/** Copies the cover picture into the site's Media Manager. Wix lets a file be used while it is still being processed. */
async function importCover(key: WixKey, image: NonNullable<BlogPost['image']>): Promise<string> {
  const res = await call(key, '/site-media/v1/files/import', { url: image.url, mediaType: 'IMAGE', displayName: image.filename, mimeType: image.contentType })
  if (!res.ok) await refuse(res, phrase('We could not add the picture to your Wix site.'))
  const id = (await blogJson<{ file?: { id?: string } }>(res))?.file?.id
  if (!id) throw new BlogError(phrase('We could not add the picture to your Wix site.'))
  return id
}

interface CreatedDraft { draftPost?: { id?: string; seoSlug?: string; url?: { base?: string; path?: string } } }

/** Publishes the article on the site's blog, with its picture as the cover. Returns the post's address. */
export async function publishWix(login: BlogLogin, post: BlogPost): Promise<string> {
  const key = { apiKey: login.password, siteId: login.username }
  const memberId = (login.settings as Partial<WixSettings>).memberId || await latestAuthor(key)
  const richContent = await toRicos(key, post.html)
  const cover = post.image ? await importCover(key, post.image) : null

  // Wix can take half a minute to answer this one.
  const res = await call(key, '/blog/v3/draft-posts', {
    draftPost: {
      title: post.title.slice(0, 200),
      ...(memberId ? { memberId } : {}),
      ...(post.excerpt ? { excerpt: post.excerpt.slice(0, 500) } : {}),
      ...(post.slug ? { seoSlug: post.slug.slice(0, 100) } : {}),
      richContent,
      ...(cover ? { media: { wixMedia: { image: { id: cover } }, displayed: true, custom: true, ...(post.image?.alt ? { altText: post.image.alt.slice(0, 1000) } : {}) } } : {})
    },
    publish: true,
    fieldsets: ['URL']
  }, 120_000)
  if (!res.ok) await refuse(res, phrase('We could not publish the post.'))
  const draft = (await blogJson<CreatedDraft>(res))?.draftPost
  const sent = wixPageUrl(draft?.url)
  // Wix's own blog pages live under /post/. Used only if Wix did not send the address, and only right when the
  // Wix site is on the website's own address, so it is noted in the log with what Wix did send.
  if (!sent) console.warn('[wix] publish: Wix sent no address for the post, so it was guessed.', JSON.stringify({ id: draft?.id ?? null, seoSlug: draft?.seoSlug ?? null, url: draft?.url ?? null }))
  return sent ?? `${login.apiRoot.replace(/\/+$/, '')}/post/${encodeURIComponent(draft?.seoSlug || post.slug)}`
}
