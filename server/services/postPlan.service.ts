import type { H3Event } from 'h3'
import { checkPost, offerChecks, offerOver, pictureFor, type PostNetwork } from '../../shared/utils/campaigns'
import { approvalStops } from '../../shared/utils/postPlan'
import { scheduleProblem } from '../../shared/utils/socialNetworks'
import { ownerWords, postRules } from './ai/postWriter'
import { getBrain } from './brandBrain.service'
import { withAddresses, type PictureRow } from './brandPictures.service'
import { workspaceId } from './brands.service'

/**
 * The owner's OK, the planned time and "I posted it", for the posts of every campaign. Callers check the permission;
 * every query names the workspace of the person who asks. Posts of an archived brand are left out everywhere.
 * Nothing here sends a post anywhere: no network is connected yet.
 */

type One<T> = T | T[] | null
interface Row {
  id: string; brand_id: string; country: MarketCountry; language: MarketLanguage; network: PostNetwork; text: string; doubt: string; updated_at: string
  approved_at: string | null; approved_picture: string | null; planned_at: string | null; posted_at: string | null; posted_link: string | null; promotes: boolean
  campaigns: One<{ id: string; title: string; brief: string; link: string | null; confirmed: string; offer: string; offer_ends: string | null; brand_pictures: One<PictureRow>; campaign_network_pictures: { network: PostNetwork; brand_pictures: One<PictureRow> }[] }>; brands: One<{ name: string }>
}
const COLUMNS = 'id, brand_id, country, language, network, text, doubt, updated_at, approved_at, approved_picture, planned_at, posted_at, posted_link, promotes, '
  + 'campaigns!brand_posts_campaign_id_brand_id_fkey!inner(id, title, brief, link, confirmed, offer, offer_ends, brand_pictures!campaigns_picture_id_brand_id_fkey(id, path, width, height, source), campaign_network_pictures!campaign_network_pictures_campaign_id_brand_id_fkey(network, brand_pictures!campaign_network_pictures_picture_id_brand_id_fkey(id, path, width, height, source))), brands!brand_posts_brand_id_workspace_id_fkey!inner(name, archived_at)'
/** Posts one list shows at most. */
const LIST_LIMIT = 300

// An embedded row comes alone or in a list, depending on the key it hangs on.
const one = <T>(v: One<T>): T | null => (Array.isArray(v) ? v[0] ?? null : v)
/** The picture this post goes out with. */
function pictureRow(r: Row): PictureRow | null {
  const c = one(r.campaigns)!
  return pictureFor({ picture: one(c.brand_pictures), networkPictures: Object.fromEntries(c.campaign_network_pictures.flatMap((n) => { const p = one(n.brand_pictures); return p ? [[n.network, p]] : [] })) }, r.network)
}
const postGone = () => createError({ statusCode: 404, message: 'This post is no longer there. Please refresh the page.' })
const alreadyPosted = () => createError({ statusCode: 409, message: 'This post is marked as posted. Take that back first.' })

/** Posts as the pages show them, each checked against its brand's rules as they are now. */
async function toPosts(event: H3Event, ws: Workspace, rows: readonly Row[]): Promise<PlannedPost[]> {
  const brains = new Map(await Promise.all([...new Set(rows.map(r => r.brand_id))].map(async id => [id, await getBrain(event, ws, id)] as const)))
  const campaigns = new Map(rows.map(r => [one(r.campaigns)!.id, { brand: r.brand_id, ...one(r.campaigns)! }]))
  const rules = new Map([...campaigns].map(([id, c]) => [id, postRules(brains.get(c.brand)!, ownerWords(c))]))
  const pictures = new Map(rows.flatMap((r) => { const p = pictureRow(r); return p ? [[p.id, p] as const] : [] }))
  const shown = new Map((await withAddresses([...pictures.values()])).map(p => [p.id, p]))
  return rows.map((r) => {
    const c = campaigns.get(one(r.campaigns)!.id)!
    return {
      id: r.id, campaignId: c.id, campaign: c.title, brand: one(r.brands)!.name, link: c.link, country: r.country, language: r.language, network: r.network,
      text: r.text, doubt: r.doubt, picture: shown.get(pictureRow(r)?.id ?? '') ?? null, checks: [...offerChecks({ promotes: r.promotes, country: r.country, plannedAt: r.planned_at }, c.offer ? { ends: c.offer_ends } : null, Date.now(), sayFor(event)), ...checkPost(r.network, r.text, rules.get(c.id)!, sayFor(event))],
      version: r.updated_at, approvedAt: r.approved_at, plannedAt: r.planned_at, postedAt: r.posted_at, postedLink: r.posted_link, promotes: r.promotes
    }
  })
}

