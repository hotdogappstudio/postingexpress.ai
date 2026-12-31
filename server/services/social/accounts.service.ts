import type { H3Event } from 'h3'
import type { Workspace } from '../../utils/workspace'
import type { MetaPageChoice, SocialAccount, SocialNetworkState } from '../../../shared/types/social'
import { BUSINESS_PROFILE_LIVE } from '../../../shared/utils/localProfile'
import { cleanTelegramChannel, PUBLISH_NETWORK_IDS, SOCIAL_TAB_LIVE, socialNetwork, socialNetworkReady, type PublishNetworkId } from '../../../shared/utils/socialNetworks'
import { accessToken, BUSINESS_SCOPE, GoogleAccessError, hasScope, loadConnection } from '../google.service'
import { siteByDomain } from '../sites.service'
import { linkedinFirstKeys, linkedinNextKeys, type LinkedinKeys } from './linkedin'
import { metaGranted, metaPages, metaUserKey, type MetaPage, type SocialApp } from './meta'
import { SOCIAL_BUSY, SOCIAL_LAPSED, SOCIAL_UNREACHABLE, SocialError, type SocialLogin } from './net'
import { telegramBot, telegramChannel } from './telegram'
import { threadsFirstKeys, threadsNextKeys } from './threads'
import { xFirstKeys, xNextKeys, type XKeys } from './x'

// The accounts a website is connected to, so we can post for it. They live in `social_accounts`, readable only by
// the server; every key is stored sealed. What each network keeps is written out in the migration
// (supabase/migrations/20270202000200_social.sql).
//
// Four networks are connected by a browser trip to the network's own screen (server/api/social/[network]/start and
// callback): `meta` (Facebook and Instagram together), `threads`, `linkedin` and `x`. Telegram is connected by
// typing the channel's name, Google Business Profile by using the business chosen in the Local tab.

export interface AccountRow {
  id: string; site_id: string; user_id: string; network: PublishNetworkId; account_id: string; account_name: string | null
  secret: string; expires_at: string | null; settings: Record<string, unknown> | null; lapsed: boolean; created_at: string; updated_at: string
}

/** The networks with an approval screen of their own, as they are named in the address of the trip. */
export const SOCIAL_TRIPS = ['meta', 'threads', 'linkedin', 'x'] as const
export type SocialTrip = typeof SOCIAL_TRIPS[number]
export const isSocialTrip = (v: unknown): v is SocialTrip => typeof v === 'string' && (SOCIAL_TRIPS as readonly string[]).includes(v)
/** Which trip connects a network. Null: it is connected without one. */
export const tripOf = (network: PublishNetworkId): SocialTrip | null =>
  network === 'facebook' || network === 'instagram' ? 'meta' : network === 'threads' || network === 'linkedin' || network === 'x' ? network : null

// ---------- Who may use what ----------

/**
 * Whether this account may use the Social tab: everyone once it is open (SOCIAL_TAB_LIVE). Before that, a
 * developer's own machine and the testing accounts (NUXT_UNLIMITED_EMAILS), because the networks only send people
 * back to the live website, and the accounts the owner tries new tabs on (server/utils/earlyTabs.ts).
 */
export const socialAllowed = async (event: H3Event, accountId: string): Promise<boolean> =>
  SOCIAL_TAB_LIVE || !!import.meta.dev || await isUnlimitedAccount(accountId, event) || await isEarlyTabsAccount(accountId, event)

/** Stops a request for the Social tab from an account that may not use it yet. */
export async function requireSocial(event: H3Event, ws: Workspace): Promise<void> {
  // `code` tells the Social tab to show "coming soon" instead of an error.
  if (!(await socialAllowed(event, ws.accountId))) throw createError({ statusCode: 404, message: 'Social posts are not available yet.', data: { code: 'social-off' } })
}

