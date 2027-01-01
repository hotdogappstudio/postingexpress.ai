import type { H3Event } from 'h3'
import { BRAND_AI_LIMITS } from '../../shared/utils/brandAi'
import { CAMPAIGN_TYPE_IDS, campaignTitle, correctReport, offerOver, MAX_CAMPAIGN_PHOTOS, MAX_POSTS_AT_ONCE, POST_TONES, type CampaignIdea, type CampaignType, type PictureShape, type PostNetwork, type PostTweak, type ProductReport } from '../../shared/utils/campaigns'
import { AI_JOB_COLUMNS, aiNotReady, aiReady, aiUsed, runAiJob, SayToCustomer, startAiJob, type AiJobRow } from './ai/jobs'
import { makePicture, picturePrompt } from './ai/picture'
import { ownerWords, postRules, promotes, writeHashtags, writeIdeas, writePosts } from './ai/postWriter'
import { readProduct } from './ai/productReader'
import { brandInUse, getBrain } from './brandBrain.service'
import { brandNotFound, workspaceId } from './brands.service'
import { addPicture, cleanPicture, PICTURE_COLUMNS, pictureOf, readPicture, removeFile, removePicture, requireRoomForPicture, storePicture, withAddresses, type PictureRow } from './brandPictures.service'

/**
 * Campaigns and their posts (supabase/migrations/20270223000100_campaigns.sql, 20270225000100_campaign_product.sql for the photos, 20270226000100_campaign_offer.sql for the offer,
 * 20270227000100_network_pictures.sql for a picture of one network). The same rules as brandBrain.service.ts: callers check the permission, and every read and write names the workspace of the person who
 * asks, so the campaign of another account is simply "not found". Nothing here sends a post anywhere.
 */

interface CampaignRow { id: string; brand_id: string; title: string; brief: string; confirmed: string; product: ProductReport | null; link: string | null; picture_id: string | null; ideas: CampaignIdea[]; idea: number | null; offer: string; offer_ends: string | null; write_for: Campaign['writeFor'] }
interface PostRow { id: string; market_id: string | null; country: MarketCountry; language: MarketLanguage; network: PostNetwork; text: string; doubt: string; updated_at: string; approved_at: string | null; planned_at: string | null; posted_at: string | null; posted_link: string | null; promotes: boolean }
const CAMPAIGN_COLUMNS = 'id, brand_id, title, brief, confirmed, product, link, picture_id, ideas, idea, offer, offer_ends, write_for'
const POST_COLUMNS = 'id, market_id, country, language, network, text, doubt, updated_at, approved_at, planned_at, posted_at, posted_link, promotes'
const PHOTO_COLUMNS = `brand_pictures!campaign_photos_picture_id_brand_id_fkey(${PICTURE_COLUMNS})`
const NETWORK_COLUMNS = `network, brand_pictures!campaign_network_pictures_picture_id_brand_id_fkey(${PICTURE_COLUMNS})`
const networkRows = (data: unknown) => (data as { network: PostNetwork; brand_pictures: PictureRow | PictureRow[] }[]).map(r => ({ network: r.network, picture: [r.brand_pictures].flat()[0]! }))
const photoRows = (data: unknown) => (data as { brand_pictures: PictureRow | PictureRow[] }[]).flatMap(r => r.brand_pictures)
/** Pictures of the brand shown to choose from. */
const PICTURES_SHOWN = 24
/** A job that takes longer than this was cut off (the database closes it for good at the next start). */
const STUCK_MS = 20 * 60_000

const campaignNotFound = () => createError({ statusCode: 404, message: 'Campaign not found.' })
const postNotFound = () => createError({ statusCode: 404, message: 'This post is no longer there. Please refresh the page.' })
const postIsOut = () => createError({ statusCode: 409, message: 'This post is marked as posted. Take that back first.' })
const marketGone = () => createError({ statusCode: 404, message: 'This market is no longer there. Please refresh the page.' })

