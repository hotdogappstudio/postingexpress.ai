import type { H3Event } from 'h3'
import type { Workspace } from '../utils/workspace'
import { BLOG_PLATFORM_NAMES, blogPageOf, homeLinksToBlog, type BlogPageFacts } from '../../shared/utils/blogPlatforms'
import type { Cafe24Board } from '../../shared/types/content'
import { BlogError, type BlogLogin } from './content/blog'
import { cafe24Boards, cafe24FirstKeys, cafe24KeysDue, cafe24NextKeys, cafe24Shop, Cafe24Lapsed, type Cafe24App, type Cafe24Keys, type Cafe24Settings } from './content/cafe24'
import { connectShopify, type ShopifyBlog } from './content/shopify'
import { connectShopline } from './content/shopline'
import { connectWix } from './content/wix'
import { connectWordPress, wordpressBlogPage } from './content/wordpress'
import { siteByDomain } from './sites.service'

// Blog connections live in `site_connections`, readable only by the server. The password or key is stored sealed.
// What each column holds, per platform:
//   wordpress: api_root = the REST API root,        username = the WordPress user, secret = the application password
//   shopify:   api_root = https://x.myshopify.com,  username = the app's client ID, secret = the app's client secret
//   shopline:  api_root = the shop's address,       username = empty,               secret = the Open API access token
//   wix:       api_root = the website's address,    username = the Wix site ID,     secret = the API key
//   cafe24:    api_root = https://x.cafe24api.com,  username = the shop ID,         secret = the shop's two keys (see "Cafe24" below)
// `settings` holds the rest (which Shopify blog, which Wix author, the SHOPLINE shop's languages, which Cafe24 board).

interface ConnectionRow {
  site_id: string; platform: BlogPlatform; api_root: string; username: string | null; secret: string; account_name: string | null; created_at: string
  /** Missing on rows read before the `settings` column existed. */
  settings?: Record<string, unknown> | null
}

/** The address shown to the person: where their blog lives, not where its API is. */
function siteUrlOf(r: ConnectionRow): string {
  if (r.platform === 'wordpress') return r.api_root.replace(/\/(wp-json|\?rest_route=)$/, '')
  const shopUrl = r.settings?.shopUrl
  return typeof shopUrl === 'string' && shopUrl ? shopUrl : r.api_root
}

/** Cafe24 only: what the person still has to do before an article can be published (see BlogConnection.needs). */
function needsOf(r: ConnectionRow): BlogConnection['needs'] {
  if (r.platform !== 'cafe24') return undefined
  if (r.settings?.lapsed || cafe24KeysDue(openCafe24Keys(r.secret), Date.now()) === 'lapsed') return 'reconnect'
  return Number(r.settings?.boardNo) > 0 ? undefined : 'board'
}

function toConnection(r: ConnectionRow): BlogConnection {
  const needs = needsOf(r)
  return {
    platform: r.platform, siteUrl: siteUrlOf(r), accountName: r.account_name, createdAt: r.created_at,
    ...blogPageOf(r.platform, r.api_root, r.settings),
    ...(needs ? { needs } : {})
  }
}

export async function getConnection(siteId: string): Promise<BlogConnection | null> {
  const { data, error } = await useAdminSupabase().from('site_connections').select('*').eq('site_id', siteId).maybeSingle()
  if (error) dbError(error, 'load connection')
  return data ? toConnection(data as ConnectionRow) : null
}

/**
 * Whether the website's home page links to its blog, so visitors can reach the articles. `linked` is true, false,
 * or null when we cannot tell (the home page did not load, the shop is behind a password page, or the platform's
 * blog page is not known: see homeLinksToBlog for each platform's rule). `blogUrl` is the blog's own page when known.
 * Only ever reads the addresses saved with the connection, never one sent by the browser.
 */