/**
 * Whether this account may connect a network and publish through it: everyone once the network is switched on
 * (SOCIAL_NETWORK_LIVE); before that the testing accounts, and the accounts the owner tries new tabs on
 * (server/utils/earlyTabs.ts). Google Business Profile also waits for Google's approval of our app, for everyone
 * (BUSINESS_PROFILE_LIVE).
 */
export async function socialPublishAllowed(network: PublishNetworkId, accountId: string, event?: H3Event): Promise<boolean> {
  if (network === 'google_business' && !BUSINESS_PROFILE_LIVE) return false
  return socialNetworkReady(network) || await isUnlimitedAccount(accountId, event) || await isEarlyTabsAccount(accountId, event)
}

// ---------- Our own keys ----------

interface SocialConfig { meta?: Partial<SocialApp>; threads?: Partial<SocialApp>; linkedin?: Partial<SocialApp>; x?: Partial<SocialApp>; telegramBotToken?: string }
const config = (event?: H3Event) => (useRuntimeConfig(event).social ?? {}) as SocialConfig

/** Our app at a network, or null while its two keys are not set (NUXT_SOCIAL_<NETWORK>_CLIENT_ID / _CLIENT_SECRET). */
export function socialApp(trip: SocialTrip, event?: H3Event): SocialApp | null {
  const app = config(event)[trip]
  if (!app?.clientId || !app.clientSecret) return null
  const configId = trip === 'meta' ? String(app.configId ?? '').trim() : ''
  return { clientId: app.clientId, clientSecret: app.clientSecret, ...(configId ? { configId } : {}) }
}

/** Our Telegram bot's key (NUXT_SOCIAL_TELEGRAM_BOT_TOKEN), or '' while it is not set. */
export const telegramToken = (event?: H3Event): string => String(config(event).telegramBotToken ?? '').trim()

let botCache: { token: string; id: number; username: string } | null = null
/** Our Telegram bot's ID and name. Asked from Telegram once, then remembered. Null: no key, or Telegram refused it. */
export async function ourTelegramBot(event?: H3Event): Promise<{ token: string; id: number; username: string } | null> {
  const token = telegramToken(event)
  if (!token) return null
  if (botCache?.token === token) return botCache
  try {
    const bot = await telegramBot(token)
    if (bot) botCache = { token, ...bot }
    return bot ? botCache : null
  } catch (err) {
    console.warn('[social] telegram bot', (err as Error).message)
    return null
  }
}

/** Whether our side of a network is set up, so a person can connect it. */
function configured(network: PublishNetworkId, event?: H3Event): boolean {
  const trip = tripOf(network)
  if (trip) return !!socialApp(trip, event)
  if (network === 'telegram') return !!telegramToken(event)
  return BUSINESS_PROFILE_LIVE
}

/**
 * The address a network sends the person back to after they approve. It has to be, letter for letter, the one on
 * file with the network: https://www.postingexpress.ai/api/social/<meta|threads|linkedin|x>/callback
 */
export const socialRedirectUri = (event: H3Event, trip: SocialTrip): string =>
  `${getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin}/api/social/${trip}/callback`

// ---------- Reading ----------

const isPending = (r: AccountRow) => r.settings?.pending === true
const ranOut = (r: AccountRow) => !!r.expires_at && r.network !== 'x' && Date.parse(r.expires_at) <= Date.now() && !openKeys(r).refresh

function toAccount(r: AccountRow): SocialAccount {
  const needs = isPending(r) ? 'page' : r.lapsed || ranOut(r) ? 'reconnect' : undefined
  return { network: r.network, name: r.account_name, connectedAt: r.created_at, ...(needs ? { needs } : {}) }
}

export async function accountRows(siteId: string): Promise<AccountRow[]> {
  const { data, error } = await useAdminSupabase().from('social_accounts').select('*').eq('site_id', siteId)
  if (error) dbError(error, 'load social accounts')
  return (data ?? []) as AccountRow[]
}

export async function accountRow(siteId: string, network: PublishNetworkId): Promise<AccountRow | null> {
  const { data, error } = await useAdminSupabase().from('social_accounts').select('*').eq('site_id', siteId).eq('network', network).maybeSingle()
  if (error) dbError(error, 'load social account')
  return (data as AccountRow | null) ?? null
}