/** The campaign, for a change to it. Its brand must be in use: an archived brand can be read but not changed. */
async function campaignInUse(event: H3Event, ws: Workspace, id: string) {
  const workspace = await workspaceId(event, ws.accountId)
  const { data, error } = await useAdminSupabase(event).from('campaigns').select(CAMPAIGN_COLUMNS).eq('id', id).eq('workspace_id', workspace).maybeSingle()
  if (error) dbError(error, 'load campaign')
  if (!data) throw campaignNotFound()
  const campaign = data as CampaignRow
  return { campaign, brand: await brandInUse(event, ws, campaign.brand_id) }
}

async function saveCampaign(event: H3Event, campaign: { id: string }, brand: { workspace: string }, patch: Record<string, unknown>): Promise<void> {
  const { error } = await useAdminSupabase(event).from('campaigns').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', campaign.id).eq('workspace_id', brand.workspace)
  // The idea that was chosen is not in the list any more: new ideas were made meanwhile.
  if (error?.code === '23514') throw createError({ statusCode: 409, message: 'These ideas have changed. Please refresh the page.' })
  if (error) dbError(error, 'save campaign')
}

export async function listCampaigns(event: H3Event, ws: Workspace): Promise<CampaignSummary[]> {
  const workspace = await workspaceId(event, ws.accountId)
  const { data, error } = await useServerSupabase(event).from('campaigns')
    .select('id, title, brand_id, created_at, brands!campaigns_brand_id_workspace_id_fkey(name), brand_pictures!campaigns_picture_id_brand_id_fkey(path), brand_posts(count)').eq('workspace_id', workspace).order('created_at', { ascending: false }).limit(200)
  if (error) dbError(error, 'load campaigns')
  // An embedded row comes alone or in a list, depending on the key it hangs on.
  const one = <T>(v: T | T[] | null): T | undefined => (Array.isArray(v) ? v[0] : v ?? undefined)
  const rows = data as unknown as { id: string; title: string; brand_id: string; created_at: string; brands: { name: string } | { name: string }[]; brand_pictures: { path: string } | { path: string }[] | null; brand_posts: { count: number }[] }[]
  const pictures = rows.flatMap((r) => { const p = one(r.brand_pictures); return p ? [{ id: r.id, path: p.path, width: 1, height: 1, source: 'upload' as const }] : [] })
  const url = new Map((await withAddresses(pictures)).map(p => [p.id, p.url]))
  return rows.map(r => ({ id: r.id, title: r.title, brandId: r.brand_id, brandName: one(r.brands)?.name ?? '', pictureUrl: url.get(r.id) ?? null, posts: r.brand_posts[0]?.count ?? 0, createdAt: r.created_at }))
}

const toJob = (j: AiJobRow): CampaignJob => {
  const stuck = j.status === 'running' && Date.now() - Date.parse(j.created_at) > STUCK_MS
  return {
    status: stuck ? 'failed' : j.status, error: stuck ? phrase('This took too long and was stopped. Please try again.') : j.error,
    post: typeof j.result.post === 'string' ? j.result.post : null, missed: Array.isArray(j.result.missed) ? j.result.missed as CampaignJob['missed'] : []
  }
}

