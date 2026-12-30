import { createHmac, timingSafeEqual } from 'node:crypto'
import { cafe24BoardUrl, cafe24PostUrl } from '../../../shared/utils/blogPlatforms'
import type { Cafe24Board } from '../../../shared/types/content'
import { BlogError, blogFetch, blogJson, escapeHtml, type BlogLogin, type BlogPost } from './blog'

// Publishing to a Cafe24 shop (Korea). A Cafe24 shop has no blog: an article becomes a post in one of the shop's
// boards (게시판), the one the owner chooses after connecting.
//
// How we sign in is different from the other platforms. There is no key the owner can paste: Cafe24 only works
// through an app of ours (made in Cafe24 Developers) that the owner approves on Cafe24's own screen. Cafe24 then
// hands us two keys for that shop:
//   - an access key, which does the work and lasts 2 hours
//   - a refresh key, which gets the next pair. It lasts 14 days, works once, and is replaced every time it is used.
// So the keys have to be renewed and saved again and again: that part is in server/services/connections.service.ts.
// This file only talks to Cafe24.
//
// Docs: https://developers.cafe24.com/docs/en/api/admin/#authentication  (signing in)
//       https://developers.cafe24.com/docs/en/api/admin/#boards-articles (posts)
//       The signature on our app's address is in the Cafe24 Developers guide, under "App URL" (HMAC check).

/** Our app at Cafe24 (NUXT_CAFE24_CLIENT_ID and NUXT_CAFE24_CLIENT_SECRET). */
export interface Cafe24App { clientId: string; clientSecret: string }

/** The two keys of one shop, and when each stops working. Sealed into `secret` in site_connections. */
export interface Cafe24Keys { access: string; accessExpires: string; refresh: string; refreshExpires: string }

/** What is kept with the connection (see `settings` in site_connections). `boardNo` is missing until a board is chosen. */
export interface Cafe24Settings { shopUrl: string; shopName: string; shopNo: number; boardNo?: number; boardName?: string; lapsed?: boolean }

/** The shop stopped accepting our keys (the app was removed, or 14 days went by): the owner has to approve again. */
export class Cafe24Lapsed extends BlogError {}

/** Reading boards to choose from and the shop's name and address, writing posts. Cafe24 has no "write" without "read". */
const SCOPES = 'mall.read_store,mall.read_community,mall.write_community'
/** The version of Cafe24's API this file was written against. Cafe24 keeps answering an old version the old way. */
const API_VERSION = '2026-12-01'
const ACCESS_LIFE = 2 * 3_600_000
const REFRESH_LIFE = 14 * 86_400_000

/**
 * What to do with a shop's saved keys before using them:
 * - `lapsed`: the refresh key has run out (or there are no keys), so only the owner approving again helps.
 * - `renew`: the access key has under 5 minutes left. With `keepAlive` (the daily job) also when the refresh key is
 *   over 7 days old, so a shop that publishes nothing for a while does not lose its connection after 14 days.
 * - `use`: the access key is good as it is.
 */
export function cafe24KeysDue(keys: Cafe24Keys | null, now: number, keepAlive = false): 'use' | 'renew' | 'lapsed' {
  const refreshLeft = Date.parse(keys?.refreshExpires ?? '') - now
  if (!keys?.refresh || !(refreshLeft > 0)) return 'lapsed'
  const accessLeft = Date.parse(keys.accessExpires) - now
  if (!keys.access || !(accessLeft >= 5 * 60_000)) return 'renew'
  return keepAlive && refreshLeft < REFRESH_LIFE - 7 * 86_400_000 ? 'renew' : 'use'
}

const clean = (text: string) => text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300)
const apiHost = (mall: string) => `https://${mall}.cafe24api.com`

/** Cafe24's screen where the shop's owner approves our app. It sends them back to `redirectUri` with a code. */
export function cafe24ApproveUrl(mall: string, app: Cafe24App, redirectUri: string, state: string): string {
  const q = new URLSearchParams({ response_type: 'code', client_id: app.clientId, state, redirect_uri: redirectUri, scope: SCOPES })
  return `${apiHost(mall)}/api/v2/oauth/authorize?${q}`
}

