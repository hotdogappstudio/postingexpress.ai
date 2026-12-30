import { z } from 'zod'
import type { H3Event } from 'h3'
import type { SupabaseClient } from '@supabase/supabase-js'
import { queryCollection } from '@nuxt/content/server'
import type { Staff } from '../../utils/staff'
import { forgetSitePages, siteMediaBase, sitePageSaved, toSitePageSaved } from '../site-content'
import { translatePublished } from './siteTranslate'

/**
 * The admin's Website section.
 *
 * Files: the pictures, videos and documents the public website uses. A file lives in the public `site-media` bucket
 * under its file name, which is also the end of its address, and has a row in `site_media` with its alt text and
 * folder. The browser sends a file straight to storage with a one-time address from here (the server never sees the
 * bytes: Vercel refuses request bodies over 4.5 MB), then says it is done, and only then does the file show up.
 *
 * Pages: the title and description of every public page, the picture shown in each picture spot, and the visible
 * text of the pages that have a list of text in shared/pages/. The text and pictures in the site's code are the
 * original; what staff save here is shown instead (see site-content.ts for how the public pages read it).
 */

// ---------- Files: reading ----------

const COLUMNS = 'id, file_name, folder_id, kind, content_type, size_bytes, width, height, widths, alt, status, version, uploaded_by, created_at, updated_at'
interface MediaRow {
  id: string; file_name: string; folder_id: string | null; kind: SiteMediaKind; content_type: string; size_bytes: number | string
  width: number | null; height: number | null; widths: number[] | null; alt: string; status: 'pending' | 'ready'; version: number
  uploaded_by: string; created_at: string; updated_at: string
}
interface FolderRow { id: string; name: string; parent_id: string | null }

const urlOf = (base: string, r: Pick<MediaRow, 'file_name' | 'version'>, width?: number) => mediaUrl(base, r.file_name, r.version, width)

const toFile = (base: string, r: MediaRow, usedIn: SiteMediaUse[]): SiteMediaFile => ({
  id: r.id, fileName: r.file_name, folderId: r.folder_id, kind: r.kind, contentType: r.content_type, sizeBytes: Number(r.size_bytes),
  width: r.width, height: r.height, alt: r.alt, url: urlOf(base, r),
  copies: [...(r.widths ?? [])].sort((a, b) => b - a).map(width => ({ width, url: urlOf(base, r, width) })),
  version: r.version, uploadedBy: r.uploaded_by, createdAt: r.created_at, updatedAt: r.updated_at, usedIn
})
const toFolder = (r: FolderRow): SiteMediaFolder => ({ id: r.id, name: r.name, parentId: r.parent_id })

interface GuideText { id: string; title: string; body: string | null }

/** The Editor articles whose text shows a file from the library. */
async function guidesWithMedia(db: SupabaseClient): Promise<GuideText[]> {
  const { data, error } = await db.from('editor_articles').select('id, title, body').ilike('body', `%/object/public/${SITE_MEDIA_BUCKET}/%`).limit(1000)
  if (error) dbError(error, 'load guides that use website files')
  return data as GuideText[]
}

interface SlotChoice { slot: string; media_id: string; updated_by: string; updated_at: string }

/** The picture spots of the public pages that show a library file instead of their original. */
async function slotChoices(db: SupabaseClient): Promise<SlotChoice[]> {
  const { data, error } = await db.from('site_slots').select('slot, media_id, updated_by, updated_at').limit(500)
  if (error) dbError(error, 'load picture spots')
  return data as SlotChoice[]
}

/** Everywhere the library's files are shown: in guides made in the admin area, and in picture spots on the pages. */
interface Uses { guides: GuideText[]; spots: SlotChoice[] }
const loadUses = async (db: SupabaseClient): Promise<Uses> => {
  const [guides, spots] = await Promise.all([guidesWithMedia(db), slotChoices(db)])
  return { guides, spots }
}

const usesOf = (base: string, row: Pick<MediaRow, 'id' | 'file_name'>, uses: Uses): SiteMediaUse[] => [
  ...uses.spots.flatMap((c): SiteMediaUse[] => {
    const spot = c.media_id === row.id ? siteSlot(c.slot) : undefined
    return spot ? [{ kind: 'spot', id: spot.id, title: spot.name, page: spot.pages[0]! }] : []
  }),
  ...uses.guides.filter(g => g.body && linksToMedia(g.body, base, row.file_name)).map((g): SiteMediaUse => ({ kind: 'guide', id: g.id, title: g.title }))
]

export async function listSiteMedia(event: H3Event): Promise<SiteMediaLibrary> {
  const db = useAdminSupabase(event)
  const base = siteMediaBase(event)
  const [files, folders, uses] = await Promise.all([
    db.from('site_media').select(COLUMNS).eq('status', 'ready').order('created_at', { ascending: false }).limit(5000),
    db.from('site_media_folders').select('id, name, parent_id').order('name').limit(1000),
    loadUses(db)
  ])
  if (files.error) dbError(files.error, 'list website files')
  if (folders.error) dbError(folders.error, 'list website folders')
  return {
    files: (files.data as MediaRow[]).map(r => toFile(base, r, usesOf(base, r, uses))),
    folders: (folders.data as FolderRow[]).map(toFolder)
  }
}

async function loadMedia(db: SupabaseClient, id: string): Promise<MediaRow> {
  const { data, error } = await db.from('site_media').select(COLUMNS).eq('id', id).maybeSingle()
  if (error) dbError(error, 'load website file')
  if (!data) throw createError({ statusCode: 404, message: 'This file no longer exists.' })
  return data as MediaRow
}

async function fileWithUses(event: H3Event, db: SupabaseClient, row: MediaRow): Promise<SiteMediaFile> {
  const base = siteMediaBase(event)
  return toFile(base, row, usesOf(base, row, await loadUses(db)))
}

// ---------- Files: uploading ----------