/** An account that can be posted through right now: connected, a Page chosen, and still accepted by the network. */
export const accountUsable = (r: AccountRow | null | undefined): r is AccountRow => !!r && !isPending(r) && !r.lapsed && !ranOut(r)

/** The seven networks we can publish to, as the Social tab shows them for this account and website. */
export async function networkStates(event: H3Event, ws: Workspace, siteId: string): Promise<SocialNetworkState[]> {
  const rows = await accountRows(siteId)
  return Promise.all(PUBLISH_NETWORK_IDS.map(async (id): Promise<SocialNetworkState> => {
    const row = rows.find(r => r.network === id)
    return { id, open: await socialPublishAllowed(id, ws.accountId, event), configured: configured(id, event), account: row ? toAccount(row) : null }
  }))
}

// ---------- Saving and removing ----------

interface NewAccount { network: PublishNetworkId; accountId: string; name: string | null; secret: string; expires?: string | null; settings?: Record<string, unknown> }

async function saveAccount(event: H3Event, ws: Workspace, site: { id: string; domain: string }, a: NewAccount, log = true): Promise<void> {
  const now = new Date().toISOString()
  const { error } = await useAdminSupabase(event).from('social_accounts').upsert({
    site_id: site.id, user_id: ws.accountId, network: a.network, account_id: a.accountId, account_name: a.name,
    secret: a.secret ? sealSecret(a.secret) : '', expires_at: a.expires ?? null, settings: a.settings ?? {}, lapsed: false,
    created_at: now, updated_at: now
  }, { onConflict: 'site_id,network' })
  if (error) dbError(error, 'save social account')
  if (log) await logActivity(event, ws, 'social.connect', `Connected ${socialNetwork(a.network).name}${a.name ? ` (${a.name})` : ''} for ${site.domain}`)
}

export async function disconnectSocial(event: H3Event, ws: Workspace, domain: string, network: PublishNetworkId): Promise<void> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  const { error } = await db.from('social_accounts').delete().eq('site_id', site.id).eq('user_id', ws.accountId).eq('network', network)
  if (error) dbError(error, 'remove social account')
  // What was waiting to go out through it goes back to a draft: nothing is sent through an account that is gone.
  const { error: postsError } = await db.from('social_posts').update({ status: 'draft', scheduled_for: null, updated_at: new Date().toISOString() })
    .eq('site_id', site.id).eq('network', network).eq('status', 'scheduled')
  if (postsError) console.warn('[social] unschedule', postsError.message)
  await logActivity(event, ws, 'social.disconnect', `Disconnected ${socialNetwork(network).name} for ${site.domain}`)
}

/** Notes that the network stopped accepting the connection. Only on the keys that were refused: a fresh approval is left alone. */
export async function markLapsed(r: AccountRow): Promise<void> {
  const { error } = await useAdminSupabase().from('social_accounts').update({ lapsed: true, updated_at: new Date().toISOString() }).eq('id', r.id).eq('secret', r.secret)
  if (error) console.warn('[social] mark lapsed', error.message)
}

// ---------- Connecting: the four trips ----------

/** What the trip back ended as. `page`: the Facebook account manages several Pages, and one has to be chosen next. */
export type TripResult = 'connected' | 'page' | 'no-page'

async function savePage(event: H3Event, ws: Workspace, site: { id: string; domain: string }, page: MetaPage): Promise<void> {
  await saveAccount(event, ws, site, { network: 'facebook', accountId: page.id, name: page.name, secret: page.access })
  if (page.instagram) {
    await saveAccount(event, ws, site, {
      network: 'instagram', accountId: page.instagram.id, name: page.instagram.username ? `@${page.instagram.username}` : page.name,
      secret: page.access, settings: { username: page.instagram.username, pageId: page.id }
    })
  } else {
    // The Instagram account that came with an earlier Page does not belong to this one.
    await useAdminSupabase(event).from('social_accounts').delete().eq('site_id', site.id).eq('network', 'instagram')
  }
}