const postsOf = (event: H3Event, workspace: string) =>
  useServerSupabase(event).from('brand_posts').select(COLUMNS).eq('workspace_id', workspace).is('brands.archived_at', null).limit(LIST_LIMIT)

/** Everything that waits for an OK, the soonest planned first. */
export async function waitingPosts(event: H3Event, ws: Workspace): Promise<PlannedPost[]> {
  const { data, error } = await postsOf(event, await workspaceId(event, ws.accountId)).is('approved_at', null).order('planned_at', { nullsFirst: false }).order('created_at').order('id')
  if (error) dbError(error, 'load waiting posts')
  return toPosts(event, ws, data as unknown as Row[])
}

/**
 * `posts`: what falls in the time asked for, by its planned time, or by when it was posted if it had none.
 * `open`: what is not posted and has no day yet, or whose day is before that time.
 */
export async function calendarPosts(event: H3Event, ws: Workspace, from: string, to: string): Promise<PostCalendar> {
  const workspace = await workspaceId(event, ws.accountId)
  const [planned, posted, open] = await Promise.all([
    postsOf(event, workspace).gte('planned_at', from).lt('planned_at', to).order('planned_at').order('id'),
    postsOf(event, workspace).is('planned_at', null).gte('posted_at', from).lt('posted_at', to).order('posted_at').order('id'),
    postsOf(event, workspace).is('posted_at', null).or(`planned_at.is.null,planned_at.lt.${from}`).order('planned_at').order('created_at').order('id')
  ])
  for (const answer of [planned, posted, open]) if (answer.error) dbError(answer.error, 'load calendar')
  const inside = [...planned.data!, ...posted.data!] as unknown as Row[]
  const all = await toPosts(event, ws, [...inside, ...open.data! as unknown as Row[]])
  return { posts: all.slice(0, inside.length), open: all.slice(inside.length) }
}

/** The few numbers on Home, and what comes up next. */
export async function postSummary(event: H3Event, ws: Workspace): Promise<PostSummary> {
  const workspace = await workspaceId(event, ws.accountId)
  const now = new Date().toISOString()
  const count = () => useServerSupabase(event).from('brand_posts').select('id, brands!brand_posts_brand_id_workspace_id_fkey!inner(archived_at)', { count: 'exact', head: true }).eq('workspace_id', workspace).is('brands.archived_at', null)
  const [all, waiting, due, next] = await Promise.all([
    count(), count().is('approved_at', null),
    count().is('posted_at', null).not('approved_at', 'is', null).lte('planned_at', now),
    postsOf(event, workspace).is('posted_at', null).gt('planned_at', now).order('planned_at').order('id').limit(5)
  ])
  for (const answer of [all, waiting, due, next]) if (answer.error) dbError(answer.error, 'load post summary')
  return {
    posts: all.count ?? 0, waiting: waiting.count ?? 0, due: due.count ?? 0,
    next: (next.data as unknown as Row[]).map(r => ({ id: r.id, campaign: one(r.campaigns)!.title, campaignId: one(r.campaigns)!.id, brand: one(r.brands)!.name, country: r.country, network: r.network, plannedAt: r.planned_at!, approved: !!r.approved_at }))
  }
}

/** The posts named, for a change to them. One that is missing, of another account or of an archived brand is "not found". */
async function openPosts(event: H3Event, ws: Workspace, ids: readonly string[]): Promise<{ workspace: string; rows: Row[] }> {
  const workspace = await workspaceId(event, ws.accountId)
  const { data, error } = await useAdminSupabase(event).from('brand_posts').select(COLUMNS).eq('workspace_id', workspace).in('id', [...ids]).is('brands.archived_at', null)
  if (error) dbError(error, 'load posts')
  if (data!.length !== ids.length) throw postGone()
  return { workspace, rows: data as unknown as Row[] }
}

/**
 * The OK for one or more posts, each for the version the person has read. The rules are checked here again, whatever
 * the page said. With several posts, the good ones are approved and the rest is counted; when none is good, the
 * answer is why.
 */