const side = z.number().int().positive().max(30_000).nullable().default(null)
const widths = z.array(z.number().int().positive()).max(SITE_MEDIA_WIDTHS.length).default([])
const sizeBytes = z.number({ error: 'The file is empty.' }).int().positive({ error: 'The file is empty.' })
const alt = z.string().trim().max(SITE_MEDIA_ALT_MAX, { error: `The alt text can be ${SITE_MEDIA_ALT_MAX} characters at most.` })
const folderId = z.uuid({ error: 'Please pick a folder from the list.' }).nullable()

export const siteUploadSchema = z.object({
  name: z.string().trim().min(1, { error: 'Please give the file a name.' }).max(200, { error: 'The file name is too long.' }),
  contentType: z.string().trim().max(100),
  sizeBytes, width: side, height: side, widths,
  alt: alt.default(''),
  folderId: folderId.default(null)
})
export const siteReplaceSchema = z.object({ contentType: z.string().trim().max(100), sizeBytes, widths })
export const siteUploadDoneSchema = z.object({ width: side, height: side })

const NAME_HELP = 'Please name the file with English letters or numbers, for example "flower-shop-hong-kong". Search engines read the name.'

function checkedType(contentType: string, bytes: number): SiteMediaType {
  const type = mediaTypeFor(contentType)
  if (!type) throw createError({ statusCode: 400, message: `This kind of file cannot be uploaded. Please use ${SITE_MEDIA_TYPE_WORDS}.` })
  if (bytes > SITE_MEDIA_LIMITS[type.kind]) {
    throw createError({ statusCode: 400, message: `That ${SITE_MEDIA_KIND_WORDS[type.kind]} is larger than ${fileSizeText(SITE_MEDIA_LIMITS[type.kind])}. Please choose a smaller one.` })
  }
  return type
}

/** Only pictures the browser can shrink get smaller copies, and only copies smaller than the picture itself. */
const copiesFor = (type: SiteMediaType, width: number | null, asked: number[]) =>
  (isShrinkable(type.type) ? mediaWidthsFor(width).filter(w => asked.includes(w)) : [])

/** One-time addresses for the file itself (`width` 0) and each smaller copy. Each is good for two hours. */
async function uploadAddresses(db: SupabaseClient, fileName: string, copies: number[]): Promise<SiteUploadTicket['uploads']> {
  const bucket = db.storage.from(SITE_MEDIA_BUCKET)
  return Promise.all([0, ...copies].map(async (width) => {
    const { data, error } = await bucket.createSignedUploadUrl(mediaPath(fileName, width || undefined), { upsert: true })
    if (error || !data) {
      console.error('[website] upload address:', error?.message)
      throw createError({ statusCode: 502, message: 'The file storage did not answer. Please try again in a moment.' })
    }
    return { width, url: data.signedUrl }
  }))
}

const allPaths = (fileName: string, copies: readonly number[] = SITE_MEDIA_WIDTHS) => [mediaPath(fileName), ...copies.map(w => mediaPath(fileName, w))]

/** Uploads that were started more than two hours ago and never finished: their name is free again. */
async function clearUnfinished(db: SupabaseClient): Promise<void> {
  const { data, error } = await db.from('site_media').select('id, file_name').eq('status', 'pending').lt('created_at', new Date(Date.now() - 2 * 3600_000).toISOString()).limit(50)
  if (error || !data?.length) return
  const rows = data as { id: string; file_name: string }[]
  await db.storage.from(SITE_MEDIA_BUCKET).remove(rows.flatMap(r => allPaths(r.file_name)))
  await db.from('site_media').delete().in('id', rows.map(r => r.id)).eq('status', 'pending')
}

async function requireFolder(db: SupabaseClient, id: string): Promise<FolderRow> {
  const { data, error } = await db.from('site_media_folders').select('id, name, parent_id').eq('id', id).maybeSingle()
  if (error) dbError(error, 'load website folder')
  if (!data) throw createError({ statusCode: 404, message: 'This folder no longer exists.' })
  return data as FolderRow
}

/** Step 1 of an upload: the file gets its name and the browser gets the addresses to send it to. */
export async function startSiteUpload(event: H3Event, staff: Staff, input: z.output<typeof siteUploadSchema>): Promise<SiteUploadTicket> {
  const db = useAdminSupabase(event)
  const type = checkedType(input.contentType, input.sizeBytes)
  const base = cleanMediaBase(input.name)
  if (!base) throw createError({ statusCode: 422, message: NAME_HELP })
  if (input.folderId) await requireFolder(db, input.folderId)
  await clearUnfinished(db).catch(err => console.warn('[website] clear unfinished uploads:', (err as Error).message))

  const copies = copiesFor(type, input.width, input.widths)
  for (let attempt = 0; attempt < 3; attempt++) {
    // A name that is taken gets a number: "photo.webp", "photo-2.webp"...
    const { data: taken, error } = await db.from('site_media').select('file_name').like('file_name', `${base.slice(0, 40)}%`).limit(2000)
    if (error) dbError(error, 'check website file names')
    const fileName = freeMediaName(base, type.ext, new Set((taken as { file_name: string }[]).map(r => r.file_name)))
    const { data, error: saveError } = await db.from('site_media').insert({
      file_name: fileName, folder_id: input.folderId, kind: type.kind, content_type: type.type, size_bytes: input.sizeBytes,
      width: input.width, height: input.height, widths: copies, alt: input.alt, status: 'pending', uploaded_by: staff.email
    }).select('id').single()
    if (saveError) {
      // Someone took the name in the same moment: pick the next one.
      if ((saveError as { code?: string }).code === '23505') continue
      dbError(saveError, 'start website upload')
    }
    return { id: (data as { id: string }).id, fileName, uploads: await uploadAddresses(db, fileName, copies) }
  }
  throw createError({ statusCode: 409, message: 'That file name was just taken. Please try again.' })
}

/** Replacing a file with a new version: same name and address, new content. It must be the same kind of file. */
export async function startSiteReplace(event: H3Event, id: string, input: z.output<typeof siteReplaceSchema>): Promise<SiteUploadTicket> {
  const db = useAdminSupabase(event)
  const row = await loadMedia(db, id)
  if (row.status !== 'ready') throw createError({ statusCode: 409, message: 'This file is still being uploaded.' })
  const type = checkedType(input.contentType, input.sizeBytes)
  if (type.type !== row.content_type) {
    throw createError({ statusCode: 400, message: `A file can only be replaced by one of the same kind (${mediaTypeFor(row.content_type)?.label ?? row.content_type}). Upload this one as a new file instead.` })
  }
  // The copies are checked against the picture's real width when the upload is finished.
  const copies = isShrinkable(type.type) ? SITE_MEDIA_WIDTHS.filter(w => input.widths.includes(w)) : []
  return { id: row.id, fileName: row.file_name, uploads: await uploadAddresses(db, row.file_name, copies) }
}