export async function blogLinkedFromHome(siteId: string): Promise<{ linked: boolean | null; blogUrl: string | null }> {
  const { data, error } = await useAdminSupabase().from('site_connections').select('*').eq('site_id', siteId).maybeSingle()
  if (error) dbError(error, 'load connection')
  if (!data) return { linked: null, blogUrl: null }
  const r = data as ConnectionRow
  const homeUrl = `${siteUrlOf(r).replace(/\/+$/, '')}/`

  const [facts, home] = await Promise.all([
    // WordPress has no fixed blog address: the site is asked which page lists its posts.
    r.platform === 'wordpress'
      ? wordpressBlogPage({ apiRoot: r.api_root, username: r.username ?? '', password: openSecret(r.secret) })
      : Promise.resolve<BlogPageFacts>({ blogUrl: blogPageOf(r.platform, r.api_root, r.settings).blogUrl }),
    safeFetch(homeUrl, { timeoutMs: 8000 }).catch(() => null)
  ])
  // A WordPress home page that lists the posts is the blog itself.
  const blogUrl = facts.blogUrl ?? (facts.homeIsBlog ? homeUrl : null)
  if (facts.homeIsBlog) return { linked: true, blogUrl }
  if (!home || home.status !== 200 || /^\/password\/?$/.test(new URL(home.url).pathname)) return { linked: null, blogUrl }
  return { linked: homeLinksToBlog(r.platform, home.body, home.url, facts), blogUrl }
}

/**
 * The stored login, opened, for publishing. For Cafe24 the password is an access key that still works: it is renewed
 * here when needed, so this throws a BlogError (saying what to do) when the shop no longer accepts the connection.
 */
export async function getLogin(siteId: string): Promise<BlogLogin | null> {
  const { data, error } = await useAdminSupabase().from('site_connections').select('*').eq('site_id', siteId).maybeSingle()
  if (error) dbError(error, 'load connection')
  if (!data) return null
  const r = data as ConnectionRow
  if (r.platform === 'cafe24') {
    const { row, access } = await cafe24Access(siteId)
    return { platform: 'cafe24', apiRoot: row.api_root, username: row.username ?? '', password: access, settings: row.settings ?? {} }
  }
  return { platform: r.platform, apiRoot: r.api_root, username: r.username ?? '', password: openSecret(r.secret), settings: r.settings ?? {} }
}

/** Runs a platform's own check. What the person can fix is shown to them; anything else is a "could not reach". */
async function check<T>(platform: BlogPlatform, unreachable: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (err) {
    if (err instanceof BlogError) throw createError({ statusCode: 422, message: err.message })
    console.warn(`[${platform}] connect`, (err as Error).message)
    throw createError({ statusCode: 502, message: unreachable })
  }
}

interface NewConnection { platform: BlogPlatform; apiRoot: string; username: string | null; secret: string; accountName: string | null; settings?: Record<string, unknown> }

/** Saves a checked connection as the website's one blog (replacing any earlier one) and notes it in the activity log. */
async function saveConnection(event: H3Event, ws: Workspace, site: { id: string; domain: string }, c: NewConnection): Promise<BlogConnection> {
  const { data, error } = await useAdminSupabase(event).from('site_connections').upsert({
    site_id: site.id, user_id: ws.accountId, platform: c.platform, api_root: c.apiRoot,
    username: c.username, secret: sealSecret(c.secret), account_name: c.accountName, created_at: new Date().toISOString(),
    // WordPress has no settings, so it is saved the same way as before the `settings` column existed.
    ...(c.settings ? { settings: c.settings } : {})
  }).select('*').single()
  if (error) dbError(error, 'save connection')
  await logActivity(event, ws, 'blog.connect', `Connected ${BLOG_PLATFORM_NAMES[c.platform]} for ${site.domain}`)
  return toConnection(data as ConnectionRow)
}

export async function connectWordPressSite(event: H3Event, ws: Workspace, input: { domain: string; siteUrl: string; username: string; appPassword: string }): Promise<BlogConnection> {
  const site = await siteByDomain(event, ws.accountId, input.domain)
  const found = await check('wordpress', phrase('We could not reach your blog. Check the address and try again.'),
    () => connectWordPress(input.siteUrl, input.username, input.appPassword))
  return saveConnection(event, ws, site, { platform: 'wordpress', apiRoot: found.apiRoot, username: input.username, secret: input.appPassword, accountName: found.name })
}

