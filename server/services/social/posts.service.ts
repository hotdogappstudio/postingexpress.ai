import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import type { Workspace } from '../../utils/workspace'
import type { SocialArticle, SocialPost, SocialPostStatus, SocialState } from '../../../shared/types/social'
import { articleText } from '../../../shared/utils/articleText'
import {
  autopilotPostTime, cleanHashtags, hasLink, isPublishNetworkId, MAX_OWN_HASHTAGS, scheduleProblem, socialNetwork, socialPostProblem, socialPostsFrom, xPostCostUsd,
  type PublishNetworkId, type SocialNetworkId
} from '../../../shared/utils/socialNetworks'
import { giveBackAction, takeAction, tryTakeAction } from '../allowance.service'
import { ARTICLE_BUCKET } from '../articles.service'
import { AI_OFF_MESSAGE, loadSetup } from '../contentSetup.service'
import { requirePlanUse, sitesNotCovered } from '../cover.service'
import { writeSocialPosts } from '../content/writer'
import { AiUnavailableError } from '../scan/openrouter'
import { scanMayUseAi } from '../scan/quota'
import { siteByDomain } from '../sites.service'
import { accountRow, accountRows, accountUsable, markLapsed, networkStates, ourTelegramBot, socialLogin, socialPublishAllowed, type AccountRow } from './accounts.service'
import { publishGoogleBusiness } from './googleBusiness'
import { publishLinkedin } from './linkedin'
import { publishFacebook, publishInstagram } from './meta'
import { isOwnPicture, SOCIAL_NEEDS_PICTURE, SOCIAL_UNREACHABLE, SocialError, type SocialLogin, type SocialOut, type SocialSent } from './net'
import { publishTelegram } from './telegram'
import { publishThreads } from './threads'
import { publishX } from './x'

// The posts of the Social tab: written from an article by the AI (one request for every network ticked), changed by
// the person, and then either handed over (copied, or opened in the network's own share window) or sent by us to an
// account the website is connected to, now or at a time the person chose.
// Rows live in `social_posts` and are only written by the server; the browser reads them through these functions.

const COLUMNS = 'id, site_id, user_id, article_id, network, text, link, image_path, status, source, scheduled_for, publishing_started_at, posted_at, post_url, error, error_detail, cost_usd, x_period, created_at, updated_at'
const WITH_ARTICLE = `${COLUMNS}, articles(title, topic, meta_description, language, image_uploads)`

interface PostRow {
  id: string; site_id: string; user_id: string; article_id: string | null; network: SocialNetworkId; text: string; link: string | null
  image_path: string | null; status: SocialPostStatus; source: 'manual' | 'autopilot'; scheduled_for: string | null
  publishing_started_at: string | null; posted_at: string | null; post_url: string | null; error: string | null; error_detail: string | null
  cost_usd: number; x_period: string | null; created_at: string; updated_at: string
  articles?: { title: string | null; topic: string; meta_description: string | null; language: string; image_uploads: string[] | null } | null
}

/** A post that has been "being sent" this long was cut off (the server stopped in the middle). */
const PUBLISHING_TIMEOUT_MS = 10 * 60_000
/** The most posts the Social tab lists for one website. */
const LIST_LIMIT = 300

const SOCIAL_UNSURE = phrase('We did not hear back from {network}. Look on {network} before you send this again, so it is not posted twice.')
const NOT_CONNECTED = phrase('Connect {network} in the Social tab first.')
const NOT_OPEN = phrase('Posting to {network} for you is not switched on yet. Copy the post and publish it on {network} yourself.')
const DAILY_LIMIT = phrase('This account has had the most posts {network} takes from us in one day. Try again tomorrow.')
const X_USED_UP = phrase('This month\'s posts to X are used up, so this one is kept as a draft. You can still copy it and post it on X yourself.')
const ALREADY_SENT = phrase('This post is already being sent or is already posted.')

const publicUrl = (db: SupabaseClient, path: string | null) => path ? db.storage.from(ARTICLE_BUCKET).getPublicUrl(path).data.publicUrl : null