/** Everything the campaign's page shows. Read as the customer, so the database checks the seat too. */
export async function getCampaign(event: H3Event, ws: Workspace, id: string): Promise<Campaign> {
  const db = useServerSupabase(event)
  const workspace = await workspaceId(event, ws.accountId)
  // The jobs are read before what they make. The other way round, a job that ends in between is "done" while its result
  // is not in the answer, and the page stops asking.
  const lastJob = (kind: CampaignAiKind) => db.from('brand_ai_jobs').select(AI_JOB_COLUMNS).eq('workspace_id', workspace).eq('kind', kind).eq('result->>campaign', id).order('created_at', { ascending: false }).limit(1).maybeSingle()
  const [productJob, ideasJob, postsJob, pictureJob, productsUsed, ideasUsed, postsUsed, picturesUsed] = await Promise.all([
    lastJob('product'), lastJob('ideas'), lastJob('posts'), lastJob('picture'),
    aiUsed(event, workspace, 'product'), aiUsed(event, workspace, 'ideas'), aiUsed(event, workspace, 'posts'), aiUsed(event, workspace, 'picture')
  ])
  const { data, error } = await db.from('campaigns').select(CAMPAIGN_COLUMNS).eq('id', id).eq('workspace_id', workspace).maybeSingle()
  if (error) dbError(error, 'load campaign')
  if (!data) throw campaignNotFound()
  const c = data as CampaignRow
  const [brain, posts, pictures, chosen, photos, network] = await Promise.all([
    getBrain(event, ws, c.brand_id),
    db.from('brand_posts').select(POST_COLUMNS).eq('campaign_id', c.id).eq('workspace_id', workspace).order('created_at').order('id'),
    db.from('brand_pictures').select(PICTURE_COLUMNS).eq('brand_id', c.brand_id).eq('workspace_id', workspace).order('created_at', { ascending: false }).limit(PICTURES_SHOWN),
    c.picture_id ? db.from('brand_pictures').select(PICTURE_COLUMNS).eq('id', c.picture_id).eq('workspace_id', workspace).maybeSingle() : null,
    db.from('campaign_photos').select(PHOTO_COLUMNS).eq('campaign_id', c.id).eq('workspace_id', workspace).order('position'),
    db.from('campaign_network_pictures').select(NETWORK_COLUMNS).eq('campaign_id', c.id).eq('workspace_id', workspace)
  ])
  for (const answer of [posts, pictures, chosen, photos, network, productJob, ideasJob, postsJob, pictureJob]) if (answer?.error) dbError(answer.error, 'load campaign')
  const rows = pictures.data as PictureRow[]
  const networks = networkRows(network.data)
  // A picture that is used may be older than the newest ones.
  const used = [chosen?.data as PictureRow | null | undefined, ...networks.map(n => n.picture)].flatMap(p => p ?? [])
  const list = [...used.filter((p, i) => !rows.some(r => r.id === p.id) && used.findIndex(u => u.id === p.id) === i), ...rows]
  const product = photoRows(photos.data)
  // A photo may be older than the newest pictures: then it is asked for as well, but not shown among them.
  const all = await withAddresses([...list, ...product.filter(p => !list.some(r => r.id === p.id))])
  const shown = all.filter(p => list.some(r => r.id === p.id))
  const jobs: Campaign['ai']['jobs'] = {}
  for (const [kind, answer] of [['product', productJob], ['ideas', ideasJob], ['posts', postsJob], ['picture', pictureJob]] as const) if (answer.data) jobs[kind] = toJob(answer.data as AiJobRow)
  return {
    id: c.id, title: c.title, brief: c.brief, link: c.link, brand: { id: brain.brand.id, name: brain.brand.name, archived: !!brain.brand.archivedAt, facts: brain.facts.length },
    picture: shown.find(p => p.id === c.picture_id) ?? null, pictures: shown,
    networkPictures: Object.fromEntries(networks.flatMap((n) => { const p = shown.find(x => x.id === n.picture.id); return p ? [[n.network, p]] : [] })),
    photos: product.flatMap(p => all.find(a => a.id === p.id) ?? []), product: c.product, confirmed: c.confirmed, ideas: c.ideas, idea: c.idea, offer: c.offer ? { text: c.offer, ends: c.offer_ends } : null,
    markets: brain.markets.map(m => ({ id: m.id, country: m.country, language: m.language })), writeFor: c.write_for,
    posts: (posts.data as PostRow[]).map(p => ({ id: p.id, country: p.country, language: p.language, network: p.network, text: p.text, doubt: p.doubt, version: p.updated_at, approvedAt: p.approved_at, plannedAt: p.planned_at, postedAt: p.posted_at, postedLink: p.posted_link, promotes: p.promotes })),
    rules: postRules(brain, ownerWords(c)),
    ai: { ready: aiReady(event), left: { product: Math.max(0, BRAND_AI_LIMITS.product - productsUsed), ideas: Math.max(0, BRAND_AI_LIMITS.ideas - ideasUsed), posts: Math.max(0, BRAND_AI_LIMITS.posts - postsUsed), picture: Math.max(0, BRAND_AI_LIMITS.picture - picturesUsed) }, jobs }
  }
}

