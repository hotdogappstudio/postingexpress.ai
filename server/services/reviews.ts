import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import type { H3Event } from 'h3'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Staff } from '../utils/staff'

/**
 * Customer reviews: reading them for the public pages, and saving one (by the customer in the dashboard, or by staff
 * in the admin area).
 *
 * The files of a review (profile picture, photos, video) never pass through our server: the browser makes them
 * smaller and sends them straight to storage, to a one-time address handed out here. So nothing about a file can be
 * trusted until it has been looked at where it landed. That happens when the review is saved: every new file must be
 * in the person's own folder, be of the kind its name says, be small enough and really be that kind of file. A file
 * that fails is deleted. Whatever is in the folder and not used by the saved review is deleted too, so replacing or
 * removing a photo or video never leaves the old file behind.
 */

const COLUMNS = 'id, account_id, user_id, source, name, role, rating, text, translation, photos, video_url, video_path, video_poster_path, video_seconds, video_bytes, avatar_path, status, on_home, position, created_at, updated_at, published_at, updated_by'
export const REVIEW_COLUMNS = COLUMNS

interface StoredPhoto { path: string; thumb: string; width: number; height: number; bytes: number }

export interface ReviewRow {
  id: string
  account_id: string
  user_id: string
  source: 'customer' | 'staff'
  name: string
  role: string
  rating: number
  text: string
  translation: string
  photos: StoredPhoto[] | null
  video_url: string | null
  video_path: string | null
  video_poster_path: string | null
  video_seconds: number | null
  video_bytes: number | null
  avatar_path: string | null
  status: ReviewStatus
  on_home: boolean
  position: number
  created_at: string
  updated_at: string
  published_at: string | null
  updated_by: string
}

// ---------- Reading ----------

/** The public address of the bucket the review files are in. A file's address is this, a slash, and its path. */
export const reviewsBase = (event?: H3Event) =>
  `${String(useRuntimeConfig(event).supabase.url).replace(/\/$/, '')}/storage/v1/object/public/${REVIEWS_BUCKET}`

const photosOf = (row: Pick<ReviewRow, 'photos'>): StoredPhoto[] =>
  (Array.isArray(row.photos) ? row.photos : []).filter(p => p && typeof p.path === 'string' && typeof p.thumb === 'string')

function videoOf(row: ReviewRow, base: string): ReviewVideo | null {
  if (row.video_path) {
    return {
      path: row.video_path, url: `${base}/${row.video_path}`,
      posterPath: row.video_poster_path, poster: row.video_poster_path ? `${base}/${row.video_poster_path}` : null,
      link: null, site: null, embed: null, seconds: row.video_seconds
    }
  }
  const link = row.video_url ? reviewVideoLink(row.video_url) : null
  if (!link) return null
  return { path: null, url: null, posterPath: null, poster: link.poster, link: link.url, site: link.site, embed: link.embed, seconds: null }
}

/** A review as the public pages show it. `light` leaves the photos and the video out (the home page never shows them). */
export function toPublicReview(row: ReviewRow, base: string, light = false): PublicReview {
  const photos = photosOf(row)
  const video = videoOf(row, base)
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    rating: row.rating,
    text: row.text,
    translation: row.translation,
    avatar: row.avatar_path ? `${base}/${row.avatar_path}` : null,
    avatarPath: row.avatar_path,
    kind: reviewKind({ photos, video }),
    photos: light ? [] : photos.map(p => ({ path: p.path, thumb: p.thumb, url: `${base}/${p.path}`, thumbUrl: `${base}/${p.thumb}`, width: p.width, height: p.height })),
    video: light ? null : video,
    date: row.published_at ?? row.created_at
  }
}

export const toMyReview = (row: ReviewRow, base: string): MyReview => ({ ...toPublicReview(row, base), status: row.status, source: row.source })

// The public pages must never wait on this or break because of it: the published reviews are read in one go and kept
// in memory for a minute, a slow database is given up on after two seconds, and when nothing can be read the pages
// simply show no reviews.
const KEEP_MS = 60_000
const GIVE_UP_MS = 2000
const NONE: SiteReviews = { summary: { count: 0, average: 0, faces: [] }, reviews: [] }

let kept: { at: number; home: SiteReviews; page: SiteReviews } | null = null
let reading: Promise<void> | null = null