/** What storage holds at one address, or null when nothing is there. */
async function stored(db: SupabaseClient, path: string): Promise<{ size: number } | null> {
  const { data, error } = await db.storage.from(SITE_MEDIA_BUCKET).info(path)
  if (error || !data) return null
  const d = data as unknown as { size?: number; metadata?: { size?: number } }
  return { size: Number(d.size ?? d.metadata?.size ?? 0) }
}

/**
 * The first bytes of a stored file, or all of it for an SVG (a drawing is text, and is read whole). Read with the
 * service key rather than from the public address, which a cache may still answer with the file before a replacement.
 */
async function storedStart(event: H3Event, path: string, whole: boolean): Promise<Uint8Array | null> {
  const { url, serviceKey } = useRuntimeConfig(event).supabase
  const res = await fetch(`${String(url).replace(/\/$/, '')}/storage/v1/object/${SITE_MEDIA_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, ...(whole ? {} : { Range: `bytes=0-${SITE_MEDIA_HEAD_BYTES - 1}` }) }
  }).catch(() => null)
  if (!res?.ok) return null
  const bytes = new Uint8Array(await res.arrayBuffer())
  return whole ? bytes : bytes.subarray(0, SITE_MEDIA_HEAD_BYTES)
}

/** Null when the stored file really is the kind it was uploaded as; otherwise what to tell the person. */
async function contentProblem(event: H3Event, path: string, contentType: string): Promise<string | null> {
  const svg = contentType === 'image/svg+xml'
  const bytes = await storedStart(event, path, svg)
  if (!bytes) return 'The file could not be read back. Please upload it again.'
  if (svg) {
    return safeSvg(new TextDecoder().decode(bytes))
      ? null
      : 'This SVG has scripts, links or other active parts in it, so it cannot be used. Please save it as a plain drawing, or upload a PNG or WebP instead.'
  }
  return looksLike(contentType, bytes) ? null : `This file is not really a ${mediaTypeFor(contentType)?.label ?? contentType}. Please save it again in that format, or pick the right file.`
}

/**
 * Step 2 of an upload, and of a replacement: the browser says the file has been sent. The server looks in storage
 * itself, so a file only shows up in the library when it has really arrived, is not larger than allowed, and is
 * really the kind of file it says it is (an SVG must be a plain drawing). A replacement that fails these checks is
 * removed again: the file stays in the library, empty, until a good one replaces it.
 */
export async function finishSiteUpload(event: H3Event, staff: Staff, id: string, input: z.output<typeof siteUploadDoneSchema>): Promise<SiteMediaFile> {
  const db = useAdminSupabase(event)
  const row = await loadMedia(db, id)
  const replacing = row.status === 'ready'
  const bucket = db.storage.from(SITE_MEDIA_BUCKET)

  const main = await stored(db, mediaPath(row.file_name))
  if (!main || !main.size) {
    if (!replacing) await db.from('site_media').delete().eq('id', id).eq('status', 'pending')
    throw createError({ statusCode: 409, message: 'The file did not arrive. Please upload it again.' })
  }
  const refuse = async (message: string): Promise<never> => {
    await bucket.remove(allPaths(row.file_name))
    if (!replacing) await db.from('site_media').delete().eq('id', id).eq('status', 'pending')
    // Dangerous content (scripted SVG, wrong type) is a security concern; a file that is simply too large is not.
    if (!/larger than/.test(message)) {
      logSecurity(event, 'upload_refused', {
        email: staff.email,
        detail: { mediaId: id, contentType: row.content_type, reason: message.slice(0, 200) }
      })
    }
    throw createError({ statusCode: 400, message })
  }
  if (main.size > SITE_MEDIA_LIMITS[row.kind]) {
    await refuse(`That ${SITE_MEDIA_KIND_WORDS[row.kind]} is larger than ${fileSizeText(SITE_MEDIA_LIMITS[row.kind])}. Please choose a smaller one.`)
  }
  const problem = await contentProblem(event, mediaPath(row.file_name), row.content_type)
  if (problem) await refuse(problem)

  // Which smaller copies really arrived. After a replacement, copies of the old picture that the new one does not
  // have (it is smaller) are removed, so no page shows the old picture on a phone.
  const width = replacing ? input.width : row.width ?? input.width
  const height = replacing ? input.height : row.height ?? input.height
  const wanted = isShrinkable(row.content_type) ? mediaWidthsFor(width) : []
  const found: number[] = await Promise.all(SITE_MEDIA_WIDTHS.map(async w => ((await stored(db, mediaPath(row.file_name, w))) ? w : 0)))
  const copies = wanted.filter(w => found.includes(w))
  // The copies are made by the browser in the picture's own format, so they must look like it too.
  for (const w of copies) {
    const copyProblem = await contentProblem(event, mediaPath(row.file_name, w), row.content_type)
    if (copyProblem) await refuse(copyProblem)
  }
  const leftover = found.filter(w => w && !copies.includes(w))
  if (leftover.length) await bucket.remove(leftover.map(w => mediaPath(row.file_name, w)))

  const version = replacing ? row.version + 1 : row.version
  const { data, error } = await db.from('site_media').update({
    status: 'ready', size_bytes: main.size, width, height, widths: copies, version, updated_at: new Date().toISOString()
  }).eq('id', id).select(COLUMNS).single()
  if (error) dbError(error, 'finish website upload')
  const saved = data as MediaRow

  let guides = 0
  if (replacing) {
    guides = await relinkGuides(event, db, row.file_name, { fileName: saved.file_name, version, widths: copies })
    // A page that shows this picture in a picture spot reads its new address at the next visit.
    forgetSitePages()
  }
  await logAdmin(event, staff, replacing ? 'website.file_replace' : 'website.file_upload', null, {
    file: saved.file_name, size: fileSizeText(main.size), ...(guides ? { guidesUpdated: guides } : {})
  })
  return fileWithUses(event, db, saved)
}

// ---------- Files: changing ----------

/**
 * After a file was renamed or replaced its address is different. The guides made in the admin area are text the
 * server controls, so their links are rewritten here. Returns how many guides were changed.
 */
async function relinkGuides(event: H3Event, db: SupabaseClient, from: string, to: { fileName: string; version: number; widths?: readonly number[] }): Promise<number> {
  const base = siteMediaBase(event)
  let changed = 0
  for (const g of await guidesWithMedia(db)) {
    if (!g.body) continue
    const body = relinkMedia(g.body, base, from, to)
    if (body === g.body) continue
    // `updated_at` changes with it: a live guide is kept in memory under that date (see renderGuide).
    const { error } = await db.from('editor_articles').update({ body, updated_at: new Date().toISOString() }).eq('id', g.id)
    if (error) console.error('[website] update links in guide', g.id, error.message)
    else changed++
  }
  return changed
}

export const siteMediaSaveSchema = z.object({
  name: z.string().trim().min(1, { error: 'Please give the file a name.' }).max(200, { error: 'The file name is too long.' }).optional(),
  alt: alt.optional(),
  folderId: folderId.optional()
})

/** Changes a file's name, alt text or folder. A new name is a new address: storage and the guides are updated with it. */
export async function saveSiteMedia(event: H3Event, staff: Staff, id: string, input: z.output<typeof siteMediaSaveSchema>): Promise<SiteMediaFile> {
  const db = useAdminSupabase(event)
  const row = await loadMedia(db, id)
  if (row.status !== 'ready') throw createError({ statusCode: 409, message: 'This file is still being uploaded.' })
  const patch: Record<string, unknown> = {}

  if (input.alt !== undefined && input.alt !== row.alt) patch.alt = input.alt
  let movedTo: string | null = null
  if (input.folderId !== undefined && input.folderId !== row.folder_id) {
    if (input.folderId) movedTo = (await requireFolder(db, input.folderId)).name
    patch.folder_id = input.folderId
  }

  let renamedTo: string | null = null
  if (input.name !== undefined) {
    const { ext } = splitMediaName(row.file_name)
    const base = cleanMediaBase(input.name)
    if (!base) throw createError({ statusCode: 422, message: NAME_HELP })
    const next = `${base}.${ext}`
    if (next !== row.file_name) {
      const { data: clash, error } = await db.from('site_media').select('id').eq('file_name', next).maybeSingle()
      if (error) dbError(error, 'check website file name')
      if (clash) throw createError({ statusCode: 409, message: `Another file is already called ${next}. Please choose a different name.` })
      await moveInStorage(db, row.file_name, next, row.widths ?? [])
      renamedTo = next
      patch.file_name = next
    }
  }
  if (!Object.keys(patch).length) return fileWithUses(event, db, row)

  const { data, error } = await db.from('site_media').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).select(COLUMNS).single()
  if (error) {
    // The row kept its old name, so the file goes back to it.
    if (renamedTo) await moveInStorage(db, renamedTo, row.file_name, row.widths ?? []).catch(() => {})
    if ((error as { code?: string }).code === '23505') throw createError({ statusCode: 409, message: 'Another file already has this name. Please choose a different one.' })
    dbError(error, 'save website file')
  }
  const saved = data as MediaRow
  // A page that shows this picture in a picture spot reads its new address and alt text at the next visit.
  if (renamedTo || patch.alt !== undefined) forgetSitePages()

  if (renamedTo) {
    const guides = await relinkGuides(event, db, row.file_name, { fileName: renamedTo, version: saved.version })
    await logAdmin(event, staff, 'website.file_rename', null, { from: row.file_name, to: renamedTo, ...(guides ? { guidesUpdated: guides } : {}) })
  }
  if (patch.alt !== undefined) await logAdmin(event, staff, 'website.file_alt', null, { file: saved.file_name, alt: saved.alt || 'removed' })
  if (patch.folder_id !== undefined) await logAdmin(event, staff, 'website.file_move', null, { file: saved.file_name, folder: movedTo ?? 'no folder' })
  return fileWithUses(event, db, saved)
}

/** Moves a file and its smaller copies to a new name. If one of them cannot be moved, the ones already moved go back. */
async function moveInStorage(db: SupabaseClient, from: string, to: string, copies: number[]): Promise<void> {
  const bucket = db.storage.from(SITE_MEDIA_BUCKET)
  // Nothing in the library has the new name, so anything at that address is a leftover.
  await bucket.remove(allPaths(to))
  const moved: [string, string][] = []
  for (const width of [0, ...copies]) {
    const pair: [string, string] = [mediaPath(from, width || undefined), mediaPath(to, width || undefined)]
    const { error } = await bucket.move(pair[0], pair[1])
    if (error) {
      console.error('[website] rename in storage:', pair[0], error.message)
      for (const [a, b] of moved.reverse()) await bucket.move(b, a)
      throw createError({ statusCode: 502, message: 'The file could not be renamed in storage. Nothing was changed. Please try again in a moment.' })
    }
    moved.push(pair)
  }
}

export async function deleteSiteMedia(event: H3Event, staff: Staff, id: string): Promise<void> {
  const db = useAdminSupabase(event)
  const row = await loadMedia(db, id)
  const uses = usesOf(siteMediaBase(event), row, await loadUses(db))
  const more = uses.length > 1 ? ` and ${uses.length - 1} more` : ''
  if (uses[0]?.kind === 'spot') {
    throw createError({ statusCode: 409, message: `This picture is shown on the website (${uses[0].title}${more}). Choose another picture there first (Website → Pages → Pictures), then delete it.` })
  }
  if (uses.length) {
    throw createError({ statusCode: 409, message: `This file is shown in the guide "${uses[0]!.title}"${more}. Take it out there first (Editor articles), then delete it.` })
  }
  // The row goes first: a file that is still listed must exist; a leftover in storage that is not listed harms nobody.
  const { error } = await db.from('site_media').delete().eq('id', id)
  if (error) {
    // Someone chose it for a picture spot in the same moment.
    if ((error as { code?: string }).code === '23503') throw createError({ statusCode: 409, message: 'This picture is shown on the website. Choose another picture there first (Website → Pages → Pictures), then delete it.' })
    dbError(error, 'delete website file')
  }
  const { error: storageError } = await db.storage.from(SITE_MEDIA_BUCKET).remove(allPaths(row.file_name))
  if (storageError) console.error('[website] remove from storage:', row.file_name, storageError.message)
  // An upload that stopped half-way was never in the library, so there is nothing to record.
  if (row.status === 'ready') await logAdmin(event, staff, 'website.file_delete', null, { file: row.file_name, size: fileSizeText(Number(row.size_bytes)) })
}

// ---------- Folders ----------

const folderNameRule = z.string().trim().min(1, { error: 'Please give the folder a name.' }).max(SITE_FOLDER_NAME_MAX, { error: `A folder name can be ${SITE_FOLDER_NAME_MAX} characters at most.` })
  .refine(n => !/[\\/<>]/.test(n), { error: 'A folder name cannot contain / \\ < or >.' })
export const siteFolderSchema = z.object({ name: folderNameRule, parentId: folderId.default(null) })
export const siteFolderRenameSchema = z.object({ name: folderNameRule })

const SAME_NAME = 'There is already a folder with this name here. Please choose a different name.'

export async function addSiteFolder(event: H3Event, staff: Staff, input: z.output<typeof siteFolderSchema>): Promise<SiteMediaFolder> {
  const db = useAdminSupabase(event)
  if (input.parentId) {
    // How deep the new folder would sit: its parent, the parent's parent, and so on.
    let depth = 1
    for (let at: string | null = input.parentId; at; depth++) at = (await requireFolder(db, at)).parent_id
    if (depth > SITE_FOLDER_DEPTH) throw createError({ statusCode: 422, message: `Folders can be ${SITE_FOLDER_DEPTH} levels deep at most.` })
  }
  const { data, error } = await db.from('site_media_folders').insert({ name: input.name, parent_id: input.parentId, created_by: staff.email }).select('id, name, parent_id').single()
  if (error) {
    if ((error as { code?: string }).code === '23505') throw createError({ statusCode: 409, message: SAME_NAME })
    dbError(error, 'add website folder')
  }
  await logAdmin(event, staff, 'website.folder_add', null, { folder: input.name })
  return toFolder(data as FolderRow)
}

export async function renameSiteFolder(event: H3Event, staff: Staff, id: string, input: z.output<typeof siteFolderRenameSchema>): Promise<SiteMediaFolder> {
  const db = useAdminSupabase(event)
  const row = await requireFolder(db, id)
  if (row.name === input.name) return toFolder(row)
  const { data, error } = await db.from('site_media_folders').update({ name: input.name }).eq('id', id).select('id, name, parent_id').single()
  if (error) {
    if ((error as { code?: string }).code === '23505') throw createError({ statusCode: 409, message: SAME_NAME })
    dbError(error, 'rename website folder')
  }
  await logAdmin(event, staff, 'website.folder_rename', null, { from: row.name, to: input.name })
  return toFolder(data as FolderRow)
}

/** Only an empty folder can be deleted, so no file is ever lost by deleting a folder. */
export async function deleteSiteFolder(event: H3Event, staff: Staff, id: string): Promise<void> {
  const db = useAdminSupabase(event)
  const row = await requireFolder(db, id)
  const { error } = await db.from('site_media_folders').delete().eq('id', id)
  if (error) {
    if ((error as { code?: string }).code === '23503') throw createError({ statusCode: 409, message: 'This folder still has files or folders in it. Move or delete them first.' })
    dbError(error, 'delete website folder')
  }
  await logAdmin(event, staff, 'website.folder_delete', null, { folder: row.name })
}

// ---------- Pages: pictures ----------

const toSlotRow = (s: SiteSlot, file: SiteMediaFile | null, choice?: SlotChoice): SiteSlotRow => ({
  id: s.id, name: s.name, pages: [...s.pages], originalUrl: slotOriginalUrl(s, 320, 1), copyUrl: slotCopyUrl(s), fileName: s.fileName, alt: s.alt,
  file, updatedBy: choice?.updated_by || null, updatedAt: choice?.updated_at ?? null
})

/** Every picture spot of the public pages, in the order of the list in the code, with the picture it shows now. */
export async function listSiteSlots(event: H3Event): Promise<SiteSlotRow[]> {
  const db = useAdminSupabase(event)
  const base = siteMediaBase(event)
  const uses = await loadUses(db)
  const ids = [...new Set(uses.spots.map(c => c.media_id))]
  const files = new Map<string, MediaRow>()
  if (ids.length) {
    const { data, error } = await db.from('site_media').select(COLUMNS).in('id', ids)
    if (error) dbError(error, 'load the pictures of the picture spots')
    for (const r of data as MediaRow[]) files.set(r.id, r)
  }
  return SITE_SLOTS.map((s) => {
    const choice = uses.spots.find(c => c.slot === s.id)
    const row = choice ? files.get(choice.media_id) : undefined
    return toSlotRow(s, row ? toFile(base, row, usesOf(base, row, uses)) : null, row ? choice : undefined)
  })
}

/** `null` means "show the original again". */
export const siteSlotSchema = z.object({ mediaId: z.uuid({ error: 'Please choose a picture from the library.' }).nullable() })

/** Chooses the library picture one spot shows, or puts its original back. The website shows it within about a minute. */
export async function saveSiteSlot(event: H3Event, staff: Staff, slotId: string, input: z.output<typeof siteSlotSchema>): Promise<SiteSlotRow> {
  const db = useAdminSupabase(event)
  const spot = siteSlot(slotId)
  if (!spot) throw createError({ statusCode: 404, message: 'This picture spot no longer exists.' })

  if (!input.mediaId) {
    const { data, error } = await db.from('site_slots').delete().eq('slot', spot.id).select('slot')
    if (error) dbError(error, 'put the original picture back')
    if (data?.length) {
      forgetSitePages()
      await logAdmin(event, staff, 'website.picture_reset', null, { spot: spot.name })
    }
    return toSlotRow(spot, null)
  }

  const row = await loadMedia(db, input.mediaId)
  if (row.status !== 'ready') throw createError({ statusCode: 409, message: 'This file is still being uploaded.' })
  if (row.kind !== 'image') throw createError({ statusCode: 422, message: 'Only a picture can be shown here. Please choose a picture.' })
  const { data: before, error: loadError } = await db.from('site_slots').select('media_id').eq('slot', spot.id).maybeSingle()
  if (loadError) dbError(loadError, 'load picture spot')
  const choice = { slot: spot.id, media_id: row.id, updated_by: staff.email, updated_at: new Date().toISOString() }
  if ((before as { media_id: string } | null)?.media_id !== row.id) {
    const { error } = await db.from('site_slots').upsert(choice, { onConflict: 'slot' })
    if (error) {
      if ((error as { code?: string }).code === '23503') throw createError({ statusCode: 404, message: 'This file no longer exists.' })
      dbError(error, 'save picture spot')
    }
    forgetSitePages()
    await logAdmin(event, staff, 'website.picture_set', null, { spot: spot.name, file: row.file_name })
  }
  const uses = await loadUses(db)
  return toSlotRow(spot, toFile(siteMediaBase(event), row, usesOf(siteMediaBase(event), row, uses)), uses.spots.find(c => c.slot === spot.id))
}

// ---------- Pages: title and description ----------

/** `published_*`: who last put a change on the website, and when. A row can also exist with only a draft in it. */
interface ContentRow { path: string; live: unknown; draft: unknown; published_by: string; published_at: string | null }
const CONTENT_COLUMNS = 'path, live, draft, published_by, published_at'
interface Original { name: string; kind: 'page' | 'guide'; title: string; description: string; values: Record<string, string> }

/** The title and description of one page as they are written in the site's code, or null when it is not such a page. */
async function originalOf(event: H3Event, path: string): Promise<Original | null> {
  const page = sitePage(path)
  if (page) return { name: page.name, kind: 'page', title: page.title, description: page.description, values: page.values ?? {} }
  if (!isGuidePath(path)) return null
  const guide = await queryCollection(event, 'learn').path(path).select('title', 'description', 'takeaways').first()
  return guide ? { name: guide.title, kind: 'guide', ...guideSeo(guide), values: {} } : null
}

const toPageRow = (path: string, o: Original, saved?: ContentRow): SitePageRow => {
  const live = toSitePageSaved(saved?.live, path)
  const def = pageTextDef(path)
  return {
    path, name: o.name, kind: o.kind, title: live.title ?? o.title, description: live.description ?? o.description,
    originalTitle: o.title, originalDescription: o.description, titleChanged: !!live.title, descriptionChanged: !!live.description,
    values: o.values, editorId: null,
    text: !def ? 'none' : live.text ? 'changed' : 'original', draft: !!def && !!draftOf(def, saved?.draft),
    updatedBy: saved?.published_by || null, updatedAt: saved?.published_at ?? null
  }
}

/** Every public page: the website's pages in menu order, then the Learn guides by name. */
export async function listSitePages(event: H3Event): Promise<SitePageRow[]> {
  const db = useAdminSupabase(event)
  const [saved, guides, made] = await Promise.all([
    db.from('site_page_content').select(CONTENT_COLUMNS).limit(1000),
    queryCollection(event, 'learn').select('path', 'title', 'description', 'takeaways').all().catch((err) => {
      console.error('[website] read the guides in content/learn:', (err as Error).message)
      return []
    }),
    db.from('editor_articles').select('id, slug, title, description, updated_at').eq('origin', 'admin').eq('status', 'published').limit(500)
  ])
  if (saved.error) dbError(saved.error, 'list page text')
  if (made.error) dbError(made.error, 'list published guides')
  const byPath = new Map((saved.data as ContentRow[]).map(r => [r.path, r]))

  const pages = SITE_PAGES.map(p => toPageRow(p.path, { name: p.name, kind: 'page', title: p.title, description: p.description, values: p.values ?? {} }, byPath.get(p.path)))
  const fromFiles = guides.filter(g => isGuidePath(g.path)).map(g => toPageRow(g.path, { name: g.title, kind: 'guide', ...guideSeo(g), values: {} }, byPath.get(g.path)))
  // Guides made in Editor articles have their title and summary there. A file with the same address wins on the website.
  const fromEditor = (made.data as { id: string; slug: string; title: string; description: string; updated_at: string }[])
    .filter(m => !fromFiles.some(f => f.path === `/learn/${m.slug}`))
    .map((m): SitePageRow => {
      const seo = guideSeo(m)
      return {
        path: `/learn/${m.slug}`, name: m.title, kind: 'editor', title: seo.title, description: seo.description, originalTitle: seo.title, originalDescription: seo.description,
        titleChanged: false, descriptionChanged: false, values: {}, editorId: m.id, text: 'none', draft: false, updatedBy: null, updatedAt: m.updated_at
      }
    })
  return [...pages, ...[...fromFiles, ...fromEditor].sort((a, b) => a.name.localeCompare(b.name))]
}

/** `null` means "as it is written in the site's code". */
const pageText = (max: number) => z.string().trim().max(max + 200).nullable()
export const sitePageSchema = z.object({
  path: z.string().trim().min(1).max(150),
  title: pageText(SEO_TITLE.max),
  description: pageText(SEO_DESCRIPTION.max)
})

const HISTORY_KEPT = 20

/** Every version of a page that was live is kept, the last 20 per page. */
async function keepHistory(db: SupabaseClient, path: string, live: unknown, staff: Staff): Promise<void> {
  const { error } = await db.from('site_page_history').insert({ path, content: live, saved_by: staff.email })
  if (error) { console.error('[website] page history:', error.message); return }
  const { data: old } = await db.from('site_page_history').select('id').eq('path', path).order('created_at', { ascending: false }).order('id', { ascending: false }).range(HISTORY_KEPT, HISTORY_KEPT + 200)
  if (old?.length) await db.from('site_page_history').delete().in('id', (old as { id: number }[]).map(r => r.id))
}

/** Saves the title and description of one public page. The website shows them within about a minute. */
export async function saveSitePage(event: H3Event, staff: Staff, input: z.output<typeof sitePageSchema>): Promise<SitePageRow> {
  const db = useAdminSupabase(event)
  const path = cleanPagePath(input.path)
  const original = await originalOf(event, path)
  if (!original) throw createError({ statusCode: 404, message: 'The title and description of this page cannot be changed here.' })

  // Text that is the same as in the code is not a change: the page then follows the code again.
  const title = input.title && input.title !== original.title ? input.title : null
  const description = input.description && input.description !== original.description ? input.description : null
  const problem = (title && pageTextProblem('title', title, original)) || (description && pageTextProblem('description', description, original))
  if (problem) throw createError({ statusCode: 422, message: problem })

  const { data: before, error: loadError } = await db.from('site_page_content').select(CONTENT_COLUMNS).eq('path', path).maybeSingle()
  if (loadError) dbError(loadError, 'load page text')
  const was = toSitePageSaved((before as ContentRow | null)?.live)
  if ((was.title ?? null) === title && (was.description ?? null) === description) return toPageRow(path, original, (before as ContentRow | null) ?? undefined)

  // Whatever else is saved for the page stays as it is.
  const { title: _t, description: _d, ...rest } = (((before as ContentRow | null)?.live ?? {}) as Record<string, unknown>)
  const live = { ...rest, ...(title ? { title } : {}), ...(description ? { description } : {}) }
  const now = new Date().toISOString()
  const { data, error } = await db.from('site_page_content')
    .upsert({ path, live, published_by: staff.email, published_at: now, updated_by: staff.email, updated_at: now }, { onConflict: 'path' })
    .select(CONTENT_COLUMNS).single()
  if (error) dbError(error, 'save page text')
  forgetSitePages()
  await keepHistory(db, path, live, staff)

  const both = !title && !description
  await logAdmin(event, staff, both ? 'website.page_reset' : 'website.page_text', null, {
    page: path,
    ...(title !== (was.title ?? null) ? { title: title ?? 'back to the original' } : {}),
    ...(description !== (was.description ?? null) ? { description: description ?? 'back to the original' } : {})
  })
  // The new English is on the website. Now its translation into the other languages (see siteTranslate.ts): the
  // answer says which languages are done and which still wait. It never makes the save fail.
  const translation = await translatePublished(event, path, (before as ContentRow | null)?.live, live)
  return { ...toPageRow(path, original, data as ContentRow), ...(translation ? { translation } : {}) }
}

// ---------- Pages: visible text ----------
// The headings, paragraphs and lists of a page. What is stored is only the fields that differ from the original:
// `live.text` is what the website shows, `draft` is what staff saved to look at first (Preview) and publish later.

interface Draft { text: PageTextValues; by: string; at: string | null }

/** The draft of a page, checked against the page's list of text. Null when there is none. */
function draftOf(def: PageTextDef, draft: unknown): Draft | null {
  const j = (draft && typeof draft === 'object' ? draft : null) as Record<string, unknown> | null
  if (!j || !j.text || typeof j.text !== 'object') return null
  return { text: cleanPageText(def, j.text), by: typeof j.by === 'string' ? j.by : '', at: typeof j.at === 'string' ? j.at : null }
}

/**
 * The work that waits in Files and in Pages: the numbers in the bubbles on those two tabs (Reviews counts its own,
 * see countWaitingReviews). Files: pictures in the library with no alt text, which search engines and screen readers
 * need. Pages: pages with a draft of their text that was saved and is not on the website yet.
 * Counted the same way the two screens mark them ("Missing alt text", "Draft"), so a bubble never disagrees with
 * the list under it.
 */
export async function countSiteWaiting(event: H3Event): Promise<{ files: number; pages: number }> {
  const db = useAdminSupabase(event)
  const [noAlt, drafts] = await Promise.all([
    db.from('site_media').select('id', { count: 'exact', head: true }).eq('status', 'ready').eq('kind', 'image').eq('alt', ''),
    db.from('site_page_content').select('path, draft').not('draft', 'is', null).limit(1000)
  ])
  if (noAlt.error) dbError(noAlt.error, 'count pictures without alt text')
  if (drafts.error) dbError(drafts.error, 'count page drafts')
  const pages = (drafts.data as { path: string; draft: unknown }[]).filter((row) => {
    const def = pageTextDef(row.path)
    return !!def && !!draftOf(def, row.draft)
  }).length
  return { files: noAlt.count ?? 0, pages }
}

const liveTextOf = (def: PageTextDef, row: ContentRow | null): PageTextValues => cleanPageText(def, (row?.live as Record<string, unknown> | null | undefined)?.text)

function requireTextDef(path: string): PageTextDef {
  const def = pageTextDef(path)
  if (!def) throw createError({ statusCode: 404, message: 'The text of this page cannot be changed here yet.' })
  return def
}

async function loadContent(db: SupabaseClient, path: string): Promise<ContentRow | null> {
  const { data, error } = await db.from('site_page_content').select(CONTENT_COLUMNS).eq('path', path).maybeSingle()
  if (error) dbError(error, 'load page text')
  return data as ContentRow | null
}

async function textState(db: SupabaseClient, def: PageTextDef, row: ContentRow | null): Promise<SitePageText> {
  const { data, error } = await db.from('site_page_history').select('id, content, saved_by, created_at').eq('path', def.path)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(HISTORY_KEPT)
  if (error) dbError(error, 'load earlier versions of the page')
  // The history holds every publish of the page, also the ones that only changed its title. Only the versions in
  // which the visible text changed are offered, newest first.
  const all = (data as { id: number; content: unknown; saved_by: string; created_at: string }[])
    .map(h => ({ id: h.id, savedBy: h.saved_by, savedAt: h.created_at, text: cleanPageText(def, (h.content as Record<string, unknown> | null)?.text) }))
  const versions = all.filter((v, i) => {
    const older = all[i + 1]
    return older ? !samePageText(def, v.text, older.text) : Object.keys(v.text).length > 0
  })
  const draft = draftOf(def, row?.draft)
  return {
    path: def.path, name: sitePage(def.path)?.name ?? def.path, sections: def.sections, values: def.values ?? {},
    live: liveTextOf(def, row), draft: draft?.text ?? null, draftBy: draft?.by || null, draftAt: draft?.at ?? null,
    publishedBy: row?.published_by || null, publishedAt: row?.published_at ?? null, versions
  }
}

/** The text of one page for the admin form: its list of fields, what is live, the draft, and earlier versions. */
export async function getSitePageText(event: H3Event, path: string): Promise<SitePageText> {
  const db = useAdminSupabase(event)
  const def = requireTextDef(cleanPagePath(path))
  return textState(db, def, await loadContent(db, def.path))
}

const textPath = z.string().trim().min(1).max(150)
const textValues = z.record(z.string(), z.unknown())
/** `text: null` throws the draft away. */
export const siteTextDraftSchema = z.object({ path: textPath, text: textValues.nullable() })
/** `text: {}` puts the whole page back to the original. */
export const siteTextPublishSchema = z.object({ path: textPath, text: textValues })

/** What was typed, tidied, with only the fields that differ from the original. Refused when a box cannot be shown. */
function checkedText(def: PageTextDef, input: unknown): PageTextValues {
  const { text, problems } = checkPageText(def, input)
  const first = problems[0]
  if (first) {
    throw createError({ statusCode: 422, message: `${first.where}: ${first.message}${problems.length > 1 ? ` (${problems.length - 1} more ${problems.length === 2 ? 'box needs' : 'boxes need'} a look.)` : ''}` })
  }
  return text
}

/** Saves a draft of a page's text. Visitors do not see it; staff can look at it with Preview. */
export async function saveSiteTextDraft(event: H3Event, staff: Staff, input: z.output<typeof siteTextDraftSchema>): Promise<SitePageText> {
  const db = useAdminSupabase(event)
  const def = requireTextDef(cleanPagePath(input.path))
  const row = await loadContent(db, def.path)
  const text = input.text === null ? null : checkedText(def, input.text)
  // A draft that says what the website already shows is no draft.
  const draft = text && !samePageText(def, text, liveTextOf(def, row)) ? { text, by: staff.email, at: new Date().toISOString() } : null
  if (row) {
    const { error } = await db.from('site_page_content').update({ draft }).eq('path', def.path)
    if (error) dbError(error, 'save draft')
  } else if (draft) {
    const { error } = await db.from('site_page_content').insert({ path: def.path, draft })
    // Someone saved this page in the same moment: the row is there now.
    if (error && (error as { code?: string }).code === '23505') {
      const { error: again } = await db.from('site_page_content').update({ draft }).eq('path', def.path)
      if (again) dbError(again, 'save draft')
    } else if (error) dbError(error, 'save draft')
  }
  return textState(db, def, await loadContent(db, def.path))
}

/** The labels of the fields that differ between two versions of a page's text, for the activity log. */
function changedLabels(def: PageTextDef, before: PageTextValues, after: PageTextValues): string {
  const labels = pageTextItems(def).filter(i => JSON.stringify(before[i.id] ?? null) !== JSON.stringify(after[i.id] ?? null)).map(i => i.label)
  return labels.length > 4 ? `${labels.slice(0, 4).join('; ')}; and ${labels.length - 4} more` : labels.join('; ')
}

/** Puts a page's text on the website. Visitors see it within about a minute. The draft is cleared. */
export async function publishSiteText(event: H3Event, staff: Staff, input: z.output<typeof siteTextPublishSchema>): Promise<SitePageText> {
  const db = useAdminSupabase(event)
  const def = requireTextDef(cleanPagePath(input.path))
  const row = await loadContent(db, def.path)
  const text = checkedText(def, input.text)
  const was = liveTextOf(def, row)

  if (samePageText(def, text, was)) {
    // The website already shows this. Only a draft that was left over goes.
    if (row?.draft) {
      const { error } = await db.from('site_page_content').update({ draft: null }).eq('path', def.path)
      if (error) dbError(error, 'clear draft')
    }
    return textState(db, def, await loadContent(db, def.path))
  }

  // The page's title and description, and whatever else is saved for it, stay as they are.
  const { text: _old, ...rest } = ((row?.live ?? {}) as Record<string, unknown>)
  const any = Object.keys(text).length > 0
  const live = { ...rest, ...(any ? { text } : {}) }
  const now = new Date().toISOString()
  const { data, error } = await db.from('site_page_content')
    .upsert({ path: def.path, live, draft: null, published_by: staff.email, published_at: now, updated_by: staff.email, updated_at: now }, { onConflict: 'path' })
    .select(CONTENT_COLUMNS).single()
  if (error) dbError(error, 'publish page text')
  forgetSitePages()
  await keepHistory(db, def.path, live, staff)
  await logAdmin(event, staff, any ? 'website.text_publish' : 'website.text_reset', null, { page: def.path, changed: changedLabels(def, was, text) })
  // The new English is on the website. Now its translation into the other languages (see siteTranslate.ts): the
  // answer says which languages are done and which still wait. It never makes the publish fail.
  const translation = await translatePublished(event, def.path, row?.live, live)
  return { ...(await textState(db, def, data as ContentRow)), ...(translation ? { translation } : {}) }
}

/**
 * One page as a member of staff sees it with Preview: what is saved for it, with the draft of its text in place of
 * the live text. Read straight from the database, so a draft saved a second ago is in it.
 */
export async function sitePagePreview(event: H3Event, path: string): Promise<SitePageSaved> {
  const clean = cleanPagePath(path)
  const saved = await sitePageSaved(event, clean)
  const def = pageTextDef(clean)
  if (!def) return saved
  const row = await loadContent(useAdminSupabase(event), clean)
  const { text: liveText, ...live } = toSitePageSaved(row?.live, clean)
  const text = draftOf(def, row?.draft)?.text ?? liveText ?? {}
  return { ...live, ...(saved.pictures ? { pictures: saved.pictures } : {}), ...(Object.keys(text).length ? { text } : {}), preview: true }
}