/**
 * Connects a Shopify store's blog. A store with several blogs comes back with `blogs` and nothing saved; the
 * person picks one and sends the same form again with `blogId`.
 */
export async function connectShopifySite(event: H3Event, ws: Workspace, input: { domain: string; store: string; clientId: string; clientSecret: string; blogId?: string }): Promise<{ connection: BlogConnection | null; blogs?: ShopifyBlog[] }> {
  const site = await siteByDomain(event, ws.accountId, input.domain)
  const found = await check('shopify', phrase('We could not reach Shopify. Please try again in a minute.'),
    () => connectShopify(input.store, input.clientId, input.clientSecret, input.blogId))
  if (!found.ok) return { connection: null, blogs: found.blogs }
  return {
    connection: await saveConnection(event, ws, site, {
      platform: 'shopify', apiRoot: `https://${found.store}`, username: input.clientId, secret: input.clientSecret,
      accountName: found.shopName, settings: { ...found.settings }
    })
  }
}

export async function connectShoplineSite(event: H3Event, ws: Workspace, input: { domain: string; token: string }): Promise<BlogConnection> {
  const site = await siteByDomain(event, ws.accountId, input.domain)
  const found = await check('shopline', phrase('We could not reach SHOPLINE. Please try again in a minute.'), () => connectShopline(input.token))
  return saveConnection(event, ws, site, {
    platform: 'shopline', apiRoot: found.settings.shopUrl, username: null, secret: input.token, accountName: found.shopName, settings: { ...found.settings }
  })
}

export async function connectWixSite(event: H3Event, ws: Workspace, input: { domain: string; apiKey: string; siteId: string }): Promise<BlogConnection> {
  const site = await siteByDomain(event, ws.accountId, input.domain)
  const found = await check('wix', phrase('We could not reach Wix. Please try again in a minute.'), () => connectWix(input.apiKey, input.siteId))
  return saveConnection(event, ws, site, {
    platform: 'wix', apiRoot: `https://${site.domain}`, username: input.siteId, secret: input.apiKey, accountName: found.authorName, settings: { ...found.settings }
  })
}

export async function disconnectBlog(event: H3Event, ws: Workspace, domain: string): Promise<void> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const { error } = await useAdminSupabase(event).from('site_connections').delete().eq('site_id', site.id).eq('user_id', ws.accountId)
  if (error) dbError(error, 'remove connection')
  await logActivity(event, ws, 'blog.disconnect', `Disconnected the blog for ${site.domain}`)
}

// ---------- Cafe24 ----------
// A Cafe24 shop is not connected with a key the owner pastes: the owner approves our app on Cafe24's own screen
// (server/api/connections/cafe24/start and callback), and Cafe24 gives us two keys for the shop. They are kept, sealed,
// as JSON in `secret`: { access, accessExpires, refresh, refreshExpires }.
//   - The access key does the work and lasts 2 hours.
//   - The refresh key gets the next pair. It lasts 14 days, works ONCE, and every renewal replaces it.
// So three things must never go wrong:
//   1. Two requests must not renew at the same moment: the second would use a refresh key that is already spent, and
//      Cafe24 would cut the shop off. One renewal at a time per shop is kept with take_rate (the same counter the
//      rate limits use), and whoever has to wait reads the keys again once the first has saved them.
//   2. New keys are saved at once, before anything else is done with them.
//   3. A shop that publishes nothing for two weeks would lose its connection. The daily job
//      (server/tasks/blogs/keepAlive.ts) renews every shop whose refresh key is over a week old.
// When Cafe24 does refuse the refresh key (the owner removed our app, or the 14 days went by), `settings.lapsed` is set:
// the Integrations page then asks the owner to connect again, and nothing more is sent to Cafe24 until they do.