interface TokenAnswer { access_token?: string; refresh_token?: string; mall_id?: string; shop_no?: string | number; error?: unknown; error_description?: unknown }

/**
 * Swaps a code (right after approval) or a refresh key for a new pair of keys.
 * Throws Cafe24Lapsed when Cafe24 says the code or key is no longer good. Anything else (Cafe24 is down, our own
 * app's secret is wrong) is thrown as an ordinary error: the shop's keys may still be fine.
 */
async function keys(mall: string, app: Cafe24App, form: Record<string, string>): Promise<Cafe24Keys & { shopNo: number }> {
  const asked = Date.now()
  const res = await blogFetch('cafe24', `${apiHost(mall)}/api/v2/oauth/token`, {
    method: 'POST',
    // Well under the time the renewal is held for one caller (see cafe24Access), so two never overlap.
    timeoutMs: 15_000,
    headers: {
      authorization: `Basic ${Buffer.from(`${app.clientId}:${app.clientSecret}`).toString('base64')}`,
      'content-type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams(form).toString()
  })
  const json = await blogJson<TokenAnswer>(res)
  if (!res.ok || !json?.access_token || !json.refresh_token) {
    const code = typeof json?.error === 'string' ? json.error : ''
    const said = clean(typeof json?.error_description === 'string' ? json.error_description : '')
    // `status` and `said` travel with the error, so whoever reports it can say what Cafe24 answered.
    const told = { status: res.status, said: `${code} ${said}`.trim() }
    if (res.status === 400 && code === 'invalid_grant') {
      throw Object.assign(new Cafe24Lapsed(phrase('Cafe24 no longer accepts this connection. Connect Cafe24 again on the Integrations page.')), told)
    }
    throw Object.assign(new Error(`Cafe24 token ${res.status} ${code} ${said}`.trim()), told)
  }
  // The keys are only ever kept for the shop that was asked.
  if (json.mall_id && json.mall_id !== mall) throw new Error(`Cafe24 token for another shop (${json.mall_id}, asked ${mall})`)
  // Counted on our own clock from before the call, so a key is never thought to last longer than it does.
  // (Cafe24 also sends the two times, but without saying which time zone they are in.)
  return {
    access: json.access_token,
    accessExpires: new Date(asked + ACCESS_LIFE).toISOString(),
    refresh: json.refresh_token,
    refreshExpires: new Date(asked + REFRESH_LIFE).toISOString(),
    shopNo: Number(json.shop_no) || 1
  }
}

/** The first pair of keys, from the code Cafe24 sent the owner back with. The code works once, for one minute. */
export const cafe24FirstKeys = (mall: string, app: Cafe24App, code: string, redirectUri: string) =>
  keys(mall, app, { grant_type: 'authorization_code', code, redirect_uri: redirectUri })

/** The next pair of keys. The refresh key handed in stops working the moment Cafe24 answers: save the new pair at once. */
export async function cafe24NextKeys(mall: string, app: Cafe24App, refresh: string): Promise<Cafe24Keys> {
  const next = await keys(mall, app, { grant_type: 'refresh_token', refresh_token: refresh })
  return { access: next.access, accessExpires: next.accessExpires, refresh: next.refresh, refreshExpires: next.refreshExpires }
}

function call(mall: string, access: string, path: string, body?: unknown): Promise<Response> {
  return blogFetch('cafe24', `${apiHost(mall)}/api/v2/admin${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${access}`, 'x-cafe24-api-version': API_VERSION },
    body: body ? JSON.stringify(body) : undefined
  })
}