/**
 * Saves what the person has just approved on a network's screen. `code` is what the network sent them back with.
 * Throws with `data.at` naming the step that failed, as the Cafe24 connection does, so support can tell where a
 * trip stopped.
 */
export async function connectTrip(event: H3Event, ws: Workspace, trip: SocialTrip, input: { domain: string; code: string; redirectUri: string; verifier?: string }): Promise<TripResult> {
  const app = socialApp(trip, event)
  if (!app) throw createError({ statusCode: 503, message: 'This network cannot be connected yet.' })
  const site = await siteByDomain(event, ws.accountId, input.domain)
  let at = 'keys'
  try {
    if (trip === 'meta') {
      const userKey = await metaUserKey(app, input.code, input.redirectUri)
      at = 'pages'
      const pages = await metaPages(userKey)
      at = 'save'
      if (!pages.length) {
        // Why there is none is only known to Meta: what was allowed goes into the log, for support to read.
        const allowed = await metaGranted(userKey).catch(() => null)
        console.warn('[social] meta gave no Page.', allowed ? `Allowed: ${allowed.granted.join(', ') || 'nothing'}. Declined: ${allowed.declined.join(', ') || 'nothing'}.` : 'What was allowed could not be read.')
        return 'no-page'
      }
      if (pages.length === 1) { await savePage(event, ws, site, pages[0]!); return 'connected' }
      // Several Pages: the person's own key is kept until they choose one, then replaced by that Page's key.
      await saveAccount(event, ws, site, { network: 'facebook', accountId: 'pending', name: null, secret: userKey, settings: { pending: true } }, false)
      return 'page'
    }
    if (trip === 'threads') {
      const found = await threadsFirstKeys(app, input.code, input.redirectUri)
      at = 'save'
      await saveAccount(event, ws, site, {
        network: 'threads', accountId: found.userId, name: found.username ? `@${found.username}` : null,
        secret: JSON.stringify({ access: found.access }), expires: found.expires, settings: { username: found.username }
      })
      return 'connected'
    }
    if (trip === 'linkedin') {
      const found = await linkedinFirstKeys(app, input.code, input.redirectUri)
      at = 'save'
      await saveAccount(event, ws, site, {
        network: 'linkedin', accountId: found.userId, name: found.name || null,
        secret: JSON.stringify({ access: found.access, ...(found.refresh ? { refresh: found.refresh } : {}) }), expires: found.expires
      })
      return 'connected'
    }
    const found = await xFirstKeys(app, input.code, input.redirectUri, input.verifier ?? '')
    at = 'save'
    await saveAccount(event, ws, site, {
      network: 'x', accountId: found.userId, name: found.username ? `@${found.username}` : found.name || null,
      secret: JSON.stringify({ access: found.access, refresh: found.refresh }), expires: found.expires, settings: { username: found.username }
    })
    return 'connected'
  } catch (err) {
    const e = err as { statusCode?: number; status?: number; detail?: string; message?: string }
    // An error of our own (saving failed) already says what it is.
    if (e.statusCode) throw Object.assign(err as object, { data: { at } })
    if (e.status) at += `-${e.status}`
    console.warn('[social] connect', trip, at, e.message, e.detail ? `The network said: ${e.detail}` : '')
    throw createError({ statusCode: 502, message: 'We could not finish connecting. Please try again.', data: { at } })
  }
}

// ---------- Connecting: choosing the Facebook Page ----------

async function pendingPages(event: H3Event, ws: Workspace, domain: string): Promise<{ site: { id: string; domain: string }; pages: MetaPage[] }> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const row = await accountRow(site.id, 'facebook')
  if (!row || !isPending(row)) throw createError({ statusCode: 409, message: 'Connect Facebook again to choose a Page.' })
  try {
    return { site, pages: await metaPages(openSecret(row.secret)) }
  } catch (err) {
    if (err instanceof SocialError && err.lapsed) throw createError({ statusCode: 409, message: 'Connect Facebook again to choose a Page.' })
    console.warn('[social] meta pages', (err as Error).message)
    throw sayError(502, SOCIAL_UNREACHABLE, { network: 'Facebook' })
  }
}