export async function approvePosts(event: H3Event, ws: Workspace, wanted: readonly { id: string; version: string }[]): Promise<{ approved: number; refused: number }> {
  const { workspace, rows } = await openPosts(event, ws, wanted.map(w => w.id))
  const posts = await toPosts(event, ws, rows)
  const changed = () => createError({ statusCode: 409, message: 'This post or its picture was changed meanwhile. Please read it again.' })
  let approved = 0
  let problem: Error | undefined
  for (const { id, version } of wanted) {
    const post = posts.find(p => p.id === id)!
    const stops = approvalStops(post.network, post.checks, !!post.picture, sayFor(event))
    if (post.postedAt) { problem ??= alreadyPosted(); continue }
    if (post.version !== version) { problem ??= changed(); continue }
    if (stops.length) { problem ??= createError({ statusCode: 422, message: stops[0] }); continue }
    const { data, error } = await useAdminSupabase(event).from('brand_posts').update({ approved_at: new Date().toISOString(), approved_by: ws.user.id, approved_picture: post.picture?.id ?? null })
      .eq('id', id).eq('workspace_id', workspace).eq('updated_at', version).is('posted_at', null).select('id')
    if (error) dbError(error, 'approve post')
    if (data!.length) approved++
    else problem ??= changed()
  }
  if (!approved) throw problem ?? postGone()
  return { approved, refused: wanted.length - approved }
}

/** Takes the OK back. The planned day stays. */
export async function withdrawApproval(event: H3Event, ws: Workspace, id: string): Promise<{ title: string }> {
  const { workspace, rows } = await openPosts(event, ws, [id])
  const { data, error } = await useAdminSupabase(event).from('brand_posts').update({ approved_at: null, approved_by: null }).eq('id', id).eq('workspace_id', workspace).is('posted_at', null).select('id')
  if (error) dbError(error, 'withdraw approval')
  if (!data!.length) throw alreadyPosted()
  return { title: one(rows[0]!.campaigns)!.title }
}

/** The day and time for one or more posts, or none. A post can be planned before it has its OK. */
export async function planPosts(event: H3Event, ws: Workspace, ids: readonly string[], at: string | null): Promise<{ planned: number }> {
  if (at) {
    const problem = scheduleProblem(Date.parse(at), Date.now(), sayFor(event))
    if (problem) throw createError({ statusCode: 422, message: problem })
  }
  const { workspace, rows } = await openPosts(event, ws, ids)
  if (at && rows.some(r => r.promotes && offerOver(one(r.campaigns)!.offer_ends, r.country, Date.parse(at)))) throw createError({ statusCode: 422, message: 'The offer has ended by then. Choose an earlier time.' })
  const { data, error } = await useAdminSupabase(event).from('brand_posts').update({ planned_at: at }).in('id', [...ids]).eq('workspace_id', workspace).is('posted_at', null).select('id')
  if (error) dbError(error, 'plan posts')
  if (!data!.length) throw alreadyPosted()
  return { planned: data!.length }
}

/** A person has posted it by hand. Only a post with an OK can be marked. */
export async function markPosted(event: H3Event, ws: Workspace, id: string, link: string | null): Promise<{ title: string; network: PostNetwork }> {
  const { workspace, rows: [row] } = await openPosts(event, ws, [id])
  if (row!.posted_at) throw alreadyPosted()
  const { data, error } = await useAdminSupabase(event).from('brand_posts').update({ posted_at: new Date().toISOString(), posted_by: ws.user.id, posted_link: link })
    .eq('id', id).eq('workspace_id', workspace).not('approved_at', 'is', null).is('posted_at', null).select('id')
  if (error) dbError(error, 'mark post as posted')
  if (!data!.length) throw createError({ statusCode: 409, message: 'This post needs an OK before it goes out.' })
  return { title: one(row!.campaigns)!.title, network: row!.network }
}

/** It was not posted after all. The OK stays, unless it would go out with another picture now: then it needs a new one. */
export async function unmarkPosted(event: H3Event, ws: Workspace, id: string): Promise<{ title: string }> {
  const { workspace, rows: [row] } = await openPosts(event, ws, [id])
  const samePicture = (pictureRow(row!)?.id ?? null) === row!.approved_picture
  const { error } = await useAdminSupabase(event).from('brand_posts').update({ posted_at: null, posted_by: null, posted_link: null, ...(samePicture ? {} : { approved_at: null, approved_by: null }) }).eq('id', id).eq('workspace_id', workspace)
  if (error) dbError(error, 'unmark post')
  return { title: one(row!.campaigns)!.title }
}