async function read(event: H3Event): Promise<void> {
  const { data, error } = await useAdminSupabase(event).from('site_reviews').select(COLUMNS)
    .eq('status', 'published').order('position').order('published_at', { ascending: false }).limit(500)
  if (error) throw new Error(error.message)
  const rows = data as unknown as ReviewRow[]
  const base = reviewsBase(event)
  const summary: ReviewSummary = {
    ...reviewScore(rows.map(r => r.rating)),
    faces: rows.slice(0, 5).map(r => ({ name: r.name, avatar: r.avatar_path ? `${base}/${r.avatar_path}` : null }))
  }
  kept = {
    at: Date.now(),
    home: { summary, reviews: rows.filter(r => r.on_home).slice(0, REVIEW_LIMITS.home).map(r => toPublicReview(r, base, true)) },
    page: { summary, reviews: rows.map(r => toPublicReview(r, base)) }
  }
}

function refresh(event: H3Event): Promise<void> {
  reading ??= read(event)
    .catch((err) => {
      console.error('[reviews] read published reviews:', (err as Error).message)
      // Not asked again for a minute, so a database that is down does not slow every page.
      kept = { at: Date.now(), home: kept?.home ?? NONE, page: kept?.page ?? NONE }
    })
    .finally(() => { reading = null })
  return reading
}

/** The published reviews: the ones ticked for the home page (without photos and video), or all of them. */
export async function siteReviews(event: H3Event, where: 'home' | 'page'): Promise<SiteReviews> {
  if (!isSupabaseConfigured(event)) return NONE
  if (!kept) {
    await Promise.race([refresh(event), new Promise<void>(resolve => setTimeout(resolve, GIVE_UP_MS))])
    if (!kept) return NONE
  } else if (Date.now() - kept.at > KEEP_MS) {
    // The page gets what is in memory now; the next one gets the fresh copy.
    const job = refresh(event)
    event.waitUntil?.(job)
  }
  return kept[where]
}

/** After a change to what is published: the next page view reads the database again. */
export function forgetSiteReviews(): void {
  kept = null
}

/** One person's review, or null. */
export async function reviewOf(event: H3Event, userId: string): Promise<ReviewRow | null> {
  const { data, error } = await useAdminSupabase(event).from('site_reviews').select(COLUMNS).eq('user_id', userId).maybeSingle()
  if (error) dbError(error, 'load review')
  return (data as unknown as ReviewRow | null) ?? null
}

// ---------- The thank-you credit ----------

/**
 * Adds the thank-you credit for a review (see REVIEW_REWARD) to an account. Called when staff approve a review.
 * 'already': this account got it before, so nothing was added. That is decided in the database, which is what makes
 * it once per account whatever happens to the review afterwards.
 * Never fails the approval it is part of: 'failed' is told to staff, who can add the credit by hand.
 */
export async function giveReviewReward(event: H3Event, accountId: string): Promise<'given' | 'already' | 'failed'> {
  // A scan credit is of no use here while the SEO parts are switched off, and the customer is promised none.
  if (!SEO_FEATURES_LIVE) return 'already'
  try {
    const { data, error } = await useAdminSupabase(event).rpc('grant_reward_credit', { p_user: accountId, p_kind: REVIEW_REWARD.kind, p_ref: REVIEW_REWARD.ref })
    if (error) throw new Error(error.message)
    if (data === -2) return 'already'
    if (typeof data !== 'number' || data < 1) throw new Error(`unexpected answer: ${String(data)}`)
    return 'given'
  } catch (err) {
    console.error('[reviews] thank-you credit:', (err as Error).message)
    return 'failed'
  }
}

/** Whether this account already got its thank-you credit. */
export async function reviewRewardGiven(event: H3Event, accountId: string): Promise<boolean> {
  const { data, error } = await useAdminSupabase(event).from('credit_ledger').select('id')
    .eq('user_id', accountId).eq('reason', 'reward').eq('ref', REVIEW_REWARD.ref).limit(1)
  if (error) dbError(error, 'load review reward')
  return data.length > 0
}

// ---------- Files ----------

/**
 * The folder one person's review files are in. Made from their id and a secret, so the public address of a photo
 * says nothing about whose account it is, and nobody can work out someone else's folder.
 */
export const reviewFolder = (event: H3Event, userId: string): string =>
  createHash('sha256').update(`reviews:${userId}:${useRuntimeConfig(event).supabase.serviceKey}`).digest('hex').slice(0, 24)

const usedPaths = (row: ReviewRow | null): Set<string> => new Set(row
  ? [row.avatar_path, row.video_path, row.video_poster_path, ...photosOf(row).flatMap(p => [p.path, p.thumb])].filter((p): p is string => !!p)
  : [])