/**
 * Whether the person ticked this post off themselves ("I posted it"), so we did not send it. A post we sent keeps
 * the time we took it for sending (`publishing_started_at`), and ticking a post off by hand clears that time (see
 * markPosted). The post's address cannot tell the two apart: a network does not always give one for a post we sent.
 */
const postedByHand = (r: Pick<PostRow, 'status' | 'publishing_started_at'>) => r.status === 'posted' && !r.publishing_started_at

function toPost(r: PostRow, db: SupabaseClient): SocialPost {
  return {
    id: r.id, network: r.network, articleId: r.article_id, articleTitle: r.articles ? (r.articles.title ?? r.articles.topic) : null,
    text: r.text, link: r.link, imageUrl: publicUrl(db, r.image_path), status: r.status, source: r.source,
    scheduledFor: r.scheduled_for, postedAt: r.posted_at, postUrl: r.post_url, byHand: postedByHand(r), error: r.error, errorDetail: r.error_detail,
    createdAt: r.created_at, updatedAt: r.updated_at
  }
}

const stamp = () => new Date().toISOString()

/** Lets go of posts whose sending was cut off. They may or may not be on the network, so the message says to look first. */
async function releaseStuck(db: SupabaseClient, siteId?: string): Promise<void> {
  let q = db.from('social_posts').update({ status: 'failed', error: SOCIAL_UNSURE, error_detail: null, updated_at: stamp() })
    .eq('status', 'publishing').lt('publishing_started_at', new Date(Date.now() - PUBLISHING_TIMEOUT_MS).toISOString())
  if (siteId) q = q.eq('site_id', siteId)
  const { error } = await q
  if (error) console.warn('[social] release stuck', error.message)
}

// ---------- Reading ----------

/** Everything the Social tab shows for one website. */
export async function getSocialState(event: H3Event, ws: Workspace, domain: string): Promise<SocialState> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  await releaseStuck(db, site.id)
  const [posts, networks, articles, settings, bot] = await Promise.all([
    db.from('social_posts').select(WITH_ARTICLE).eq('site_id', site.id).order('created_at', { ascending: false }).limit(LIST_LIMIT),
    networkStates(event, ws, site.id),
    db.from('articles').select('id, title, topic, status, planned_for, published_url').eq('site_id', site.id)
      .in('status', ['draft', 'publishing', 'published']).order('planned_for', { ascending: false }).limit(60),
    db.from('sites').select('social_autopilot').eq('id', site.id).maybeSingle(),
    ourTelegramBot(event)
  ])
  if (posts.error) dbError(posts.error, 'list social posts')
  if (articles.error) dbError(articles.error, 'list written articles')
  if (settings.error) dbError(settings.error, 'load social settings')
  return {
    posts: (posts.data as unknown as PostRow[]).map(r => toPost(r, db)),
    networks,
    articles: (articles.data as { id: string; title: string | null; topic: string; status: SocialArticle['status']; planned_for: string; published_url: string | null }[])
      // `hasLink`: the same question linkOf asks below. An article marked as published by hand has no address.
      .map(a => ({ id: a.id, title: a.title ?? a.topic, status: a.status, plannedFor: a.planned_for, published: a.status === 'published', hasLink: !!a.published_url })),
    autopilot: !!settings.data?.social_autopilot,
    telegramBot: bot?.username ?? null
  }
}

async function loadOwned(db: SupabaseClient, accountId: string, id: string): Promise<PostRow> {
  const { data, error } = await db.from('social_posts').select(WITH_ARTICLE).eq('id', id).eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load social post')
  if (!data) throw createError({ statusCode: 404, message: 'Post not found.' })
  return data as unknown as PostRow
}

// ---------- Writing the posts ----------

interface SourceArticle {
  id: string; user_id: string; site_id: string; topic: string; title: string | null; meta_description: string | null; language: string
  status: string; html: string | null; image_path: string | null; published_url: string | null; sites: { domain: string }
}