const CAFE24_LAPSED = phrase('Cafe24 no longer accepts this connection. Connect Cafe24 again on the Integrations page.')
const CAFE24_UNREACHABLE = phrase('We could not reach Cafe24. Please try again in a minute.')
/** How long one renewal keeps the others out. Longer than the renewal itself can take (see `keys` in content/cafe24.ts). */
const CAFE24_RENEW_SECONDS = 30

/** Our app at Cafe24, or null while its two keys are not set (NUXT_CAFE24_CLIENT_ID / NUXT_CAFE24_CLIENT_SECRET). */
export function cafe24App(event?: H3Event): Cafe24App | null {
  const c = useRuntimeConfig(event).cafe24 as Partial<Cafe24App> | undefined
  return c?.clientId && c.clientSecret ? { clientId: c.clientId, clientSecret: c.clientSecret } : null
}

/**
 * Whether this account may connect Cafe24: everyone once it is switched on (BLOG_PLATFORM_LIVE). Before that, only
 * the testing accounts (NUXT_UNLIMITED_EMAILS), because Cafe24 cannot be tried on a developer's machine.
 */
export const cafe24Allowed = async (event: H3Event, accountId: string): Promise<boolean> =>
  blogPlatformReady('cafe24') || await isUnlimitedAccount(accountId, event)

/**
 * The address Cafe24 sends the person back to after they approve. It has to be, letter for letter, the Redirect URI
 * on file at Cafe24 Developers: https://www.postingexpress.ai/api/connections/cafe24/callback
 */
export const cafe24RedirectUri = (event: H3Event): string =>
  `${getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin}/api/connections/cafe24/callback`

/** The ID of the Cafe24 shop a website is connected to, or '' when it is not connected to one. */
export async function cafe24MallOf(siteId: string): Promise<string> {
  const { data, error } = await useAdminSupabase().from('site_connections').select('username').eq('site_id', siteId).eq('platform', 'cafe24').maybeSingle()
  if (error) dbError(error, 'load connection')
  return cleanCafe24Mall((data as { username: string | null } | null)?.username ?? '')
}

function openCafe24Keys(sealed: string): Cafe24Keys | null {
  try {
    const keys = JSON.parse(openSecret(sealed)) as Partial<Cafe24Keys> | null
    return keys && typeof keys.refresh === 'string' && typeof keys.access === 'string'
      ? { access: keys.access, accessExpires: String(keys.accessExpires), refresh: keys.refresh, refreshExpires: String(keys.refreshExpires) }
      : null
  } catch {
    return null
  }
}

/** Notes that the shop stopped accepting our keys. Only on the keys that were refused: a fresh approval is left alone. */
async function markCafe24Lapsed(r: ConnectionRow): Promise<void> {
  const { error } = await useAdminSupabase().from('site_connections')
    .update({ settings: { ...r.settings, lapsed: true } }).eq('site_id', r.site_id).eq('secret', r.secret)
  if (error) console.warn('[cafe24] mark lapsed', error.message)
}

/**
 * Saves a renewed pair of keys. The old refresh key is already spent, so losing the new one would cut the shop off:
 * it is tried three times. Only ever written over the keys it was renewed from, never over a fresh approval.
 */
async function saveCafe24Keys(r: ConnectionRow, keys: Cafe24Keys): Promise<void> {
  const sealed = sealSecret(JSON.stringify(keys))
  let failure = ''
  for (let tries = 0; tries < 3; tries++) {
    const { error } = await useAdminSupabase().from('site_connections').update({ secret: sealed }).eq('site_id', r.site_id).eq('secret', r.secret)
    if (!error) return
    failure = error.message
    await new Promise(done => setTimeout(done, 400 * (tries + 1)))
  }
  console.error(`[cafe24] renewed keys NOT saved for site ${r.site_id}: the shop will have to be connected again.`, failure)
  throw new Error(`save Cafe24 keys: ${failure}`)
}