/** Deletes every file in a person's folder that is not on the `keep` list. Never fails the request it is part of. */
async function sweepFolder(db: SupabaseClient, folder: string, keep: Set<string>): Promise<void> {
  try {
    const bucket = db.storage.from(REVIEWS_BUCKET)
    const { data, error } = await bucket.list(folder, { limit: 200 })
    if (error) throw new Error(error.message)
    const gone = (data ?? []).map(f => `${folder}/${f.name}`).filter(p => !keep.has(p))
    if (!gone.length) return
    const { error: removeError } = await bucket.remove(gone)
    if (removeError) throw new Error(removeError.message)
  } catch (err) {
    console.error('[reviews] clear unused files:', (err as Error).message)
  }
}

export const reviewFilesSchema = z.object({
  files: z.array(z.object({
    kind: z.enum(['avatar', 'photo', 'video']),
    type: z.enum(['webp', 'jpeg']).default('webp'),
    poster: z.enum(['webp', 'jpeg']).nullable().default(null)
  })).min(1).max(REVIEW_LIMITS.photos + 1)
})

/**
 * One-time upload addresses for the files of a review that is about to be saved. What was sent before and never
 * saved (a form that was closed half-way) is cleared first, so one person can never fill storage.
 */
export async function reviewTickets(event: H3Event, userId: string, files: z.output<typeof reviewFilesSchema>['files']): Promise<ReviewTicket[]> {
  const count = (kind: string) => files.filter(f => f.kind === kind).length
  if (count('avatar') > 1 || count('video') > 1 || count('photo') > REVIEW_LIMITS.photos || (count('photo') && count('video'))) {
    throw sayError(422, 'A review can have one profile picture and up to {photos} photos or one video.', { photos: REVIEW_LIMITS.photos })
  }
  const db = useAdminSupabase(event)
  const bucket = db.storage.from(REVIEWS_BUCKET)
  const folder = reviewFolder(event, userId)
  await sweepFolder(db, folder, usedPaths(await reviewOf(event, userId)))

  const sign = async (path: string) => {
    const { data, error } = await bucket.createSignedUploadUrl(path, { upsert: true })
    if (error || !data) dbError(error, 'prepare review upload')
    return { path, url: data.signedUrl }
  }
  const image = (t: 'webp' | 'jpeg'): ReviewFileType => (t === 'jpeg' ? 'image/jpeg' : 'image/webp')
  return Promise.all(files.map(async (f): Promise<ReviewTicket> => {
    const key = randomBytes(6).toString('hex')
    if (f.kind === 'avatar') return { ...await sign(reviewFilePath(folder, 'avatar', key, image(f.type))), extra: null }
    if (f.kind === 'photo') return { ...await sign(reviewFilePath(folder, 'photo', key, image(f.type))), extra: await sign(reviewFilePath(folder, 'thumb', key, image(f.type))) }
    return { ...await sign(reviewFilePath(folder, 'video', key, 'video/mp4')), extra: f.poster ? await sign(reviewFilePath(folder, 'poster', key, image(f.poster))) : null }
  }))
}

async function fileInfo(db: SupabaseClient, path: string): Promise<{ size: number; type: string } | null> {
  const { data, error } = await db.storage.from(REVIEWS_BUCKET).info(path)
  if (error || !data) return null
  const d = data as unknown as { size?: number; contentType?: string; metadata?: { size?: number; mimetype?: string } }
  return { size: Number(d.size ?? d.metadata?.size ?? 0), type: String(d.contentType ?? d.metadata?.mimetype ?? '').split(';')[0]!.trim().toLowerCase() }
}

/** The first few bytes of a stored file: enough to tell what it really is, whatever its size. */
async function firstBytes(url: string): Promise<Uint8Array> {
  try {
    const res = await fetch(url, { headers: { range: 'bytes=0-31' }, signal: AbortSignal.timeout(8000) })
    if (!res.ok || !res.body) return new Uint8Array()
    const reader = res.body.getReader()
    const { value } = await reader.read()
    await reader.cancel().catch(() => {})
    return value ?? new Uint8Array()
  } catch {
    return new Uint8Array()
  }
}

// What each kind of file is called in a message. The name is put in the reader's language first (st), then into the sentence.
const FILE_WORDS: Record<ReviewFileKind, string> = { avatar: phrase('profile picture'), photo: phrase('photo'), thumb: phrase('photo'), video: phrase('video'), poster: phrase('still picture of the video') }