async function loadArticle(db: SupabaseClient, id: string, accountId?: string): Promise<SourceArticle | null> {
  let q = db.from('articles').select('id, user_id, site_id, topic, title, meta_description, language, status, html, image_path, published_url, sites(domain)').eq('id', id)
  if (accountId) q = q.eq('user_id', accountId)
  const { data, error } = await q.maybeSingle()
  if (error) dbError(error, 'load article')
  return (data as unknown as SourceArticle | null) ?? null
}

const isWritten = (a: SourceArticle) => ['draft', 'publishing', 'published'].includes(a.status) && !!a.html?.trim()

/**
 * The article's cover as a JPEG, which is the one kind of picture every network takes (Instagram takes no other).
 * A cover that is a JPEG already is used as it is; any other is converted once and kept next to it. Null when the
 * article has no cover, or it could not be converted: the posts are still written, only without a picture.
 */
async function socialImage(db: SupabaseClient, a: SourceArticle): Promise<string | null> {
  if (!a.image_path) return null
  if (/\.jpe?g$/i.test(a.image_path)) return a.image_path
  const name = a.image_path.split('/').pop()!.replace(/\.[^.]+$/, '')
  const path = `${a.user_id}/${a.id}/social-${name}.jpg`
  try {
    const file = await db.storage.from(ARTICLE_BUCKET).download(a.image_path)
    if (!file.data) return null
    // Loaded only when a picture is converted. A missing native binary must not take the whole Social tab down.
    const { default: sharp } = await import('sharp')
    const data = await sharp(Buffer.from(await file.data.arrayBuffer()), { failOn: 'none' })
      .rotate().resize({ width: 1440, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 86 }).toBuffer()
    const up = await db.storage.from(ARTICLE_BUCKET).upload(path, data, { contentType: 'image/jpeg', upsert: true })
    if (up.error) throw new Error(up.error.message)
    return path
  } catch (err) {
    console.warn('[social] picture', a.id, (err as Error).message)
    return null
  }
}

/** Where a post sends its readers: the article where it is published, the website's home page until then. */
const linkOf = (a: SourceArticle) => a.published_url || `https://${a.sites.domain}/`

/**
 * Asks the AI for one post per network and gives them back finished (link and hashtags in place, cut to length).
 * Recorded as "Social posts" against the account. Throws when the AI could not be asked or wrote nothing usable.
 * `own` are the person's own hashtags, which go before the AI's in every post (see socialPostsFrom).
 */
async function writePosts(db: SupabaseClient, a: SourceArticle, networks: SocialNetworkId[], trigger: 'customer' | 'autopilot', paidWith: 'plan' | 'trial', own: readonly string[] = []) {
  const [setup, settings] = await Promise.all([
    loadSetup(db, a.site_id),
    db.from('account_settings').select('business_name, brand_voice, country').eq('account_id', a.user_id).maybeSingle()
  ])
  const written = await withUsage({ accountId: a.user_id, siteId: a.site_id, feature: 'social', trigger, paidWith }, () => writeSocialPosts({
    business: settings.data?.business_name?.trim() || a.sites.domain,
    voice: setup.brief?.voice?.trim() || settings.data?.brand_voice?.trim() || '',
    language: a.language, title: a.title ?? a.topic, summary: a.meta_description ?? '', text: articleText(a.html ?? ''), networks
  }, setup.business?.country || settings.data?.country))
  const posts = socialPostsFrom(written.posts, networks, linkOf(a), own)
  if (!posts.length) throw new Error('the AI wrote no usable post')
  return posts
}

/**
 * Puts a new set in place of the article's earlier posts for the same networks that have not gone out. A scheduled
 * post has not gone out either: left in place, the article would have it and the new draft for the same network.
 * One that is being sent or is posted is never touched.
 */
async function storePosts(db: SupabaseClient, a: SourceArticle, posts: { network: SocialNetworkId; text: string }[], extra: (index: number) => Partial<PostRow> = () => ({})): Promise<PostRow[]> {
  const image = await socialImage(db, a)
  const { error: oldError } = await db.from('social_posts').delete().eq('article_id', a.id).in('network', posts.map(p => p.network)).in('status', ['draft', 'failed', 'scheduled'])
  if (oldError) dbError(oldError, 'replace social posts')
  const { data, error } = await db.from('social_posts').insert(posts.map((p, i) => ({
    site_id: a.site_id, user_id: a.user_id, article_id: a.id, network: p.network, text: p.text, link: linkOf(a), image_path: image, ...extra(i)
  }))).select(WITH_ARTICLE)
  if (error) dbError(error, 'save social posts')
  return data as unknown as PostRow[]
}