/** The Pages the person can choose from, after approving with a Facebook account that manages several. */
export async function listMetaPages(event: H3Event, ws: Workspace, domain: string): Promise<MetaPageChoice[]> {
  const { pages } = await pendingPages(event, ws, domain)
  return pages.map(p => ({ id: p.id, name: p.name, instagram: p.instagram ? (p.instagram.username ? `@${p.instagram.username}` : p.name) : null }))
}

/** Sets the Page posts go to. The Page is looked up at Facebook again, never taken on trust. */
export async function chooseMetaPage(event: H3Event, ws: Workspace, domain: string, pageId: string): Promise<void> {
  const { site, pages } = await pendingPages(event, ws, domain)
  const page = pages.find(p => p.id === pageId)
  if (!page) throw createError({ statusCode: 422, message: 'That Page is no longer in your Facebook account. Please choose again.' })
  await savePage(event, ws, site, page)
}

// ---------- Connecting: Telegram and Google Business Profile ----------

export async function connectTelegram(event: H3Event, ws: Workspace, domain: string, typed: string): Promise<void> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const bot = await ourTelegramBot(event)
  if (!bot) throw createError({ statusCode: 503, message: 'This network cannot be connected yet.' })
  const channel = cleanTelegramChannel(typed)
  if (!channel) throw createError({ statusCode: 422, message: 'Enter the name of your Telegram channel, like @mychannel.' })
  let found: Awaited<ReturnType<typeof telegramChannel>>
  try {
    found = await telegramChannel(bot.token, bot.id, channel)
  } catch (err) {
    if (err instanceof SocialError) throw sayError(422, err.message, { network: 'Telegram', bot: bot.username })
    console.warn('[social] telegram connect', (err as Error).message)
    throw sayError(502, SOCIAL_UNREACHABLE, { network: 'Telegram' })
  }
  await saveAccount(event, ws, site, {
    network: 'telegram', accountId: found.chatId, name: found.username ? `@${found.username}` : found.title, secret: '',
    settings: { username: found.username, title: found.title }
  })
}

/** Uses the business chosen in the Local tab. Nothing is asked from Google here: the first post shows whether it works. */
export async function connectGoogleBusiness(event: H3Event, ws: Workspace, domain: string): Promise<void> {
  if (!BUSINESS_PROFILE_LIVE) throw createError({ statusCode: 404, message: 'Google Business Profile is not available yet.' })
  const site = await siteByDomain(event, ws.accountId, domain)
  const connection = await loadConnection(event, ws.accountId)
  if (!connection || !hasScope(connection.scope, BUSINESS_SCOPE)) throw createError({ statusCode: 409, message: 'Connect Google Business Profile on the Integrations page first.' })
  const { data, error } = await useAdminSupabase(event).from('site_business_locations').select('account, location, title').eq('site_id', site.id).maybeSingle()
  if (error) dbError(error, 'load business location')
  if (!data) throw createError({ statusCode: 409, message: 'Choose your business in the Local tab first.' })
  await saveAccount(event, ws, site, { network: 'google_business', accountId: `${data.account}/${data.location}`, name: (data.title as string | null) ?? null, secret: '' })
}

// ---------- Keys that run out ----------

interface StoredKeys { access: string; refresh?: string }

function openKeys(r: AccountRow): StoredKeys {
  if (!r.secret) return { access: '' }
  try {
    const plain = openSecret(r.secret)
    if (r.network === 'facebook' || r.network === 'instagram') return { access: plain }
    const keys = JSON.parse(plain) as Partial<StoredKeys> | null
    return { access: typeof keys?.access === 'string' ? keys.access : '', ...(typeof keys?.refresh === 'string' && keys.refresh ? { refresh: keys.refresh } : {}) }
  } catch {
    return { access: '' }
  }
}