/** Looks at one newly sent file where it landed. Returns its size; a file that may not be used is deleted and refused. */
async function checkFile(event: H3Event, db: SupabaseClient, folder: string, path: string, kind: ReviewFileKind): Promise<number> {
  const at = readReviewPath(path)
  const file = st(event, FILE_WORDS[kind])
  if (!at || at.folder !== folder || at.kind !== kind) {
    throw sayError(422, 'The {file} could not be used. Please choose it again.', { file })
  }
  const info = await fileInfo(db, path)
  if (!info || !info.size) throw sayError(422, 'The {file} did not arrive. Please send it again.', { file })
  const problem = info.size > REVIEW_FILES[kind].maxBytes
    ? sayError(422, 'The {file} is too large ({size}). The most is {most}.', { file, size: fileSizeText(info.size), most: fileSizeText(REVIEW_FILES[kind].maxBytes) })
    : info.type !== at.type || !looksLikeFile(at.type, await firstBytes(`${reviewsBase(event)}/${path}`))
      ? sayError(422, 'The {file} is not a file we can show. Please choose another one.', { file })
      : null
  if (problem) {
    await db.storage.from(REVIEWS_BUCKET).remove([path])
    throw problem
  }
  return info.size
}

// ---------- Saving ----------

const path = z.string().max(80)
const side = z.number().int().min(1).max(20_000)

export const reviewInputSchema = z.object({
  name: z.string({ error: 'Please type your name.' }).max(300),
  role: z.string().max(300).default(''),
  rating: z.number({ error: 'Please choose how many stars you give us.' }),
  text: z.string({ error: 'Please write a few words about your experience.' }).max(10_000),
  avatar: path.nullable().default(null),
  photos: z.array(z.object({ path, thumb: path, width: side, height: side }))
    .max(REVIEW_LIMITS.photos, { error: filledPhrase('A review can have up to {photos} photos.', { photos: REVIEW_LIMITS.photos }) }).default([]),
  video: z.union([
    z.object({ path, poster: path.nullable().default(null), seconds: z.number().min(0).max(100_000) }),
    z.object({ link: z.string().max(300) })
  ]).nullable().default(null)
})
export type ReviewInputChecked = z.output<typeof reviewInputSchema>

/** What a customer sends: the review, and the tick that lets us show it. */
export const customerReviewSchema = reviewInputSchema.extend({
  consent: z.literal(true, { error: 'Please tick the box that lets us show your review on our website.' })
})

/**
 * Saves a person's review: a new one, or their existing one with whatever was changed.
 *
 * Saved by the customer, anything they changed sends a review that was on the website back to "Waiting", so nothing
 * appears in public that staff have not seen. Saved by staff (`staff` given), the status stays as it is, and the
 * stars and words of a review the customer typed themselves are left exactly as the customer wrote them.
 */