/**
 * "Turn into social posts": one AI request that writes a post for every network ticked, from a written article.
 * It needs a running trial or a paid plan, and each press is one of the month's `social_posts` uses (see
 * ACTION_LIMITS), given back when no post came out.
 */
export async function generatePosts(event: H3Event, ws: Workspace, input: { articleId: string; networks: SocialNetworkId[]; hashtags?: string[] }): Promise<SocialPost[]> {
  const db = useAdminSupabase(event)
  const article = await loadArticle(db, input.articleId, ws.accountId)
  if (!article) throw createError({ statusCode: 404, message: 'Article not found.' })
  if (!isWritten(article)) throw createError({ statusCode: 409, message: 'This article is not written yet. Social posts are made from its text.' })
  // On an account sold in modules: the person needs a seat in Social Publish, and the plan works on the websites of
  // AI Content (see requirePlanUse).
  await requirePlanUse(event, ws.accountId, 'social', { id: article.site_id })
  const networks = [...new Set(input.networks)]
  await accountLimit(ws.accountId, 'social-posts', 30)
  const paidWith = await scanMayUseAi(ws.accountId) ? 'plan' : 'trial'
  // Taken last, once the article is found and nothing else can refuse.
  const taken = await takeAction(ws.accountId, 'social_posts', event)
  let posts: { network: SocialNetworkId; text: string }[]
  try {
    posts = await writePosts(db, article, networks, 'customer', paidWith, cleanHashtags(input.hashtags ?? [], MAX_OWN_HASHTAGS))
  } catch (err) {
    await giveBackAction(ws.accountId, 'social_posts', taken.period)
    console.warn('[social] write', (err as Error).message)
    if (err instanceof AiUnavailableError) throw createError({ statusCode: 503, message: AI_OFF_MESSAGE })
    throw createError({ statusCode: 502, message: 'We could not write the posts just now. Please try again.' })
  }
  const rows = await storePosts(db, article, posts)
  await logActivity(event, ws, 'social.write', `Wrote ${rows.length} social post${rows.length === 1 ? '' : 's'} from "${article.title ?? article.topic}"`)
  return rows.map(r => toPost(r, db))
}

// ---------- Changing ----------

const CHANGEABLE: SocialPostStatus[] = ['draft', 'scheduled', 'failed']

/**
 * Changes a post's words, or when it goes out. `scheduledFor`: a time to send it by itself (the website must be
 * connected to the network), or null to take it off the schedule.
 */
export async function updatePost(event: H3Event, ws: Workspace, id: string, input: { text?: string; scheduledFor?: string | null }): Promise<SocialPost> {
  const db = useAdminSupabase(event)
  const row = await loadOwned(db, ws.accountId, id)
  if (!CHANGEABLE.includes(row.status)) throw createError({ statusCode: 409, message: ALREADY_SENT })
  const name = socialNetwork(row.network).name
  const patch: Partial<PostRow> = { updated_at: stamp() }
  const text = input.text !== undefined ? input.text.trim() : row.text
  if (input.text !== undefined) {
    const problem = socialPostProblem(row.network, text, sayFor(event))
    if (problem) throw createError({ statusCode: 422, message: problem })
    // Changed words are a new try: what went wrong with the old ones no longer applies.
    Object.assign(patch, { text, error: null, error_detail: null, ...(row.status === 'failed' ? { status: 'draft' } : {}) })
  }
  if (input.scheduledFor === null) {
    Object.assign(patch, { scheduled_for: null, ...(row.status === 'scheduled' ? { status: 'draft' } : {}) })
  } else if (input.scheduledFor !== undefined) {
    const at = Date.parse(input.scheduledFor)
    const problem = scheduleProblem(at, Date.now(), sayFor(event)) || socialPostProblem(row.network, text, sayFor(event))
    if (problem) throw createError({ statusCode: 422, message: problem })
    const refusal = await cannotSend(row, ws.accountId, event)
    if (refusal) throw sayError(409, refusal, { network: name })
    Object.assign(patch, { scheduled_for: new Date(at).toISOString(), status: 'scheduled', error: null, error_detail: null })
  }
  const { data, error } = await db.from('social_posts').update(patch).eq('id', id).eq('user_id', ws.accountId).in('status', CHANGEABLE).select(WITH_ARTICLE)
  if (error) dbError(error, 'save social post')
  if (!data.length) throw createError({ statusCode: 409, message: ALREADY_SENT })
  return toPost(data[0] as unknown as PostRow, db)
}