export async function addCampaign(event: H3Event, ws: Workspace, input: { brandId: string; brief: string; link: string | null }): Promise<{ id: string; title: string; name: string }> {
  const brand = await brandInUse(event, ws, input.brandId)
  // Started from photos alone: the report on them gives it its name.
  const title = campaignTitle(input.brief) || st(event, 'New campaign')
  const { data, error } = await useAdminSupabase(event).from('campaigns')
    .insert({ brand_id: brand.id, workspace_id: brand.workspace, title, title_waits: !input.brief, brief: input.brief, link: input.link, created_by: ws.user.id }).select('id').single()
  if (error?.code === '23503') throw brandNotFound()
  if (error) dbError(error, 'add campaign')
  return { id: data!.id as string, title, name: brand.name }
}

export async function changeCampaign(event: H3Event, ws: Workspace, id: string, input: { title?: string; brief?: string; link?: string | null; confirmed?: string; product?: Parameters<typeof correctReport>[1]; idea?: number | null; pictureId?: string | null }): Promise<void> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  if (input.pictureId) await pictureOf(event, brand, input.pictureId)
  if (typeof input.idea === 'number' && promotes(campaign.ideas[input.idea])) requireOffer(campaign)
  const { pictureId, product, ...rest } = input
  if (product && !campaign.product) throw createError({ statusCode: 409, message: 'There is no report yet. Please refresh the page.' })
  await saveCampaign(event, campaign, brand, {
    ...rest, ...(product ? { product: correctReport(campaign.product!, product) } : {}), ...(input.title && input.title !== campaign.title ? { title_waits: false } : {}), ...(pictureId !== undefined ? { picture_id: pictureId } : {})
  })
}

/** The campaign and its posts are gone. Its pictures stay with the brand. */
export async function removeCampaign(event: H3Event, ws: Workspace, id: string): Promise<{ title: string }> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  const { error } = await useAdminSupabase(event).from('campaigns').delete().eq('id', campaign.id).eq('workspace_id', brand.workspace)
  if (error) dbError(error, 'remove campaign')
  return { title: campaign.title }
}

// ---------- The photos of the product, and the report on them ----------

const tooManyPhotos = () => sayError(409, 'A campaign can have up to {limit} photos. Take one off to add another.', { limit: MAX_CAMPAIGN_PHOTOS })

export async function addCampaignPhoto(event: H3Event, ws: Workspace, id: string, file: Buffer): Promise<void> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  const db = useAdminSupabase(event)
  const { count, error } = await db.from('campaign_photos').select('picture_id', { count: 'exact', head: true }).eq('campaign_id', campaign.id).eq('workspace_id', brand.workspace)
  if (error) dbError(error, 'count campaign photos')
  if (count! >= MAX_CAMPAIGN_PHOTOS) throw tooManyPhotos()
  const picture = await addPicture(event, ws.accountId, brand, file)
  const { error: addError } = await db.rpc('add_campaign_photo', { p_workspace: brand.workspace, p_campaign: campaign.id, p_picture: picture })
  if (!addError) return
  // Two came at the same moment, or the campaign is gone: nobody asked for this picture on its own.
  await removePicture(event, brand, picture)
  if (addError.message === 'photos_full') throw tooManyPhotos()
  if (addError.message === 'no_campaign') throw campaignNotFound()
  dbError(addError, 'add campaign photo')
}

export async function removeCampaignPhoto(event: H3Event, ws: Workspace, id: string, pictureId: string): Promise<void> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  const { error } = await useAdminSupabase(event).from('campaign_photos').delete().eq('campaign_id', campaign.id).eq('picture_id', pictureId).eq('workspace_id', brand.workspace)
  if (error) dbError(error, 'remove campaign photo')
}

