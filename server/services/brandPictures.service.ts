import { randomUUID } from 'node:crypto'
import type { H3Event } from 'h3'
import { MAX_BRAND_PICTURES } from '../../shared/utils/campaigns'
import { BRAND_PICTURES_BUCKET } from '../../shared/utils/dataRemoval'

/**
 * The pictures of a brand: private files, read through addresses that stop working after an hour. Callers have
 * checked the person and the brand; every query still names the workspace.
 */

interface BrandAt { id: string; workspace: string }
export interface PictureRow { id: string; path: string; width: number; height: number; source: 'upload' | 'ai' }
export const PICTURE_COLUMNS = 'id, path, width, height, source'
const ADDRESS_SECONDS = 3600
/** Smaller than this and Instagram refuses it. */
const MIN_SIDE = 320
/** A little less than what our server takes in one request (4.5 MB). The browser makes a photo smaller before it is sent. */
const MAX_BYTES = 4_300_000

const pictureNotFound = () => createError({ statusCode: 404, message: 'This picture is no longer there. Please refresh the page.' })

/** Pictures as the page shows them, in the same order. */
export async function withAddresses(rows: readonly PictureRow[]): Promise<BrandPicture[]> {
  if (!rows.length) return []
  const { data, error } = await useAdminSupabase().storage.from(BRAND_PICTURES_BUCKET).createSignedUrls(rows.map(r => r.path), ADDRESS_SECONDS)
  if (error) throw createError({ statusCode: 502, message: 'We could not load your pictures. Please refresh the page.', cause: error })
  const url = new Map(data.map(d => [d.path, d.signedUrl]))
  return rows.flatMap(r => url.get(r.path) ? [{ id: r.id, url: url.get(r.path)!, width: r.width, height: r.height, source: r.source }] : [])
}

/** Saved again as a plain JPG: upright, at most 2048 pixels, and without what a phone writes into a photo (where it was taken). */
export async function cleanPicture(input: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  const { default: sharp } = await import('sharp')
  const { data, info } = await sharp(input, { failOn: 'error', limitInputPixels: 60_000_000 }).rotate()
    .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 86 }).toBuffer({ resolveWithObject: true })
  // A copy in our own memory: an upload does not take bytes from the memory of sharp's engine (see admin/broadcastCover.ts).
  return { data: Buffer.from(data), width: info.width, height: info.height }
}

export async function storePicture(accountId: string, brandId: string, data: Buffer): Promise<string> {
  const path = `${accountId}/${brandId}/${randomUUID()}.jpg`
  const { error } = await useAdminSupabase().storage.from(BRAND_PICTURES_BUCKET).upload(path, data, { contentType: 'image/jpeg' })
  if (error) throw createError({ statusCode: 502, message: 'We could not save your picture. Please try again.', cause: error })
  return path
}
export async function removeFile(path: string): Promise<void> {
  const { error } = await useAdminSupabase().storage.from(BRAND_PICTURES_BUCKET).remove([path])
  if (error) console.error('[brand-pictures] file left behind:', path, error.message)
}
export async function readPicture(path: string): Promise<Buffer> {
  const { data, error } = await useAdminSupabase().storage.from(BRAND_PICTURES_BUCKET).download(path)
  if (error) throw new Error(`The picture could not be read: ${error.message}`)
  return Buffer.from(await data.arrayBuffer())
}

export async function requireRoomForPicture(event: H3Event, brand: BrandAt): Promise<void> {
  const { count, error } = await useAdminSupabase(event).from('brand_pictures').select('id', { count: 'exact', head: true }).eq('brand_id', brand.id).eq('workspace_id', brand.workspace)
  if (error) dbError(error, 'count brand pictures')
  if (count! >= MAX_BRAND_PICTURES) throw sayError(409, 'A brand can hold {limit} pictures. Remove one to add another.', { limit: MAX_BRAND_PICTURES })
}

export async function addPicture(event: H3Event, accountId: string, brand: BrandAt, file: Buffer): Promise<string> {
  if (file.length > MAX_BYTES) throw createError({ statusCode: 413, message: 'This picture is too big. Please choose a smaller one.' })
  await requireRoomForPicture(event, brand)
  const made = await cleanPicture(file).catch(() => { throw createError({ statusCode: 422, message: 'This picture could not be opened. Please choose a JPG, PNG or WebP picture.' }) })
  if (Math.min(made.width, made.height) < MIN_SIDE) throw sayError(422, 'This picture is too small. It needs at least {n} pixels on each side.', { n: MIN_SIDE })
  const path = await storePicture(accountId, brand.id, made.data)
  const { data, error } = await useAdminSupabase(event).from('brand_pictures')
    .insert({ brand_id: brand.id, workspace_id: brand.workspace, path, width: made.width, height: made.height, source: 'upload' }).select('id').single()
  if (error) {
    await removeFile(path)
    dbError(error, 'add brand picture')
  }
  return data!.id as string
}

/** One picture of this brand, or "not found". */
export async function pictureOf(event: H3Event, brand: BrandAt, id: string): Promise<PictureRow> {
  const { data, error } = await useAdminSupabase(event).from('brand_pictures').select(PICTURE_COLUMNS).eq('id', id).eq('brand_id', brand.id).eq('workspace_id', brand.workspace).maybeSingle()
  if (error) dbError(error, 'load brand picture')
  if (!data) throw pictureNotFound()
  return data as PictureRow
}

/** A picture that a campaign uses stays: its posts would lose it. */
export async function removePicture(event: H3Event, brand: BrandAt, id: string): Promise<void> {
  const picture = await pictureOf(event, brand, id)
  const db = useAdminSupabase(event)
  const [used, network, photo] = await Promise.all([
    db.from('campaigns').select('id', { count: 'exact', head: true }).eq('picture_id', picture.id).eq('workspace_id', brand.workspace),
    db.from('campaign_network_pictures').select('picture_id', { count: 'exact', head: true }).eq('picture_id', picture.id).eq('workspace_id', brand.workspace),
    db.from('campaign_photos').select('picture_id', { count: 'exact', head: true }).eq('picture_id', picture.id).eq('workspace_id', brand.workspace)
  ])
  for (const answer of [used, network, photo]) if (answer.error) dbError(answer.error, 'check brand picture')
  if (used.count || network.count) throw createError({ statusCode: 409, message: 'A campaign uses this picture. Choose another picture there first.' })
  if (photo.count) throw createError({ statusCode: 409, message: 'This is a product photo of a campaign. Take it off there first.' })
  const { error: removeError } = await db.from('brand_pictures').delete().eq('id', picture.id).eq('brand_id', brand.id).eq('workspace_id', brand.workspace)
  if (removeError) dbError(removeError, 'remove brand picture')
  await removeFile(picture.path)
}