/**
 * "I posted it": the person published a handed-over post themselves, so it leaves the to-do list. `posted: false`
 * puts it back. Only for posts we did not send: one of ours is on the network, with or without an address we know,
 * and stays as it is. Put back to a draft, it could be sent a second time.
 */
export async function markPosted(event: H3Event, ws: Workspace, id: string, posted: boolean): Promise<SocialPost> {
  const db = useAdminSupabase(event)
  const row = await loadOwned(db, ws.accountId, id)
  if (posted ? !CHANGEABLE.includes(row.status) : !postedByHand(row)) throw createError({ statusCode: 409, message: ALREADY_SENT })
  const patch = posted
    // The time we took it for sending is cleared: a try of ours that failed earlier may have left one, and that
    // time is what tells a post we sent from one ticked off by hand (see postedByHand).
    ? { status: 'posted', posted_at: stamp(), publishing_started_at: null, scheduled_for: null, error: null, error_detail: null, updated_at: stamp() }
    : { status: 'draft', posted_at: null, updated_at: stamp() }
  const { data, error } = await db.from('social_posts').update(patch).eq('id', id).eq('user_id', ws.accountId).eq('status', row.status).select(WITH_ARTICLE)
  if (error) dbError(error, 'save social post')
  if (!data.length) throw createError({ statusCode: 409, message: ALREADY_SENT })
  return toPost(data[0] as unknown as PostRow, db)
}

export async function deletePost(event: H3Event, ws: Workspace, id: string): Promise<void> {
  const db = useAdminSupabase(event)
  const row = await loadOwned(db, ws.accountId, id)
  if (row.status === 'publishing') throw createError({ statusCode: 409, message: 'This post is being sent right now. Try again in a minute.' })
  const { error } = await db.from('social_posts').delete().eq('id', id).eq('user_id', ws.accountId).neq('status', 'publishing')
  if (error) dbError(error, 'delete social post')
}

/** Autopilot writes and schedules posts each time it publishes an article (see autopilotSocialPosts). */
export async function setSocialAutopilot(event: H3Event, ws: Workspace, domain: string, on: boolean): Promise<boolean> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const { error } = await useAdminSupabase(event).from('sites').update({ social_autopilot: on }).eq('id', site.id).eq('user_id', ws.accountId)
  if (error) dbError(error, 'save social autopilot')
  await logActivity(event, ws, 'social.autopilot', `Turned ${on ? 'on' : 'off'} automatic social posts for ${site.domain}`)
  return on
}

// ---------- Sending ----------

const PUBLISHERS: Record<Exclude<PublishNetworkId, 'telegram'>, (login: SocialLogin, post: SocialOut) => Promise<SocialSent>> = {
  facebook: publishFacebook, instagram: publishInstagram, threads: publishThreads, linkedin: publishLinkedin,
  google_business: publishGoogleBusiness, x: publishX
}

/**
 * Why this post cannot be sent by us, before anything is tried, as one of our sentences with {network} in it.
 * Empty when it can. None of these is the network refusing: the post stays as it is.
 */
async function cannotSend(row: PostRow, accountId: string, event?: H3Event, account?: AccountRow | null): Promise<string> {
  const n = socialNetwork(row.network)
  if (!isPublishNetworkId(row.network) || !(await socialPublishAllowed(row.network, accountId, event))) return NOT_OPEN
  if (!accountUsable(account === undefined ? await accountRow(row.site_id, row.network) : account)) return NOT_CONNECTED
  if (n.picture === 'required' && !row.image_path) return SOCIAL_NEEDS_PICTURE
  return ''
}