export async function startProduct(event: H3Event, ws: Workspace, id: string): Promise<{ title: string }> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  const { data, error } = await useAdminSupabase(event).from('campaign_photos').select(PHOTO_COLUMNS).eq('campaign_id', campaign.id).eq('workspace_id', brand.workspace).order('position')
  if (error) dbError(error, 'load campaign photos')
  const photos = await withAddresses(photoRows(data))
  if (!photos.length) throw createError({ statusCode: 409, message: 'Add a photo of your product first.' })
  const brain = await getBrain(event, ws, brand.id)
  const language = uiLanguage(requestUiLanguage(event))?.name ?? 'English'
  const job = await startAiJob(event, brand, 'product', { campaign: campaign.id })
  runAiJob(event, job, { accountId: ws.accountId, feature: 'post_product' }, async () => {
    const { report, title } = await readProduct(brain, campaign, language, photos)
    const { error: saveError } = await useAdminSupabase().rpc('finish_campaign_product', { p_job: job.id, p_campaign: campaign.id, p_product: report, p_title: title })
    if (saveError) throw new Error(saveError.message)
  })
  return { title: campaign.title }
}

/** Ideas and posts need something to be about: the owner's words, or the report on the photos. */
function requireSubject(c: CampaignRow): void {
  if (!ownerWords(c) && !c.product) throw createError({ statusCode: 409, message: 'Say what you want to post about, or have the AI look at your photos first.' })
}

// ---------- The picture ----------

/** An uploaded picture is the campaign's picture at once: that is why it was uploaded. */
export async function uploadCampaignPicture(event: H3Event, ws: Workspace, id: string, file: Buffer, network?: PostNetwork): Promise<void> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  const picture = await addPicture(event, ws.accountId, brand, file)
  if (network) await saveNetworkPicture(event, campaign, brand, network, picture)
  else await saveCampaign(event, campaign, brand, { picture_id: picture })
}

async function saveNetworkPicture(event: H3Event, campaign: { id: string }, brand: { id: string; workspace: string }, network: PostNetwork, picture: string): Promise<void> {
  const { error } = await useAdminSupabase(event).from('campaign_network_pictures').upsert({ campaign_id: campaign.id, network, picture_id: picture, brand_id: brand.id, workspace_id: brand.workspace }, { onConflict: 'campaign_id,network' })
  if (error) dbError(error, 'save network picture')
}

/** A picture of its own for one network. Null: it uses the campaign's again. Either way its posts need a new OK (network_picture_changed). */
export async function chooseNetworkPicture(event: H3Event, ws: Workspace, id: string, network: PostNetwork, pictureId: string | null): Promise<void> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  if (pictureId) return saveNetworkPicture(event, campaign, brand, network, (await pictureOf(event, brand, pictureId)).id)
  const { error } = await useAdminSupabase(event).from('campaign_network_pictures').delete().eq('campaign_id', campaign.id).eq('network', network).eq('workspace_id', brand.workspace)
  if (error) dbError(error, 'remove network picture')
}

/** The id of the picture a network's posts go out with. */
async function pictureIdFor(event: H3Event, campaign: CampaignRow, brand: { workspace: string }, network?: PostNetwork): Promise<string | null> {
  if (!network) return campaign.picture_id
  const { data, error } = await useAdminSupabase(event).from('campaign_network_pictures').select('picture_id').eq('campaign_id', campaign.id).eq('network', network).eq('workspace_id', brand.workspace).maybeSingle()
  if (error) dbError(error, 'load network picture')
  return (data?.picture_id as string | undefined) ?? campaign.picture_id
}

export async function removeCampaignPicture(event: H3Event, ws: Workspace, id: string, pictureId: string): Promise<void> {
  const { brand } = await campaignInUse(event, ws, id)
  await removePicture(event, brand, pictureId)
}