/**
 * An access key for the shop that still works, renewed first when it is due (see cafe24KeysDue). `keepAlive` is the
 * daily job: it also renews a refresh key that is getting old. Throws a BlogError when only the owner can fix it.
 */
async function cafe24Access(siteId: string, keepAlive = false): Promise<{ row: ConnectionRow; access: string; renewed: boolean }> {
  const db = useAdminSupabase()
  // About 20 seconds of waiting for someone else's renewal, at most.
  for (let tries = 0; tries < 14; tries++) {
    const { data, error } = await db.from('site_connections').select('*').eq('site_id', siteId).eq('platform', 'cafe24').maybeSingle()
    if (error) dbError(error, 'load connection')
    if (!data) throw new Cafe24Lapsed(CAFE24_LAPSED)
    const row = data as ConnectionRow
    const keys = openCafe24Keys(row.secret)
    const due = row.settings?.lapsed ? 'lapsed' : cafe24KeysDue(keys, Date.now(), keepAlive)
    if (due === 'lapsed' || !keys) {
      if (!row.settings?.lapsed) await markCafe24Lapsed(row)
      throw new Cafe24Lapsed(CAFE24_LAPSED)
    }
    if (due === 'use') return { row, access: keys.access, renewed: false }

    const app = cafe24App()
    if (!app) throw new Error('Cafe24 app keys are not set (NUXT_CAFE24_CLIENT_ID / NUXT_CAFE24_CLIENT_SECRET)')
    const { data: mine, error: turnError } = await db.rpc('take_rate', { p_key: `cafe24-renew:${siteId}`, p_limit: 1, p_seconds: CAFE24_RENEW_SECONDS })
    if (turnError) dbError(turnError, 'cafe24 renewal turn')
    if (!mine) {
      // Someone else is renewing right now: wait, then read what they saved.
      await new Promise(done => setTimeout(done, 1500))
      continue
    }
    let next: Cafe24Keys
    try {
      next = await cafe24NextKeys(row.username ?? '', app, keys.refresh)
    } catch (err) {
      if (err instanceof Cafe24Lapsed) await markCafe24Lapsed(row)
      throw err
    }
    await saveCafe24Keys(row, next)
    return { row, access: next.access, renewed: true }
  }
  throw new BlogError(phrase('Cafe24 is busy right now. Please try again in a minute.'))
}

/**
 * Saves a Cafe24 shop whose owner has just approved our app. `code` is what Cafe24 sent them back with.
 * A shop with one board that articles can go in is ready at once; otherwise the owner chooses the board next
 * (the connection says `needs: 'board'`).
 */
export async function connectCafe24Site(event: H3Event, ws: Workspace, input: { domain: string; mall: string; code: string; redirectUri: string }): Promise<BlogConnection> {
  const app = cafe24App(event)
  if (!app) throw createError({ statusCode: 503, message: 'Publishing to Cafe24 is not available yet.' })
  const site = await siteByDomain(event, ws.accountId, input.domain)
  // One step after the other, so a failure can say which step it was (`data.at`, e.g. "keys-401", "boards-403"):
  // the person is on a browser trip and only gets a short notice, and support needs to know where it stopped.
  let at = 'keys'
  let found: { keys: Awaited<ReturnType<typeof cafe24FirstKeys>>; shop: Awaited<ReturnType<typeof cafe24Shop>>; boards: Cafe24Board[] }
  try {
    const first = await cafe24FirstKeys(input.mall, app, input.code, input.redirectUri)
    at = 'shop'
    const shop = await cafe24Shop(input.mall, first.access, first.shopNo)
    at = 'boards'
    found = { keys: first, shop, boards: await cafe24Boards(input.mall, first.access, first.shopNo) }
  } catch (err) {
    const { status, said } = err as { status?: number; said?: string }
    if (status) at += `-${status}`
    console.warn('[cafe24] connect', at, (err as Error).message, said ? `Cafe24 said: ${said}` : '')
    const shown = err instanceof BlogError
    throw createError({ statusCode: shown ? 422 : 502, message: shown ? err.message : CAFE24_UNREACHABLE, data: { at } })
  }
  const { shopNo, ...keys } = found.keys
  // Approving the same shop again (after the connection lapsed) keeps the board that was chosen, when it is still there.
  const { data: before } = await useAdminSupabase(event).from('site_connections').select('platform, username, settings').eq('site_id', site.id).maybeSingle()
  const was = before as Pick<ConnectionRow, 'platform' | 'username' | 'settings'> | null
  const kept = was?.platform === 'cafe24' && was.username === input.mall ? found.boards.find(b => b.no === Number(was.settings?.boardNo)) : undefined
  const board = kept ?? (found.boards.length === 1 ? found.boards[0] : undefined)
  const settings: Cafe24Settings = {
    shopUrl: found.shop.shopUrl, shopName: found.shop.shopName, shopNo,
    ...(board ? { boardNo: board.no, boardName: board.name } : {})
  }
  return saveConnection(event, ws, site, {
    platform: 'cafe24', apiRoot: `https://${input.mall}.cafe24api.com`, username: input.mall, secret: JSON.stringify(keys),
    accountName: found.shop.shopName, settings: { ...settings }
  })
}