/**
 * Saves a renewed key. For X the old refresh key is already spent, so losing the new one would cut the account off:
 * it is tried three times. Only ever written over the keys it was renewed from, never over a fresh approval.
 */
async function saveKeys(r: AccountRow, keys: StoredKeys, expires: string): Promise<AccountRow> {
  const sealed = sealSecret(JSON.stringify(keys))
  let failure = ''
  for (let tries = 0; tries < 3; tries++) {
    const now = new Date().toISOString()
    const { error } = await useAdminSupabase().from('social_accounts').update({ secret: sealed, expires_at: expires, updated_at: now }).eq('id', r.id).eq('secret', r.secret)
    if (!error) return { ...r, secret: sealed, expires_at: expires, updated_at: now }
    failure = error.message
    await new Promise(done => setTimeout(done, 400 * (tries + 1)))
  }
  console.error(`[social] renewed ${r.network} keys NOT saved for site ${r.site_id}: the account will have to be connected again.`, failure)
  throw new Error(`save ${r.network} keys: ${failure}`)
}

/** How long one X renewal keeps the others out. Longer than the renewal itself can take (see `keys` in x.ts). */
const X_RENEW_SECONDS = 30
const WEEK = 7 * 86_400_000

/**
 * An X access key that still works, renewed first when it has under 5 minutes left (or, for the daily job, when the
 * keys are over a week old). One renewal at a time per account: X's refresh key works once, so a second renewal
 * with the same key would cut the account off. Whoever has to wait reads the keys the first one saved.
 */
async function xAccess(siteId: string, keepAlive = false): Promise<{ row: AccountRow; access: string; renewed: boolean }> {
  const db = useAdminSupabase()
  for (let tries = 0; tries < 14; tries++) {
    const row = await accountRow(siteId, 'x')
    if (!row || row.lapsed) throw new SocialError(SOCIAL_LAPSED, { lapsed: true })
    const keys = openKeys(row)
    if (!keys.access || !keys.refresh) { await markLapsed(row); throw new SocialError(SOCIAL_LAPSED, { lapsed: true }) }
    const left = Date.parse(row.expires_at ?? '') - Date.now()
    const due = !(left >= 5 * 60_000) || (keepAlive && Date.now() - Date.parse(row.updated_at) > WEEK)
    if (!due) return { row, access: keys.access, renewed: false }

    const app = socialApp('x')
    if (!app) throw new Error('X app keys are not set (NUXT_SOCIAL_X_CLIENT_ID / NUXT_SOCIAL_X_CLIENT_SECRET)')
    const { data: mine, error: turnError } = await db.rpc('take_rate', { p_key: `x-renew:${row.id}`, p_limit: 1, p_seconds: X_RENEW_SECONDS })
    if (turnError) dbError(turnError, 'X renewal turn')
    if (!mine) {
      // Someone else is renewing right now: wait, then read what they saved.
      await new Promise(done => setTimeout(done, 1500))
      continue
    }
    let next: XKeys
    try {
      next = await xNextKeys(app, keys.refresh)
    } catch (err) {
      if (err instanceof SocialError && err.lapsed) await markLapsed(row)
      throw err
    }
    const saved = await saveKeys(row, { access: next.access, refresh: next.refresh }, next.expires)
    return { row: saved, access: next.access, renewed: true }
  }
  throw new SocialError(SOCIAL_BUSY)
}

/**
 * The connected account, opened, with a key that works right now. Throws a SocialError marked `lapsed` (and notes
 * it on the account) when only the person connecting again can help.
 */