/** A picture made by the AI is only put with the others: a person looks at it and chooses it, or not. */
export async function startPicture(event: H3Event, ws: Workspace, id: string, input: { wish: string; shape: PictureShape; fromPicture: boolean; network?: PostNetwork }): Promise<{ title: string }> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  if (!aiReady(event)) throw aiNotReady()
  const from = input.fromPicture ? await pictureIdFor(event, campaign, brand, input.network) : null
  if (input.fromPicture && !from) throw createError({ statusCode: 409, message: 'Add a photo of your product first.' })
  await requireRoomForPicture(event, brand)
  const photo = from ? await pictureOf(event, brand, from) : null
  const { brand: about } = await getBrain(event, ws, brand.id)
  const job = await startAiJob(event, brand, 'picture', { campaign: campaign.id })
  runAiJob(event, job, { accountId: ws.accountId, feature: 'post_picture' }, async () => {
    const made = await cleanPicture(await makePicture(picturePrompt(input.wish, about, !!photo), input.shape, photo && await readPicture(photo.path)))
    const path = await storePicture(ws.accountId, brand.id, made.data)
    const { data, error } = await useAdminSupabase().rpc('finish_brand_picture', { p_job: job.id, p_path: path, p_width: made.width, p_height: made.height })
    if (error || !data) await removeFile(path)
    if (error) throw new Error(error.message)
  })
  return { title: campaign.title }
}

// ---------- The offer ----------

/** Over in every country we write for: the clocks of Thailand, Vietnam and Jakarta are the last. */
const offerGone = (c: CampaignRow) => !c.offer || offerOver(c.offer_ends, 'TH', Date.now())
function requireOffer(c: CampaignRow): void {
  if (!c.offer) throw createError({ statusCode: 409, message: 'Confirm your offer first. A promotional post needs one.' })
  if (offerGone(c)) throw createError({ statusCode: 409, message: 'Your offer has ended. Confirm a new one first.' })
}

/** Callers have checked that the person may approve posts. The OK of promotional posts goes when the offer changes (campaign_offer_changed). */
export async function confirmOffer(event: H3Event, ws: Workspace, id: string, offer: { text: string; ends: string | null }): Promise<{ title: string }> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  if (offerOver(offer.ends, 'TH', Date.now())) throw createError({ statusCode: 422, message: 'The last day of the offer is over already.' })
  await saveCampaign(event, campaign, brand, { offer: offer.text, offer_ends: offer.ends, offer_confirmed_at: new Date().toISOString(), offer_confirmed_by: ws.user.id })
  return { title: campaign.title }
}

export async function removeOffer(event: H3Event, ws: Workspace, id: string): Promise<{ title: string }> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  // A promotional idea cannot stay chosen without its offer.
  await saveCampaign(event, campaign, brand, { offer: '', offer_ends: null, offer_confirmed_at: null, offer_confirmed_by: null, ...(promotes(briefOf(campaign).idea) ? { idea: null } : {}) })
  return { title: campaign.title }
}

// ---------- Ideas ----------

/** One idea of each kind, or only of one: then the others stay. A promotional one only with an offer. */
export async function startIdeas(event: H3Event, ws: Workspace, id: string, type: CampaignType | null): Promise<{ title: string }> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  requireSubject(campaign)
  if (type === 'promotional') requireOffer(campaign)
  const types = type ? [type] : CAMPAIGN_TYPE_IDS.filter(t => t !== 'promotional' || !offerGone(campaign))
  const before = type ? campaign.ideas.find(i => i.type === type) : undefined
  const brain = await getBrain(event, ws, brand.id)
  const language = uiLanguage(requestUiLanguage(event))?.name ?? 'English'
  const picture = campaign.picture_id ? (await withAddresses([await pictureOf(event, brand, campaign.picture_id)]))[0]?.url ?? null : null
  const job = await startAiJob(event, brand, 'ideas', { campaign: campaign.id })
  runAiJob(event, job, { accountId: ws.accountId, feature: 'post_ideas' }, async () => {
    const { ideas: made, shows } = await writeIdeas(brain, campaign, language, picture, types, before ? `${before.title}. ${before.angle}` : '')
    if (!made.length) throw new Error('The AI gave no idea we could use.')
    const ideas = type ? CAMPAIGN_TYPE_IDS.flatMap(t => (t === type ? made : campaign.ideas.filter(i => i.type === t))) : made
    const { error } = await useAdminSupabase().rpc('finish_campaign_ideas', { p_job: job.id, p_campaign: campaign.id, p_ideas: ideas, p_shows: shows })
    if (error) throw new Error(error.message)
  })
  return { title: campaign.title }
}