export async function saveReview(event: H3Event, owner: { userId: string; accountId: string }, input: ReviewInputChecked, staff?: Staff): Promise<ReviewRow> {
  const db = useAdminSupabase(event)
  const old = await reviewOf(event, owner.userId)
  const keepWords = !!staff && old?.source === 'customer'

  const words = {
    name: tidyReviewLine(input.name),
    role: tidyReviewLine(input.role),
    rating: keepWords ? old!.rating : input.rating,
    text: keepWords ? old!.text : tidyReviewText(input.text)
  }
  const problem = reviewWordsProblem(words, sayFor(event))
  if (problem) throw createError({ statusCode: 422, message: problem })
  if (input.photos.length && input.video) throw createError({ statusCode: 422, message: 'A review can have photos or a video, not both.' })

  // Files the review already had were checked when they were first saved. Only what is new is looked at.
  const folder = reviewFolder(event, owner.userId)
  const before = usedPaths(old)
  const check = (p: string, kind: ReviewFileKind) => checkFile(event, db, folder, p, kind)
  // A file the review already has can stay, as what it was: a photo cannot come back as the profile picture.
  const had = (p: string, kind: ReviewFileKind) => before.has(p) && readReviewPath(p)?.kind === kind

  const avatar = input.avatar
  if (avatar && !had(avatar, 'avatar')) await check(avatar, 'avatar')

  const photos: StoredPhoto[] = []
  for (const p of input.photos) {
    const kept = old ? photosOf(old).find(o => o.path === p.path && o.thumb === p.thumb) : undefined
    if (kept) { photos.push(kept); continue }
    const at = readReviewPath(p.path)
    // The small copy is the one made together with this photo: same key, same format.
    if (!at || p.thumb !== reviewFilePath(folder, 'thumb', at.key, at.type)) throw createError({ statusCode: 422, message: 'A photo could not be used. Please choose it again.' })
    const bytes = await check(p.path, 'photo')
    await check(p.thumb, 'thumb')
    photos.push({ path: p.path, thumb: p.thumb, width: p.width, height: p.height, bytes })
  }
  if (new Set(photos.map(p => p.path)).size !== photos.length) throw createError({ statusCode: 422, message: 'The same photo was added twice.' })

  const video = { video_url: null as string | null, video_path: null as string | null, video_poster_path: null as string | null, video_seconds: null as number | null, video_bytes: null as number | null }
  if (input.video && 'link' in input.video) {
    const link = reviewVideoLink(input.video.link)
    if (!link) throw createError({ statusCode: 422, message: 'Please paste a link to a video on YouTube or Vimeo, like https://youtu.be/…' })
    video.video_url = link.url
  } else if (input.video) {
    if (input.video.seconds > REVIEW_LIMITS.videoSeconds + 3) throw sayError(422, 'A video can be up to {minutes} minutes long.', { minutes: REVIEW_LIMITS.videoSeconds / 60 })
    video.video_path = input.video.path
    video.video_poster_path = input.video.poster
    video.video_seconds = Math.max(1, Math.round(input.video.seconds))
    if (old && old.video_path === input.video.path) {
      video.video_bytes = old.video_bytes
    } else {
      video.video_bytes = await check(input.video.path, 'video')
    }
    if (input.video.poster && !had(input.video.poster, 'poster')) await check(input.video.poster, 'poster')
  }

  const next = { ...words, avatar_path: avatar, photos, ...video }
  const by = staff ? staff.email : 'customer'
  const now = new Date().toISOString()
  let saved: ReviewRow

  if (!old) {
    const { data, error } = await db.from('site_reviews')
      .insert({ ...next, account_id: owner.accountId, user_id: owner.userId, source: staff ? 'staff' : 'customer', status: 'pending', updated_by: by })
      .select(COLUMNS).single()
    if (error) dbError(error, 'add review')
    saved = data as unknown as ReviewRow
  } else {
    const sameFiles = old.avatar_path === next.avatar_path && old.video_url === next.video_url && old.video_path === next.video_path
      && old.video_poster_path === next.video_poster_path && photosOf(old).map(p => p.path).join() === photos.map(p => p.path).join()
    const same = sameFiles && old.name === next.name && old.role === next.role && old.rating === next.rating && old.text === next.text
    const patch: Record<string, unknown> = { ...next, updated_at: now, updated_by: by }
    // The translation was of the old words.
    if (old.text !== next.text) patch.translation = ''
    if (!staff) {
      patch.source = 'customer'
      if (!same) patch.status = 'pending'
    }
    const { data, error } = await db.from('site_reviews').update(patch).eq('id', old.id).select(COLUMNS).single()
    if (error) dbError(error, 'save review')
    saved = data as unknown as ReviewRow
  }

  // Whatever was replaced or removed is deleted, and so is anything sent and not used.
  await sweepFolder(db, folder, usedPaths(saved))
  if (old?.status === 'published' || saved.status === 'published') forgetSiteReviews()
  return saved
}

/** Deletes a review and every file it had. */
export async function removeReview(event: H3Event, row: ReviewRow): Promise<void> {
  const db = useAdminSupabase(event)
  const { error } = await db.from('site_reviews').delete().eq('id', row.id)
  if (error) dbError(error, 'delete review')
  await sweepFolder(db, reviewFolder(event, row.user_id), new Set())
  if (row.status === 'published') forgetSiteReviews()
}

/**
 * For when a login is deleted: the database removes the person's review by itself, this removes the files that went
 * with it (and the copy of their account picture). Never fails the request it is part of.
 */
export async function clearReviewFiles(event: H3Event, userId: string): Promise<void> {
  try {
    const db = useAdminSupabase(event)
    await sweepFolder(db, reviewFolder(event, userId), new Set())
    await db.storage.from(ACCOUNT_AVATARS_BUCKET).remove([userId])
    forgetSiteReviews()
  } catch (err) {
    console.error('[reviews] clear files of a deleted login:', (err as Error).message)
  }
}