/** The posts we sent to this network in the last 24 hours: not the ones ticked off by hand (see postedByHand). */
async function sentToday(db: SupabaseClient, row: PostRow): Promise<number> {
  const { count, error } = await db.from('social_posts').select('id', { count: 'exact', head: true })
    .eq('site_id', row.site_id).eq('network', row.network).eq('status', 'posted').not('publishing_started_at', 'is', null)
    .gte('posted_at', new Date(Date.now() - 86_400_000).toISOString())
  if (error) dbError(error, 'count social posts')
  return count ?? 0
}

/**
 * What became of one try to send a post.
 * - `posted`: it is on the network.
 * - `refused`: nothing was tried (not connected, no picture, the day's or the month's number is used up). `shown`
 *   is set when the message is already in the person's own words.
 * - `failed`: the network did not take it, or could not be reached.
 */
type Outcome = { kind: 'posted'; row: PostRow } | { kind: 'refused' | 'failed'; message: string; shown?: boolean; statusCode: number } | { kind: 'gone' }

/**
 * Sends one post to its network. Never throws: what went wrong is saved on the post for the person to read.
 * `event`: the person pressed "Post now". Without it this is the job that sends scheduled posts.
 *
 * A post is claimed first (its status becomes `publishing`), so the button and the job, or two runs of the job, can
 * never both send it.
 */