// ---------- Posts ----------

const briefOf = (c: CampaignRow) => ({ brief: c.brief, confirmed: c.confirmed, product: c.product, offer: c.offer, offer_ends: c.offer_ends, link: c.link, idea: c.idea === null ? null : c.ideas[c.idea] ?? null })

/** Writes the posts that are not there yet, one request to the AI for each market. */
export async function startPosts(event: H3Event, ws: Workspace, id: string, input: { markets: string[]; networks: PostNetwork[] }): Promise<{ title: string; count: number }> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  if (!aiReady(event)) throw aiNotReady()
  requireSubject(campaign)
  const brain = await getBrain(event, ws, brand.id)
  const markets = brain.markets.filter(m => input.markets.includes(m.id))
  if (markets.length !== input.markets.length) throw marketGone()
  const about = briefOf(campaign)
  if (promotes(about.idea)) {
    requireOffer(campaign)
    if (markets.some(m => offerOver(campaign.offer_ends, m.country, Date.now()))) throw createError({ statusCode: 409, message: 'Your offer has ended. Confirm a new one first.' })
  }
  const { data: there, error } = await useAdminSupabase(event).from('brand_posts').select('country, language, network').eq('campaign_id', campaign.id).eq('workspace_id', brand.workspace)
  if (error) dbError(error, 'load posts')
  const work = markets.map(market => ({ market, networks: input.networks.filter(n => !there!.some(p => p.country === market.country && p.language === market.language && p.network === n)) })).filter(w => w.networks.length)
  const count = work.reduce((n, w) => n + w.networks.length, 0)
  if (!count) throw createError({ statusCode: 409, message: 'These posts are already written. Delete one to have it written from the start.' })
  if (count > MAX_POSTS_AT_ONCE) throw sayError(422, 'Please write up to {limit} posts at once.', { limit: MAX_POSTS_AT_ONCE })
  const left = BRAND_AI_LIMITS.posts - await aiUsed(event, brand.workspace, 'posts')
  if (left > 0 && count > left) throw sayError(429, 'You have {left} posts left this month, and this would write {count}. Choose fewer markets or networks.', { left, count })

  const job = await startAiJob(event, brand, 'posts', { campaign: campaign.id, promotes: promotes(about.idea) }, count)
  runAiJob(event, job, { accountId: ws.accountId, feature: 'posts' }, async () => {
    const limit = createLimit(3)
    const problems: unknown[] = []
    const missed: { country: string; language: string }[] = []
    const written = await Promise.all(work.map(w => limit(async () => {
      const { country, language } = w.market
      try {
        const posts = await writePosts(brain, w.market, about, w.networks)
        if (posts.length < w.networks.length) missed.push({ country, language })
        return posts.map(p => ({ country, language, ...p }))
      } catch (err) {
        // The other markets go on. What went wrong is in the log, and the page names the market.
        console.error(`[campaigns] ${job.id} ${country} ${language}:`, (err as Error).message)
        problems.push(err)
        missed.push({ country, language })
        return []
      }
    })))
    const posts = written.flat()
    if (!posts.length) throw problems[0] ?? new SayToCustomer(phrase('Something went wrong while the AI was working. Please try again.'))
    const { error: saveError } = await useAdminSupabase().rpc('finish_campaign_posts', { p_job: job.id, p_campaign: campaign.id, p_posts: posts, p_missed: missed })
    if (saveError) throw new Error(saveError.message)
  })
  return { title: campaign.title, count }
}