async function refuse(res: Response, fallback: string): Promise<never> {
  const json = await blogJson<{ error?: { message?: unknown } | string; error_description?: unknown }>(res)
  const message = typeof json?.error === 'object' ? json.error?.message : json?.error_description
  const said = clean(typeof message === 'string' ? message : typeof message === 'object' && message ? JSON.stringify(message) : '')
  // `status` and `said` travel with the error, so whoever reports it can say what Cafe24 answered.
  const fail = (text: string) => Object.assign(new BlogError(text), { status: res.status, said })
  if (res.status === 401) throw fail(phrase('Cafe24 turned down our connection to your shop. Connect Cafe24 again on the Integrations page.'))
  if (res.status === 403) throw fail(phrase('Our Cafe24 app is not allowed to do that in your shop. Connect Cafe24 again on the Integrations page and approve everything it asks for.'))
  if (res.status === 429) throw fail(phrase('Cafe24 is busy right now. Please try again in a minute.'))
  if (res.status === 503 || res.status === 504) throw fail(phrase('Cafe24 is not answering right now. Please try again in a few minutes.'))
  throw fail(`${fallback}${said ? ` Cafe24 said: ${said}` : ''}`)
}

interface Store { shop_name?: string; mall_id?: string; base_domain?: string; primary_domain?: string }

/** The shop's name and the address visitors use: its own domain when it has one, its cafe24.com address otherwise. */
export async function cafe24Shop(mall: string, access: string, shopNo: number): Promise<{ shopName: string; shopUrl: string }> {
  const res = await call(mall, access, `/store?shop_no=${shopNo}`)
  if (!res.ok) await refuse(res, phrase('We could not read your Cafe24 shop\'s details.'))
  const store = (await blogJson<{ store?: Store }>(res))?.store ?? {}
  const domain = [store.primary_domain, store.base_domain].map(d => (typeof d === 'string' ? d.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '') : ''))
    .find(d => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d))
  return { shopName: (store.shop_name ?? '').trim() || mall, shopUrl: `https://${domain ?? `${mall}.cafe24.com`}` }
}

interface BoardRow { board_no?: number; board_type?: number | string; board_name?: string; use_board?: string; use_display?: string; secret_only?: string }

/**
 * Cafe24's kinds of board that an article does not belong in: 5 is for products (reviews, product questions),
 * 7 is private questions to the shop, 11 is one-line notes.
 */
const NOT_FOR_ARTICLES = new Set([5, 7, 11])

/** The shop's boards an article can go in: switched on, shown in the shop, and open for everyone to read. */
export async function cafe24Boards(mall: string, access: string, shopNo: number): Promise<Cafe24Board[]> {
  const res = await call(mall, access, `/boards?shop_no=${shopNo}`)
  if (!res.ok) await refuse(res, phrase('We could not read your Cafe24 shop\'s boards.'))
  const rows = (await blogJson<{ boards?: BoardRow[] }>(res))?.boards
  return (Array.isArray(rows) ? rows : [])
    .filter(b => Number.isInteger(b.board_no) && b.use_board !== 'F' && b.use_display !== 'F' && b.secret_only !== 'T' && !NOT_FOR_ARTICLES.has(Number(b.board_type)))
    .map(b => ({ no: b.board_no!, name: (b.board_name ?? '').trim() || `#${b.board_no}` }))
}

/**
 * Cafe24 wants the writer's internet address with every post. The writer is our server, for the shop, and its address
 * changes from one call to the next, so the one every computer has for itself is given, as in Cafe24's own example.
 */
const WRITER_IP = '127.0.0.1'

interface CreatedPost { article_no?: number | string }

/** Cafe24's kind of board that lists its posts as pictures (갤러리). */
const GALLERY = 6
/** The only kinds of file a gallery board takes as a post's picture. */
const LIST_PICTURE = /\.(jpe?g|gif|png)$/i

/**
 * For a board that lists its posts as pictures: what it does with the file attached to a post. Null for any other board.
 * Such a board shows, for each post, the first file attached to it, and a blank square when there is none: a picture
 * inside the article is not used for the list. Cafe24 also shows the attached picture at the top of the post itself,
 * unless the board's "Display images" setting is off (`inPost`), so the article must not carry it a second time.
 * Not knowing (Cafe24 did not say) counts as any other board: the article is still published, as it is there.
 */
async function pictureBoard(mall: string, access: string, boardNo: number, shopNo: number): Promise<{ inPost: boolean } | null> {
  try {
    const res = await call(mall, access, `/boards/${boardNo}?shop_no=${shopNo}`)
    const board = res.ok ? (await blogJson<{ board?: BoardRow & { image_display?: string } }>(res))?.board : null
    return Number(board?.board_type) === GALLERY ? { inPost: board?.image_display !== 'F' } : null
  } catch {
    return null
  }
}