/** The connected Cafe24 shop's boards that articles can go in, and the connection they were read for. */
function cafe24BoardsFor(siteId: string): Promise<{ row: ConnectionRow; boards: Cafe24Board[] }> {
  return check('cafe24', CAFE24_UNREACHABLE, async () => {
    const { row, access } = await cafe24Access(siteId)
    return { row, boards: await cafe24Boards(row.username ?? '', access, Number(row.settings?.shopNo) || 1) }
  })
}

/** The boards the owner can choose from. */
export async function listCafe24Boards(event: H3Event, ws: Workspace, domain: string): Promise<Cafe24Board[]> {
  const site = await siteByDomain(event, ws.accountId, domain)
  return (await cafe24BoardsFor(site.id)).boards
}

/** Sets the board new articles are published in. The board is looked up in the shop again, never taken on trust. */
export async function chooseCafe24Board(event: H3Event, ws: Workspace, domain: string, boardNo: number): Promise<BlogConnection> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const { row, boards } = await cafe24BoardsFor(site.id)
  const board = boards.find(b => b.no === boardNo)
  if (!board) throw createError({ statusCode: 422, message: 'That board is no longer in your shop. Please choose again.' })
  const { data, error } = await useAdminSupabase(event).from('site_connections')
    .update({ settings: { ...row.settings, boardNo: board.no, boardName: board.name } })
    .eq('site_id', site.id).eq('user_id', ws.accountId).eq('platform', 'cafe24').select('*').single()
  if (error) dbError(error, 'save Cafe24 board')
  await logActivity(event, ws, 'blog.connect', `Chose the Cafe24 board "${board.name}" for ${site.domain}`)
  return toConnection(data as ConnectionRow)
}

/**
 * The daily job: renews every Cafe24 shop whose refresh key is over a week old, so a shop that has published
 * nothing for a while stays connected. One shop failing never stops the others.
 */
export async function keepCafe24Alive(): Promise<{ shops: number; renewed: number; lapsed: number; failed: number }> {
  const count = { shops: 0, renewed: 0, lapsed: 0, failed: 0 }
  if (!cafe24App()) return count
  const { data, error } = await useAdminSupabase().from('site_connections').select('site_id, settings').eq('platform', 'cafe24')
  if (error) dbError(error, 'load Cafe24 connections')
  for (const r of (data ?? []) as Pick<ConnectionRow, 'site_id' | 'settings'>[]) {
    if (r.settings?.lapsed) continue
    count.shops++
    try {
      if ((await cafe24Access(r.site_id, true)).renewed) count.renewed++
    } catch (err) {
      if (err instanceof Cafe24Lapsed) count.lapsed++
      else { count.failed++; console.warn('[cafe24] keep alive', r.site_id, (err as Error).message) }
    }
  }
  return count
}