/** A post a person writes without the AI. */
export async function addOwnPost(event: H3Event, ws: Workspace, id: string, input: { market: string; network: PostNetwork; text: string }): Promise<{ title: string }> {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  const db = useAdminSupabase(event)
  const { data: market, error } = await db.from('brand_markets').select('id, country, language').eq('id', input.market).eq('brand_id', brand.id).eq('workspace_id', brand.workspace).maybeSingle()
  if (error) dbError(error, 'load brand market')
  if (!market) throw marketGone()
  const { error: addError } = await db.from('brand_posts').insert({ brand_id: brand.id, workspace_id: brand.workspace, campaign_id: campaign.id, market_id: market.id, country: market.country, language: market.language, network: input.network, text: input.text })
  if (addError?.code === '23505') throw createError({ statusCode: 409, message: 'This campaign already has a post for this market and network. Change that one.' })
  if (addError) dbError(addError, 'add post')
  return { title: campaign.title }
}

async function postInUse(event: H3Event, ws: Workspace, id: string, postId: string) {
  const { campaign, brand } = await campaignInUse(event, ws, id)
  const { data, error } = await useAdminSupabase(event).from('brand_posts').select(POST_COLUMNS).eq('id', postId).eq('campaign_id', campaign.id).eq('workspace_id', brand.workspace).maybeSingle()
  if (error) dbError(error, 'load post')
  if (!data) throw postNotFound()
  return { campaign, brand, post: data as PostRow }
}

/** A changed text needs a new OK: the database takes the old one away (brand_post_changed). */
export async function savePost(event: H3Event, ws: Workspace, id: string, postId: string, text: string): Promise<{ title: string }> {
  const { campaign, brand, post } = await postInUse(event, ws, id, postId)
  const { data, error } = await useAdminSupabase(event).from('brand_posts').update({ text, doubt: '', updated_at: new Date().toISOString() }).eq('id', post.id).eq('workspace_id', brand.workspace).select('id').maybeSingle()
  if (error?.message === 'post_posted') throw postIsOut()
  if (error) dbError(error, 'save post')
  if (!data) throw postNotFound()
  return { title: campaign.title }
}

export async function removePost(event: H3Event, ws: Workspace, id: string, postId: string): Promise<{ title: string }> {
  const { campaign, brand, post } = await postInUse(event, ws, id, postId)
  const { error } = await useAdminSupabase(event).from('brand_posts').delete().eq('id', post.id).eq('workspace_id', brand.workspace)
  if (error) dbError(error, 'remove post')
  return { title: campaign.title }
}

/** One post again: as the person asks, in another tone with one press, or only with other hashtags. */
export async function startRewrite(event: H3Event, ws: Workspace, id: string, postId: string, input: { wish: string; tweak: PostTweak | null }): Promise<{ title: string }> {
  const { campaign, brand, post } = await postInUse(event, ws, id, postId)
  if (post.posted_at) throw postIsOut()
  const brain = await getBrain(event, ws, brand.id)
  const market = brain.markets.find(m => m.country === post.country && m.language === post.language)
  if (!market) throw createError({ statusCode: 409, message: 'Your brand no longer has this market. Add it again in the Brand Brain to have this post written.' })
  const about = briefOf(campaign)
  const onlyTags = input.tweak === 'hashtags'
  if (!onlyTags && promotes(about.idea)) requireOffer(campaign)
  const wish = [POST_TONES.find(t => t.id === input.tweak)?.ai, input.wish].filter(Boolean).join('\n')
  // With other hashtags it is still the same text: what it promotes and what has to be checked stay with it.
  const job = await startAiJob(event, brand, 'posts', { campaign: campaign.id, post: post.id, promotes: onlyTags ? post.promotes : promotes(about.idea) })
  runAiJob(event, job, { accountId: ws.accountId, feature: 'posts' }, async () => {
    const [made] = onlyTags ? [{ text: await writeHashtags(brain, market, post.network, post.text), doubt: post.doubt }] : await writePosts(brain, market, about, [post.network], { now: post.text, wish })
    if (!made) throw new Error('The AI gave no post we could use.')
    const { error } = await useAdminSupabase().rpc('finish_post_rewrite', { p_job: job.id, p_post: post.id, p_was: post.text, p_text: made.text, p_doubt: made.doubt })
    if (error) throw new Error(error.message)
  })
  return { title: campaign.title }
}