export async function socialLogin(r: AccountRow, event?: H3Event): Promise<SocialLogin> {
  const settings = r.settings ?? {}
  if (r.lapsed || isPending(r)) throw new SocialError(SOCIAL_LAPSED, { lapsed: true })
  if (r.network === 'telegram') return { accountId: r.account_id, access: '', settings }
  if (r.network === 'x') {
    const { row, access } = await xAccess(r.site_id)
    return { accountId: row.account_id, access, settings: row.settings ?? {} }
  }
  if (r.network === 'google_business') {
    // The account's Google connection does the work. Without an `event` (the job that sends scheduled posts) the
    // helpers fall back to the server's own settings, which is all they read from it.
    const connection = await loadConnection(event as H3Event, r.user_id)
    if (!connection || !hasScope(connection.scope, BUSINESS_SCOPE)) { await markLapsed(r); throw new SocialError(SOCIAL_LAPSED, { lapsed: true }) }
    try {
      return { accountId: r.account_id, access: await accessToken(event as H3Event, r.user_id, connection.refresh_token as string), settings }
    } catch (err) {
      if (!(err instanceof GoogleAccessError)) throw err
      await markLapsed(r)
      throw new SocialError(SOCIAL_LAPSED, { lapsed: true, detail: err.message })
    }
  }
  let keys = openKeys(r)
  if (r.network === 'linkedin' && r.expires_at && Date.parse(r.expires_at) - Date.now() < 5 * 60_000 && keys.refresh) {
    keys = openKeys(await renewLinkedin(r, keys.refresh))
  } else if (ranOut(r) || !keys.access) {
    await markLapsed(r)
    throw new SocialError(SOCIAL_LAPSED, { lapsed: true })
  }
  return { accountId: r.account_id, access: keys.access, settings }
}

async function renewLinkedin(r: AccountRow, refresh: string): Promise<AccountRow> {
  const app = socialApp('linkedin')
  if (!app) throw new Error('LinkedIn app keys are not set (NUXT_SOCIAL_LINKEDIN_CLIENT_ID / NUXT_SOCIAL_LINKEDIN_CLIENT_SECRET)')
  let next: LinkedinKeys
  try {
    next = await linkedinNextKeys(app, refresh)
  } catch (err) {
    if (err instanceof SocialError && err.lapsed) await markLapsed(r)
    throw err
  }
  return saveKeys(r, { access: next.access, refresh: next.refresh ?? refresh }, next.expires)
}

/**
 * The daily job: renews the keys that run out, so an account that posts nothing for a while stays connected.
 * - Threads: the 60-day key, once it is over two weeks old.
 * - LinkedIn: only when LinkedIn gave a renewal key, in the key's last two weeks.
 * - X: once a week.
 * Facebook, Instagram and Telegram keep no key that runs out. One account failing never stops the others.
 */
export async function keepSocialAlive(): Promise<{ accounts: number; renewed: number; lapsed: number; failed: number }> {
  const count = { accounts: 0, renewed: 0, lapsed: 0, failed: 0 }
  const { data, error } = await useAdminSupabase().from('social_accounts').select('*').in('network', ['threads', 'linkedin', 'x']).eq('lapsed', false)
  if (error) dbError(error, 'load social accounts')
  const now = Date.now()
  for (const r of (data ?? []) as AccountRow[]) {
    count.accounts++
    try {
      const left = Date.parse(r.expires_at ?? '') - now
      if (r.network === 'x') {
        if (socialApp('x') && (await xAccess(r.site_id, true)).renewed) count.renewed++
      } else if (r.network === 'threads') {
        // Threads renews a key that is at least a day old and has not run out.
        if (left > 0 && left < 46 * 86_400_000) {
          const next = await threadsNextKeys(openKeys(r).access)
          await saveKeys(r, { access: next.access }, next.expires)
          count.renewed++
        }
      } else {
        const { refresh } = openKeys(r)
        if (refresh && left < 14 * 86_400_000 && socialApp('linkedin')) { await renewLinkedin(r, refresh); count.renewed++ }
      }
    } catch (err) {
      if (err instanceof SocialError && err.lapsed) { await markLapsed(r); count.lapsed++ }
      else { count.failed++; console.warn('[social] keep alive', r.network, r.site_id, (err as Error).message) }
    }
  }
  return count
}