async function sendPost(id: string, opts: { accountId?: string; event?: H3Event } = {}): Promise<Outcome> {
  const db = useAdminSupabase()
  const byHand = !!opts.event
  let claim = db.from('social_posts').update({ status: 'publishing', publishing_started_at: stamp(), updated_at: stamp() }).eq('id', id)
    .in('status', byHand ? CHANGEABLE : ['scheduled'])
  if (opts.accountId) claim = claim.eq('user_id', opts.accountId)
  const { data: claimed, error } = await claim.select(WITH_ARTICLE)
  if (error) { console.error('[social] claim', error.message); return { kind: 'gone' } }
  const row = claimed[0] as unknown as PostRow | undefined
  if (!row) return { kind: 'gone' }

  const put = async (patch: Partial<PostRow>) => {
    const { error: saveError } = await db.from('social_posts').update({ ...patch, updated_at: stamp() }).eq('id', id)
    if (saveError) console.error('[social] save post', id, saveError.message)
  }
  /** Nothing was tried. Pressed by hand, the post goes back to a draft and the person is told; on the schedule, the post says why it did not go out. */
  const refused = async (message: string, statusCode = 409, keepDraft = false): Promise<Outcome> => {
    await put(byHand
      ? { status: 'draft', scheduled_for: null }
      : { status: keepDraft ? 'draft' : 'failed', scheduled_for: null, error: message, error_detail: null })
    return { kind: 'refused', message, statusCode }
  }

  let xTaken: string | null = null
  let account: AccountRow | null = null
  try {
    const network = row.network as PublishNetworkId
    account = isPublishNetworkId(network) ? await accountRow(row.site_id, network) : null
    const cannot = await cannotSend(row, row.user_id, opts.event, account)
    if (cannot) return await refused(cannot)
    if (socialPostProblem(network, row.text)) return await refused(socialPostProblem(network, row.text, opts.event ? sayFor(opts.event) : undefined), 422)
    if (await sentToday(db, row) >= socialNetwork(network).dailyLimit) return await refused(DAILY_LIMIT, 429)

    // X charges for every post, so each one takes one of the month's `x_posts`. Autopilot keeps to the plan's own
    // number on a testing account too. Given back below when X did not take the post.
    if (network === 'x') {
      const take = await tryTakeAction(row.user_id, 'x_posts', { event: opts.event, planLimitOnly: row.source === 'autopilot' })
      if (!take.ok) {
        if (!byHand) return await refused(X_USED_UP, take.statusCode, true)
        await put({ status: 'draft', scheduled_for: null })
        return { kind: 'refused', message: take.message, shown: true, statusCode: take.statusCode }
      }
      xTaken = take.period
    }

    const login = await socialLogin(account!, opts.event)
    const out: SocialOut = {
      text: row.text, link: row.link, imageUrl: publicUrl(db, row.image_path),
      // AI-made unless the person is known to have uploaded it (an article that is gone can no longer say).
      aiPicture: !!row.image_path && !isOwnPicture(row.image_path, row.articles?.image_uploads),
      title: row.articles?.title ?? row.articles?.topic ?? '', description: row.articles?.meta_description ?? '', language: row.articles?.language ?? 'English'
    }
    let sent: SocialSent
    if (network === 'telegram') {
      const bot = await ourTelegramBot(opts.event)
      if (!bot) throw new Error('the Telegram bot is not set up')
      sent = await publishTelegram(bot.token, login, out)
    } else {
      sent = await PUBLISHERS[network](login, out)
    }

    const cost = network === 'x' ? xPostCostUsd(row.text) : 0
    const done: Partial<PostRow> = { status: 'posted', posted_at: stamp(), post_url: sent.url, scheduled_for: null, error: null, error_detail: null, cost_usd: cost, x_period: xTaken }
    await put(done)
    if (network === 'x') {
      // X's charge is recorded like an AI call, so it shows on the admin Costs page and counts against the plan's budget.
      await withUsage({ accountId: row.user_id, siteId: row.site_id, feature: 'x_post', trigger: byHand ? 'customer' : row.source === 'autopilot' ? 'autopilot' : 'customer', paidWith: 'plan' },
        () => recordUsage({ provider: 'x', model: hasLink(row.text) ? 'post-with-link' : 'post', costUsd: cost, section: 'content', step: 'x_post', ok: true }))
    }
    return { kind: 'posted', row: { ...row, ...done, updated_at: stamp() } as PostRow }
  } catch (err) {
    if (xTaken) await giveBackAction(row.user_id, 'x_posts', xTaken)
    if (err instanceof SocialError) {
      if (err.lapsed && account) await markLapsed(account)
      if (err.outOfCredit) {
        // Our own X credit ran out: staff have to top it up. The person's post waits as a draft, and nothing retries by itself.
        console.error('[social] X refused a post for lack of credit on our account. Buy X API credit.', err.detail)
        await put({ status: 'draft', scheduled_for: null, error: err.message, error_detail: null })
        return { kind: 'failed', message: err.message, statusCode: 503 }
      }
      await put({ status: 'failed', scheduled_for: null, error: err.message, error_detail: err.detail || null })
      return { kind: 'failed', message: err.message, statusCode: err.lapsed ? 409 : 502 }
    }
    // No answer in time: the post may be out all the same. Anything else never reached the network.
    const unsure = (err as Error).name === 'TimeoutError' || (err as Error).name === 'AbortError'
    console.warn('[social] send', row.network, id, (err as Error).message)
    const message = unsure ? SOCIAL_UNSURE : SOCIAL_UNREACHABLE
    await put({ status: 'failed', scheduled_for: null, error: message, error_detail: null })
    return { kind: 'failed', message, statusCode: 502 }
  }
}

/** "Post now": sends the post to the connected account and gives it back as it is afterwards. */
export async function publishPostNow(event: H3Event, ws: Workspace, id: string): Promise<SocialPost> {
  const db = useAdminSupabase(event)
  const before = await loadOwned(db, ws.accountId, id)
  const name = socialNetwork(before.network).name
  // Sending is Social Publish's work: a seat in it, and a website it works on (see requirePlanUse).
  await requirePlanUse(event, ws.accountId, 'social', { id: before.site_id })
  await accountLimit(ws.accountId, 'social-send', 120)
  const out = await sendPost(id, { accountId: ws.accountId, event })
  if (out.kind === 'gone') throw createError({ statusCode: 409, message: ALREADY_SENT })
  if (out.kind !== 'posted') throw out.shown ? createError({ statusCode: out.statusCode, message: out.message }) : sayError(out.statusCode, out.message, { network: name })
  await logActivity(event, ws, 'social.post', `Posted to ${name}${before.articles ? `: "${before.articles.title ?? before.articles.topic}"` : ''}`)
  return toPost(out.row, db)
}