/**
 * Publishes the article as a post in the shop's chosen board. Returns the post's address. `login.password` is an
 * access key that still works (see getLogin).
 * A board post has no cover picture, description or address of its own choosing: the picture is placed at the top
 * of the article, and Cafe24 makes the address from the post's number. On a board that lists its posts as pictures,
 * the picture is attached to the post instead: that is what the list shows, and Cafe24 puts it at the top of the post.
 */
export async function publishCafe24(login: BlogLogin, post: BlogPost): Promise<string> {
  const s = login.settings as Partial<Cafe24Settings>
  const mall = login.username
  const boardNo = Number(s.boardNo)
  if (!Number.isInteger(boardNo) || boardNo < 1) throw new BlogError(phrase('Choose the Cafe24 board your articles go in first, on the Integrations page.'))
  const shopNo = Number(s.shopNo) || 1
  const picture = post.image ? `<p><img src="${escapeHtml(post.image.url)}" alt="${escapeHtml(post.image.alt)}"></p>` : ''
  // Only asked when there is a picture the board could take. Cafe24 fetches the file from our address and keeps its own copy.
  const gallery = post.image && LIST_PICTURE.test(post.image.filename) ? await pictureBoard(mall, login.password, boardNo, shopNo) : null
  const attached = gallery && post.image ? [{ name: post.image.filename, url: post.image.url }] : null

  const send = (files: { name: string; url: string }[] | null) => call(mall, login.password, `/boards/${boardNo}/articles`, {
    shop_no: shopNo,
    requests: [{
      // With the shop's own ID as the member, Cafe24 shows the shop's name as the writer.
      member_id: mall,
      writer: (s.shopName || mall).slice(0, 100),
      title: post.title.slice(0, 256),
      // Cafe24 puts an attached picture at the top of the post itself, so the article does not carry it again.
      content: (files && gallery?.inPost ? '' : picture) + post.html,
      client_ip: WRITER_IP,
      ...(files ? { attach_file_urls: files } : {})
    }]
  })
  let res = await send(attached)
  // Cafe24 would not take the post with the file (too large for the board, or it could not fetch it). Nothing was
  // made, so the article is sent once more without it, its picture inside it as on any other board: being published
  // matters more than its picture in the list.
  if (attached && (res.status === 400 || res.status === 422)) {
    console.warn('[cafe24] publish: the list picture was refused', res.status, clean(JSON.stringify(await blogJson(res) ?? '')))
    res = await send(null)
  }
  if (res.status === 404) throw new BlogError(phrase('Cafe24 could not find the board your articles go in. Choose the board again on the Integrations page.'))
  if (!res.ok) await refuse(res, phrase('We could not publish the post.'))
  const created = await blogJson<{ articles?: CreatedPost[]; article?: CreatedPost }>(res)
  const postNo = Number(created?.articles?.[0]?.article_no ?? created?.article?.article_no)
  const shopUrl = s.shopUrl || `https://${mall}.cafe24.com`
  // Without the post's own number, the board's page is where it can be found.
  return Number.isInteger(postNo) && postNo > 0 ? cafe24PostUrl(shopUrl, s.boardName, boardNo, postNo) : cafe24BoardUrl(shopUrl, s.boardName, boardNo)
}

/**
 * Whether the address Cafe24 opened our app with really came from Cafe24. `query` is everything after the "?",
 * exactly as it arrived. Cafe24 signs it (all of it but the `hmac` part, in the order sent) with our app's secret.
 */
export function cafe24Signed(query: string, app: Cafe24App): boolean {
  const parts = query.replace(/^\?/, '').split('&').filter(Boolean)
  const given = parts.find(p => p.startsWith('hmac='))?.slice(5)
  if (!given || !app.clientSecret) return false
  const made = createHmac('sha256', app.clientSecret).update(parts.filter(p => !p.startsWith('hmac=')).join('&')).digest()
  let sent: Buffer
  try { sent = Buffer.from(decodeURIComponent(given), 'base64') } catch { return false }
  return sent.length === made.length && timingSafeEqual(sent, made)
}