/** The most time one run of the job spends sending. It runs every 5 minutes; what is left goes out with the next run. */
const RUN_BUDGET_MS = 200_000

/** The job that sends scheduled posts: lets go of what got stuck, then sends everything whose time has come, oldest first. */
export async function runSocialPublish(): Promise<{ due: number; posted: number; failed: number }> {
  const db = useAdminSupabase()
  const started = Date.now()
  await releaseStuck(db)
  const { data, error } = await db.from('social_posts').select('id, site_id, user_id').eq('status', 'scheduled').lte('scheduled_for', stamp()).order('scheduled_for').limit(40)
  if (error) dbError(error, 'list due social posts')
  const due = data as { id: string; site_id: string; user_id: string }[]
  // On an account sold in modules Social Publish works on the websites of AI Content. A post of a website the plan
  // no longer works on is left as it is, scheduled: it goes out once the website is chosen for the plan again.
  const uncovered = due.length ? await sitesNotCovered(db, due.map(p => p.user_id), 'social') : new Set<string>()
  const count = { due: due.length, posted: 0, failed: 0 }
  for (const p of due) {
    if (uncovered.has(p.site_id)) continue
    if (Date.now() - started > RUN_BUDGET_MS) break
    const out = await sendPost(p.id)
    if (out.kind === 'posted') count.posted++
    else if (out.kind !== 'gone') count.failed++
  }
  return count
}

// ---------- Autopilot ----------

/**
 * Called when Autopilot has published an article: on a website with "Post automatically" switched on, writes a post
 * for every connected network that has none for this article yet (posted, scheduled or being sent) and schedules
 * them (the first an hour later, see autopilotPostTime). It takes one of the month's `social_posts`, held to the
 * plan's own number, and never throws: Autopilot's articles do not depend on it.
 */
export async function autopilotSocialPosts(articleId: string): Promise<number> {
  let taken: { accountId: string; period: string | null } | null = null
  try {
    const db = useAdminSupabase()
    const article = await loadArticle(db, articleId)
    if (!article || !isWritten(article)) return 0
    const { data: site } = await db.from('sites').select('social_autopilot').eq('id', article.site_id).maybeSingle()
    if (!site?.social_autopilot) return 0
    // A network that already has this article, posted, scheduled or being sent (the person did it themselves
    // before Autopilot published the article), gets no second post. If that cannot be read, nothing is written.
    const { data: there, error: thereError } = await db.from('social_posts').select('network').eq('article_id', article.id).in('status', ['posted', 'scheduled', 'publishing'])
    if (thereError) throw new Error(`load the article's posts: ${thereError.message}`)
    const has = new Set(((there ?? []) as { network: SocialNetworkId }[]).map(p => p.network))
    const networks: PublishNetworkId[] = []
    for (const a of await accountRows(article.site_id)) {
      if (has.has(a.network)) continue
      if (!accountUsable(a) || !(await socialPublishAllowed(a.network, article.user_id))) continue
      if (socialNetwork(a.network).picture === 'required' && !article.image_path) continue
      networks.push(a.network)
    }
    if (!networks.length) return 0
    // Autopilot only works for paying accounts (see runArticleAutopilot), so the plan pays.
    const take = await tryTakeAction(article.user_id, 'social_posts', { planLimitOnly: true })
    if (!take.ok) return 0
    taken = { accountId: article.user_id, period: take.period }
    const posts = await writePosts(db, article, networks, 'autopilot', 'plan')
    const now = Date.now()
    const rows = await storePosts(db, article, posts, i => ({ status: 'scheduled', source: 'autopilot', scheduled_for: new Date(autopilotPostTime(now, i)).toISOString() }))
    return rows.length
  } catch (err) {
    if (taken) await giveBackAction(taken.accountId, 'social_posts', taken.period)
    console.warn('[social] autopilot', articleId, (err as { message?: string }).message)
    return 0
  }
}
