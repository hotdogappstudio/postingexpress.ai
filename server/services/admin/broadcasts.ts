import { z } from 'zod'
import type { H3Event } from 'h3'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Staff } from '../../utils/staff'
import { randomBytes } from 'node:crypto'
import { BROADCAST_FROM, BROADCAST_REPLY_TO, buildBroadcastMail, type BroadcastContent } from '../broadcast.service'
import { sendEmail, siteUrl } from '../email.service'
import { siteMediaBase } from '../site-content'
import { broadcastCoverJpeg, broadcastPictureCopy } from './broadcastCover'

/**
 * Broadcasts in the admin Inbox: one email to every registered login (a seasonal greeting, an announcement).
 *
 * A broadcast starts as a draft. Staff choose a cover picture from the website's library (Website → Files). The
 * broadcast gets a JPG copy of its own right then, because the library keeps photos as WebP, which some mail apps
 * cannot show; so the preview and a test show exactly the picture that goes out. Staff also
 * write a subject, the text and a footer (with pictures of their own: a photo in the text, a logo in the footer,
 * copied the same way), and can keep a footer as the usual one for every new broadcast: in English, and for every other language of the website either by hand
 * or with "Translate with AI" (broadcastTranslate.ts). They can look at the email as it will arrive, send
 * themselves a test, and see how many people it goes to. Only then do they press Send.
 *
 * Send lists everyone who gets it, once, in the database (`start_broadcast`). From there a timed job hands the
 * emails to the mail service, a hundred at a time (server/services/broadcast.service.ts), and this page shows how
 * far it is. Stop keeps what has not gone out yet from going out.
 *
 * Who gets it: every login with a confirmed email address whose seat is switched on. Left out are suspended
 * accounts and everyone who unsubscribed, marked a broadcast as spam, or whose address bounced. Each person gets
 * the version in the language saved on their login, and the English when the broadcast has none in it.
 *
 * Everything here needs the `broadcast.send` permission (Super admin and Marketing); the routes check it. The
 * rules themselves (limits, formatting, which language a person gets) are in shared/utils/broadcast.ts.
 */

// ---------- What comes in ----------

const page = z.coerce.number().int().min(1).max(10_000).default(1)
const pageSize = z.coerce.number().int().min(1).max(100).default(25)
const langRule = z.string().trim().toLowerCase().max(12)

export const broadcastListQuery = z.object({ status: z.enum(['draft', 'sending', 'sent', 'canceled']).optional(), page, pageSize })

// A little more than the limits, so a text that is too long gets the message that says by how much.
const partsRule = z.object({
  subject: z.string().max(BROADCAST_LIMITS.subject * 4),
  body: z.string().max(BROADCAST_LIMITS.body * 2),
  footer: z.string().max(BROADCAST_LIMITS.footer * 4)
})

export const broadcastSaveSchema = z.object({
  /** The library picture to show as the cover. Null takes the cover out. Left out: it stays as it is. */
  coverMediaId: z.uuid({ error: 'Please pick the cover from the library.' }).nullable().optional(),
  /** What the cover shows, for people whose mail app does not load pictures. Left out: it stays as it is. */
  coverAlt: z.string().trim().max(SITE_MEDIA_ALT_MAX, { error: `The description of the cover can be ${SITE_MEDIA_ALT_MAX} characters at most.` }).optional(),
  /** The words, by language. A language that is left out stays as it is; one with three empty parts is taken out. */
  texts: z.record(langRule, partsRule).optional(),
  /** Languages that were made from an earlier English text, and that a person has read and found still right. */
  confirm: z.array(langRule).max(20).optional()
})

/** A picture for the text or the footer: a library picture by its id, or by the address the library gives for it. */
export const broadcastPictureSchema = z.object({
  mediaId: z.uuid({ error: 'Please pick the picture from the library.' }).optional(),
  url: z.string().trim().max(600).optional()
}).refine(v => !!v.mediaId !== !!v.url, { error: 'Please pick the picture from the library.' })

export const broadcastLangQuery = z.object({ lang: langRule.default(UI_LANGUAGE_DEFAULT) })
/** The preview: a language, and whether it is the email of a reader with a name saved ("yes") or without one. */
export const broadcastPreviewQuery = z.object({ lang: langRule.default(UI_LANGUAGE_DEFAULT), name: z.enum(['yes', 'no']).default('yes') })
export const broadcastTestSchema = z.object({ lang: langRule.default(UI_LANGUAGE_DEFAULT) })

// ---------- What is saved ----------

interface MediaRow { id: string; file_name: string; widths: number[] | null; width: number | null; alt: string; content_type: string; kind: string; status: string }
interface Row {
  id: string; status: BroadcastStatus; cover_media_id: string | null; cover_url: string | null; cover_alt: string
  texts: unknown; note: string; created_by_email: string; sent_by_email: string | null
  created_at: string; updated_at: string; sent_at: string | null; finished_at: string | null; canceled_at: string | null
}
const MEDIA_COLUMNS = 'id, file_name, widths, width, alt, content_type, kind, status'
const COLUMNS = 'id, status, cover_media_id, cover_url, cover_alt, texts, note, created_by_email, sent_by_email, created_at, updated_at, sent_at, finished_at, canceled_at'
const TABLE = 'email_broadcasts'
const FOOTER_TABLE = 'email_broadcast_footer'

const gone = () => createError({ statusCode: 404, message: 'This broadcast no longer exists.' })
const notDraft = () => createError({ statusCode: 409, message: 'This broadcast was sent in the meantime, so it cannot be changed any more. Reload this page.' })

export async function loadBroadcast(db: SupabaseClient, id: string): Promise<Row> {
  const { data, error } = await db.from(TABLE).select(COLUMNS).eq('id', id).maybeSingle()
  if (error) dbError(error, 'load broadcast')
  if (!data) throw gone()
  return data as unknown as Row
}

/**
 * The cover of the email: the broadcast's own copy of the picture that was picked (see makeCover). Renaming,
 * replacing or deleting the picture in the library later changes nothing in a draft, or in an email people have.
 */
const coverOf = (row: Row) => (row.cover_url ? { url: row.cover_url, alt: row.cover_alt } : null)

/** A broadcast as the emails are written from it. */
export const contentOf = (row: Row): BroadcastContent =>
  ({ id: row.id, texts: readBroadcastTexts(row.texts), cover: coverOf(row) })

// ---------- What the pages show ----------

const NO_PROGRESS: AdminBroadcastProgress = { total: 0, waiting: 0, sent: 0, failed: 0 }

async function progressOf(db: SupabaseClient, ids: string[]): Promise<Map<string, AdminBroadcastProgress>> {
  const out = new Map<string, AdminBroadcastProgress>()
  if (!ids.length) return out
  const { data, error } = await db.rpc('broadcast_progress', { p_ids: ids })
  if (error) dbError(error, 'read broadcast progress')
  for (const r of (data ?? []) as ({ broadcast_id: string } & AdminBroadcastProgress)[]) {
    out.set(r.broadcast_id, { total: Number(r.total), waiting: Number(r.waiting), sent: Number(r.sent), failed: Number(r.failed) })
  }
  return out
}

function toRow(row: Row, progress?: AdminBroadcastProgress): AdminBroadcastRow {
  const texts = readBroadcastTexts(row.texts)
  return {
    id: row.id, status: row.status, subject: broadcastEnglish(texts).subject, languages: broadcastVersions(texts),
    coverUrl: coverOf(row)?.url ?? null,
    createdBy: row.created_by_email, sentBy: row.sent_by_email,
    createdAt: row.created_at, updatedAt: row.updated_at, sentAt: row.sent_at, finishedAt: row.finished_at, canceledAt: row.canceled_at,
    progress: progress ?? NO_PROGRESS, note: row.note
  }
}

/** What "Translate with AI" has cost this month, in USD. */
export async function broadcastTranslateSpent(db: SupabaseClient): Promise<number> {
  const { data, error } = await db.rpc('broadcast_translate_spent')
  if (error) throw new Error(error.message)
  return Number(data ?? 0)
}

/** Whether this month's limit is used up, for the form. When it cannot be read, the form does not say so. */
const capReachedNow = (db: SupabaseClient): Promise<boolean> =>
  broadcastTranslateSpent(db).then(spent => !(spent < BROADCAST_TRANSLATE.monthlyCapUsd)).catch(() => false)

// ---------- The usual footer ----------

interface FooterRow { texts: unknown; saved_by_email: string; saved_at: string }

/**
 * The footer staff kept for every new broadcast, by language, or null when there is none. A broadcast never
 * depends on it: when it cannot be read, the page simply offers none.
 */
export async function loadUsualFooter(db: SupabaseClient): Promise<AdminBroadcastUsualFooter | null> {
  const { data, error } = await db.from(FOOTER_TABLE).select('texts, saved_by_email, saved_at').maybeSingle()
  if (error) {
    console.error('[broadcast] usual footer:', error.message)
    return null
  }
  const row = data as FooterRow | null
  const texts = readBroadcastFooters(row?.texts)
  return row && texts[UI_LANGUAGE_DEFAULT] ? { texts, savedBy: row.saved_by_email, savedAt: row.saved_at } : null
}

/** A broadcast with everything its page shows. */
export async function toBroadcast(event: H3Event, staff: Staff, row: Row): Promise<AdminBroadcast> {
  const db = useAdminSupabase(event)
  const draft = row.status === 'draft'
  const [progress, failures, capReached, usualFooter] = await Promise.all([
    draft ? null : progressOf(db, [row.id]),
    draft ? null : db.from('email_broadcast_recipients').select('email, error').eq('broadcast_id', row.id).eq('status', 'failed').order('email').limit(BROADCAST_FAILED_SHOWN),
    draft ? capReachedNow(db) : false,
    loadUsualFooter(db)
  ])
  if (failures?.error) dbError(failures.error, 'list broadcast failures')
  const texts = readBroadcastTexts(row.texts)
  return {
    ...toRow(row, progress?.get(row.id)),
    coverMediaId: row.cover_media_id,
    coverAlt: row.cover_alt,
    texts,
    states: Object.fromEntries(broadcastLanguages().map(l => [l.code, broadcastVersionState(texts, l.code)])),
    problem: draft ? broadcastSendProblem(texts) : null,
    translate: { capReached },
    usualFooter,
    failures: ((failures?.data ?? []) as { email: string; error: string | null }[]).map(f => ({ email: f.email, error: f.error ?? '' })),
    me: staff.email
  }
}

export async function listBroadcasts(event: H3Event, q: z.output<typeof broadcastListQuery>): Promise<AdminPage<AdminBroadcastRow>> {
  const db = useAdminSupabase(event)
  let query = db.from(TABLE).select(COLUMNS, { count: 'exact' })
  if (q.status) query = query.eq('status', q.status)
  const from = (q.page - 1) * q.pageSize
  const { data, error, count } = await query.order('created_at', { ascending: false }).range(from, from + q.pageSize - 1)
  if (error) dbError(error, 'list broadcasts')
  const rows = data as unknown as Row[]
  const progress = await progressOf(db, rows.filter(r => r.status !== 'draft').map(r => r.id))
  return { rows: rows.map(r => toRow(r, progress.get(r.id))), total: count ?? 0, page: q.page, pageSize: q.pageSize }
}

export async function getBroadcast(event: H3Event, staff: Staff, id: string): Promise<AdminBroadcast> {
  return toBroadcast(event, staff, await loadBroadcast(useAdminSupabase(event), id))
}

// ---------- Writing a draft ----------

/**
 * A new draft: empty, but for the usual footer when staff kept one. Only the English starts with it. Another
 * language gets its own saved footer when it is translated (broadcastTranslate.ts), or with one press in its box:
 * a language with a footer and nothing else would count as a version nobody has finished.
 */
export async function createBroadcast(event: H3Event, staff: Staff): Promise<AdminBroadcast> {
  const db = useAdminSupabase(event)
  const footer = (await loadUsualFooter(db))?.texts[UI_LANGUAGE_DEFAULT] ?? ''
  const { data, error } = await db.from(TABLE)
    .insert({ created_by: staff.id, created_by_email: staff.email, texts: { [UI_LANGUAGE_DEFAULT]: { subject: '', body: '', footer } } })
    .select(COLUMNS).single()
  if (error) dbError(error, 'create broadcast')
  const row = data as unknown as Row
  await logAdmin(event, staff, 'broadcast.create', null, { broadcast: row.id })
  return toBroadcast(event, staff, row)
}

/** A picture of the library, by its id or by its file name. Null when the library has no such finished file. */
async function findMedia(db: SupabaseClient, by: { id: string } | { fileName: string }): Promise<MediaRow | null> {
  const query = db.from('site_media').select(MEDIA_COLUMNS)
  const { data, error } = await ('id' in by ? query.eq('id', by.id) : query.eq('file_name', by.fileName)).maybeSingle()
  if (error) dbError(error, 'load library picture')
  const media = data as MediaRow | null
  return media && media.status === 'ready' ? media : null
}

async function loadCoverMedia(db: SupabaseClient, id: string): Promise<MediaRow> {
  const media = await findMedia(db, { id })
  if (!media) throw createError({ statusCode: 404, message: 'This picture is no longer in the library. Please pick another one.' })
  const problem = broadcastCoverProblem({ kind: media.kind, contentType: media.content_type })
  if (problem) throw createError({ statusCode: 422, message: problem })
  return media
}

// ---------- The cover: the broadcast's own copy of a library picture ----------

/** The folder in the bucket of the website's files where broadcasts keep their covers. The library never lists it. */
const COVER_FOLDER = 'email'

/** Where in the bucket a cover with this address is kept, or null when the address is not one of our covers. */
const coverPathOf = (base: string, url: string | null): string | null =>
  (url?.startsWith(`${base}/${COVER_FOLDER}/`) ? url.slice(base.length + 1) : null)

/** Takes a cover copy out of storage. A copy that stays behind by accident does no harm, so this never fails a save. */
async function dropCover(db: SupabaseClient, path: string | null) {
  if (!path) return
  const { error } = await db.storage.from(SITE_MEDIA_BUCKET).remove([path])
  if (error) console.error('[broadcast] remove cover:', error.message)
}

/**
 * Makes the broadcast its own copy of a library picture and gives back where it is. A photo becomes a JPG, because
 * the library keeps photos as WebP, which Outlook on Windows and some older mail apps show as an empty box. A GIF
 * is copied as it is, so one that moves keeps moving. Each copy has a new name: a mail app that still remembers
 * an earlier cover of this broadcast never shows that one in place of the new one.
 */
async function makeCover(db: SupabaseClient, base: string, id: string, media: MediaRow): Promise<{ url: string; path: string }> {
  const bucket = db.storage.from(SITE_MEDIA_BUCKET)
  const name = `${COVER_FOLDER}/${id}-${randomBytes(4).toString('hex')}`
  const failed = (why: string) => {
    console.error(`[broadcast] cover of ${id} from ${media.file_name}:`, why)
    return createError({ statusCode: 502, message: 'The cover picture could not be prepared just now. Please try again in a moment, or pick another picture.' })
  }

  if (broadcastCoverKept(media.content_type)) {
    const path = `${name}.gif`
    const { error } = await bucket.copy(mediaPath(media.file_name), path)
    if (error) throw failed(error.message)
    return { url: `${base}/${path}`, path }
  }

  // The smaller copy the library already has is enough when it is as wide as the email's copy will be.
  const { data: file, error } = await bucket.download(mediaPath(media.file_name, broadcastCoverCopy(media.widths ?? []) || undefined))
  if (error || !file) throw failed(error?.message ?? 'no file')
  let jpg: Buffer
  try {
    jpg = (await broadcastCoverJpeg(Buffer.from(await file.arrayBuffer()))).data
  } catch (err) {
    throw failed((err as Error).message)
  }
  const path = `${name}.jpg`
  // The name is never used again, so mail apps and browsers may keep the picture for a year.
  const { error: notSaved } = await bucket.upload(path, jpg, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false })
  if (notSaved) throw failed(notSaved.message)
  return { url: `${base}/${path}`, path }
}

// ---------- Pictures in the text and the footer ----------

/** What the text box needs to show a picture that was just put in. */
export interface BroadcastPictureMade { url: string; alt: string; width: number }

/** The start of the name of every picture copy of one broadcast. Its cover has no "-p-" in its name. */
const pictureStart = (id: string) => `${id}-p-`
/** The start of the name of the pictures that belong to the usual footer. They are kept for good (see saveBroadcastFooter). */
const FOOTER_PICTURE_START = 'footer-'

/**
 * Makes the broadcast its own copy of a library picture for the text or the footer, as for the cover: the library
 * keeps photos as WebP and logos often as SVG, which mail apps do not show. A picture that moves (GIF) is copied
 * as it is. Gives back where the copy is and how wide it is.
 */
async function makePicture(db: SupabaseClient, base: string, id: string, media: MediaRow): Promise<BroadcastPictureMade> {
  const bucket = db.storage.from(SITE_MEDIA_BUCKET)
  const name = `${COVER_FOLDER}/${pictureStart(id)}${randomBytes(4).toString('hex')}`
  const failed = (why: string) => {
    console.error(`[broadcast] picture of ${id} from ${media.file_name}:`, why)
    return createError({ statusCode: 502, message: 'The picture could not be prepared just now. Please try again in a moment, or pick another picture.' })
  }
  if (media.kind !== 'image' || !BROADCAST_PICTURE_TYPES.includes(media.content_type)) {
    throw createError({ statusCode: 422, message: `Only a picture can be put in an email (${BROADCAST_PICTURE_TYPE_WORDS}).` })
  }

  if (broadcastCoverKept(media.content_type)) {
    const path = `${name}.gif`
    const { error } = await bucket.copy(mediaPath(media.file_name), path)
    if (error) throw failed(error.message)
    return { url: `${base}/${path}`, alt: media.alt, width: media.width ?? BROADCAST_TEXT_WIDTH }
  }

  const { data: file, error } = await bucket.download(mediaPath(media.file_name, broadcastCoverCopy(media.widths ?? [], BROADCAST_PICTURE_COPY_WIDTH) || undefined))
  if (error || !file) throw failed(error?.message ?? 'no file')
  let made: Awaited<ReturnType<typeof broadcastPictureCopy>>
  try {
    made = await broadcastPictureCopy(Buffer.from(await file.arrayBuffer()), media.content_type)
  } catch (err) {
    throw failed((err as Error).message)
  }
  const path = `${name}.${made.type}`
  const { error: notSaved } = await bucket.upload(path, made.data, { contentType: made.type === 'png' ? 'image/png' : 'image/jpeg', cacheControl: '31536000', upsert: false })
  if (notSaved) throw failed(notSaved.message)
  return { url: `${base}/${path}`, alt: media.alt, width: made.width }
}

/**
 * "Picture" in the text box, or a library picture's address pasted into it: the draft gets its own copy of that
 * picture, and the box shows it. Nothing is saved in the draft yet; that happens with Save draft.
 */
export async function addBroadcastPicture(event: H3Event, id: string, input: z.output<typeof broadcastPictureSchema>): Promise<BroadcastPictureMade> {
  const db = useAdminSupabase(event)
  const row = await loadBroadcast(db, id)
  if (row.status !== 'draft') throw notDraft()
  const base = siteMediaBase(event)
  const pasted = input.url ? broadcastLibraryPicture(input.url) : null
  const media = input.mediaId
    ? await findMedia(db, { id: input.mediaId })
    : pasted && pasted.url.startsWith(`${base}/`) ? await findMedia(db, { fileName: pasted.fileName }) : null
  if (!media) throw createError({ statusCode: 404, message: 'This picture is not in the library (Website → Files). Upload it there first, then pick it here.' })
  const made = await makePicture(db, base, id, media)
  return pasted?.alt ? { ...made, alt: pasted.alt } : made
}

/**
 * A draft is about to be saved with the address of a library picture standing alone in a paragraph (typed, or
 * pasted where the text box did not catch it): the picture is put in its place, so the email never shows the
 * address as words.
 */
async function withLibraryPictures(db: SupabaseClient, base: string, id: string, texts: Record<string, { subject: string; body: string; footer: string }>) {
  const made = new Map<string, Promise<BroadcastPictureMade | null>>()
  const swap = (found: { fileName: string; url: string; alt: string }) => {
    if (!found.url.startsWith(`${base}/`)) return Promise.resolve(null)
    // The same picture in ten languages is copied once.
    if (!made.has(found.fileName)) made.set(found.fileName, findMedia(db, { fileName: found.fileName }).then(media => (media ? makePicture(db, base, id, media) : null)))
    return made.get(found.fileName)!.then(p => (p ? { src: p.url, alt: found.alt || p.alt, width: Math.min(p.width, BROADCAST_TEXT_WIDTH) } : null))
  }
  const out: typeof texts = {}
  for (const [code, text] of Object.entries(texts)) {
    out[code] = { subject: text.subject, body: await swapBroadcastLibraryPictures(text.body, swap), footer: await swapBroadcastLibraryPictures(text.footer, swap) }
  }
  return out
}

/** Why the pictures of these words cannot go out, or null: an email only shows the copies kept for broadcasts. */
function picturesProblem(base: string, texts: BroadcastTexts): string | null {
  for (const text of Object.values(texts)) {
    for (const picture of [...broadcastPictures(text.body), ...broadcastPictures(text.footer)]) {
      if (!picture.src.startsWith(`${base}/${COVER_FOLDER}/`)) return 'A picture in the text comes from somewhere else on the internet. Take it out, and put it in with the Picture button: it has to be in Website → Files first.'
    }
  }
  return null
}

/**
 * Takes the picture copies of a broadcast out of storage, but for the ones in `keep` (addresses). Called when a
 * draft is deleted (nobody was sent it) and when it is sent (what is not in the text then never will be). Never
 * while a draft is written: a picture may be in the box and not saved yet. A copy that stays behind does no harm.
 */
async function dropPictures(db: SupabaseClient, base: string, id: string, keep: ReadonlySet<string> = new Set()) {
  const bucket = db.storage.from(SITE_MEDIA_BUCKET)
  const { data, error } = await bucket.list(COVER_FOLDER, { search: pictureStart(id), limit: 1000 })
  if (error) return console.error('[broadcast] list pictures:', error.message)
  const paths = (data ?? []).filter(f => f.name.startsWith(pictureStart(id))).map(f => `${COVER_FOLDER}/${f.name}`).filter(path => !keep.has(`${base}/${path}`))
  if (!paths.length) return
  const { error: failed } = await bucket.remove(paths)
  if (failed) console.error('[broadcast] remove pictures:', failed.message)
}

const picturesIn = (texts: BroadcastTexts) => new Set(Object.values(texts).flatMap(t => [...broadcastPictures(t.body), ...broadcastPictures(t.footer)].map(p => p.src)))

/** Saves what staff changed in a draft: the cover, the words of any language, or both. */
export async function saveBroadcast(event: H3Event, staff: Staff, id: string, input: z.output<typeof broadcastSaveSchema>): Promise<AdminBroadcast> {
  const db = useAdminSupabase(event)
  const row = await loadBroadcast(db, id)
  if (row.status !== 'draft') throw notDraft()
  const change: Record<string, unknown> = {}
  const base = siteMediaBase(event)

  // The words first: when they cannot be saved, no picture is made for nothing.
  if (input.texts || input.confirm?.length) {
    const unknown = Object.keys(input.texts ?? {}).find(code => !isBroadcastLanguage(code))
    if (unknown) throw createError({ statusCode: 400, message: 'Please choose one of the website\'s languages.' })
    const typed = await withLibraryPictures(db, base, id, input.texts ?? {})
    const texts = mergeBroadcastTexts(readBroadcastTexts(row.texts), typed, input.confirm ?? [])
    const problem = broadcastTextsProblem(texts) ?? picturesProblem(base, texts)
    if (problem) throw createError({ statusCode: 422, message: problem })
    if (JSON.stringify(texts) !== JSON.stringify(readBroadcastTexts(row.texts))) change.texts = texts
  }

  let made: { url: string; path: string } | null = null
  let old: string | null = null
  // A picture was picked (the same one again counts too: it may have been replaced in the library since), or the
  // cover was taken out.
  if (input.coverMediaId !== undefined && (input.coverMediaId || row.cover_media_id || row.cover_url)) {
    const media = input.coverMediaId ? await loadCoverMedia(db, input.coverMediaId) : null
    made = media ? await makeCover(db, base, id, media) : null
    old = coverPathOf(base, row.cover_url)
    change.cover_media_id = media?.id ?? null
    change.cover_url = made?.url ?? null
    // A newly picked picture brings its own description along, unless the person typed one in the same save.
    change.cover_alt = media ? input.coverAlt ?? media.alt : ''
  } else if (input.coverAlt !== undefined && input.coverAlt !== row.cover_alt) {
    change.cover_alt = input.coverAlt
  }

  if (!Object.keys(change).length) return toBroadcast(event, staff, row)
  const { data, error } = await db.from(TABLE).update({ ...change, updated_at: new Date().toISOString() }).eq('id', id).eq('status', 'draft').select(COLUMNS).maybeSingle()
  if (error || !data) {
    // Not saved: the copy that was just made belongs to nothing.
    await dropCover(db, made?.path ?? null)
    if (error) dbError(error, 'save broadcast')
    throw notDraft()
  }
  // Saved: the cover it had before is not shown anywhere any more.
  await dropCover(db, old)
  return toBroadcast(event, staff, data as unknown as Row)
}

/** Deletes a draft. A broadcast that was sent is kept: it is the record of what people were emailed. */
export async function deleteBroadcast(event: H3Event, staff: Staff, id: string): Promise<{ ok: true }> {
  const db = useAdminSupabase(event)
  const row = await loadBroadcast(db, id)
  if (row.status !== 'draft') throw createError({ statusCode: 409, message: 'Only a draft can be deleted. A broadcast that was sent is kept as the record of what people were emailed.' })
  const { data, error } = await db.from(TABLE).delete().eq('id', id).eq('status', 'draft').select('id')
  if (error) dbError(error, 'delete broadcast')
  if (!data?.length) throw notDraft()
  // Nobody was sent it, so its copies of the cover and of the pictures in its text go with it. The library stays.
  const base = siteMediaBase(event)
  await dropCover(db, coverPathOf(base, row.cover_url))
  await dropPictures(db, base, id)
  await logAdmin(event, staff, 'broadcast.delete', null, { broadcast: id, subject: broadcastEnglish(readBroadcastTexts(row.texts)).subject })
  return { ok: true }
}

// ---------- Looking before sending ----------

/** Where the personal links of a preview or a test lead: pages that say it was only a test. Nobody is unsubscribed. */
const testLinks = (site: string) => ({ unsubscribeUrl: `${site}${BROADCAST_UNSUBSCRIBE_PAGE}?state=test`, preferencesUrl: `${site}${BROADCAST_PREFERENCES_PAGE}?state=test` })

const requireLanguage = (code: string) => {
  if (!isBroadcastLanguage(code)) throw createError({ statusCode: 400, message: 'Please choose one of the website\'s languages.' })
  return code
}

/**
 * The email as it will arrive in one language. A language with nothing written shows the English, as its readers
 * get. Where the words greet the reader by name, `named` shows it with a made-up name, and without `named` it is
 * the email of someone with no name saved.
 */
export async function previewBroadcast(event: H3Event, id: string, lang: string, named = true): Promise<AdminBroadcastPreview> {
  const row = await loadBroadcast(useAdminSupabase(event), id)
  const content = contentOf(row)
  const site = siteUrl(event)
  const code = broadcastLanguageFor(requireLanguage(lang), broadcastVersions(content.texts))
  const mail = buildBroadcastMail(content, code, site, testLinks(site), named)
  return { lang: code, ...(named ? fillBroadcastName(mail, BROADCAST_SAMPLE_NAME) : mail) }
}

/**
 * Sends the email to the staff member's own address, and to nobody else, so they can see it in a real mail app.
 * The subject starts with [Test]. Where the words greet the reader by name, it shows a made-up one.
 */
export async function sendBroadcastTest(event: H3Event, staff: Staff, id: string, input: z.output<typeof broadcastTestSchema>): Promise<{ to: string; lang: string }> {
  const row = await loadBroadcast(useAdminSupabase(event), id)
  const content = contentOf(row)
  const english = broadcastEnglish(content.texts)
  if (!english.subject || !english.body) throw createError({ statusCode: 422, message: 'Write the English subject and text first.' })
  const site = siteUrl(event)
  const code = broadcastLanguageFor(requireLanguage(input.lang), broadcastVersions(content.texts))
  const mail = fillBroadcastName(buildBroadcastMail(content, code, site, testLinks(site), true), BROADCAST_SAMPLE_NAME)
  await sendEmail(event, { to: staff.email, subject: `[Test] ${mail.subject}`, html: mail.html, text: mail.text, from: BROADCAST_FROM, replyTo: BROADCAST_REPLY_TO })
  await logAdmin(event, staff, 'broadcast.test', null, { broadcast: id, subject: english.subject, language: uiLanguage(code)?.name ?? code })
  return { to: staff.email, lang: code }
}

/** How many people the broadcast would go to if Send were pressed now, by the version they get. */
export async function broadcastAudience(event: H3Event, id: string): Promise<AdminBroadcastAudience> {
  const db = useAdminSupabase(event)
  const row = await loadBroadcast(db, id)
  const { data, error } = await db.rpc('broadcast_audience_counts')
  if (error) dbError(error, 'count broadcast audience')
  const counts = ((data ?? []) as { lang: string; people: number }[]).map(r => ({ lang: r.lang, people: Number(r.people) }))
  return broadcastAudienceSplit(counts, broadcastVersions(readBroadcastTexts(row.texts)))
}

// ---------- Sending ----------

/**
 * Send: the draft becomes a broadcast that is going out, and everyone who gets it is listed in the database in
 * the same step. The emails themselves leave with the timed job, within a minute. The cover is already the
 * broadcast's own copy (see makeCover), so nothing about it changes here. Picture copies that were made while
 * writing and are in no language's text any more are cleared away.
 */
export async function sendBroadcast(event: H3Event, staff: Staff, id: string): Promise<AdminBroadcast> {
  const db = useAdminSupabase(event)
  const row = await loadBroadcast(db, id)
  if (row.status !== 'draft') throw createError({ statusCode: 409, message: 'This broadcast was already sent. Reload this page.' })
  const texts = readBroadcastTexts(row.texts)
  const problem = broadcastSendProblem(texts)
  if (problem) throw createError({ statusCode: 422, message: problem })
  // Without these two nothing could go out: better to say so now than to leave a broadcast hanging.
  siteUrl(event)
  if (!useRuntimeConfig(event).resend.apiKey) throw createError({ statusCode: 503, message: 'Email is not available yet: the Resend key is missing in .env.' })

  const versions = broadcastVersions(texts)
  const { data, error } = await db.rpc('start_broadcast', { p_id: id, p_langs: versions, p_by: staff.email, p_batch: BROADCAST_SEND.batchSize })
  if (error) dbError(error, 'start broadcast')
  const people = Number(data ?? -1)
  if (people <= 0) {
    if (people < 0) throw notDraft()
    throw createError({ statusCode: 409, message: 'There is nobody to send this to: no login has a confirmed email address, or everyone has unsubscribed.' })
  }
  await logAdmin(event, staff, 'broadcast.send', null, {
    broadcast: id, subject: broadcastEnglish(texts).subject, people, languages: versions.map(code => uiLanguage(code)?.name ?? code).join(', ')
  })
  await dropPictures(db, siteMediaBase(event), id, picturesIn(texts))
  return getBroadcast(event, staff, id)
}

/** Stop: what has not been handed to the mail service yet stays unsent. What already went out cannot be taken back. */
export async function cancelBroadcast(event: H3Event, staff: Staff, id: string): Promise<AdminBroadcast> {
  const db = useAdminSupabase(event)
  const now = new Date().toISOString()
  const { data, error } = await db.from(TABLE).update({ status: 'canceled', canceled_at: now, updated_at: now, note: '' }).eq('id', id).eq('status', 'sending').select('id')
  if (error) dbError(error, 'stop broadcast')
  if (!data?.length) {
    const row = await loadBroadcast(db, id)
    throw createError({ statusCode: 409, message: row.status === 'sent' ? 'Every email of this broadcast has already gone out.' : 'This broadcast is not being sent right now.' })
  }
  const broadcast = await getBroadcast(event, staff, id)
  await logAdmin(event, staff, 'broadcast.cancel', null, { broadcast: id, subject: broadcast.subject, sent: broadcast.progress.sent, notSent: broadcast.progress.waiting })
  return broadcast
}

// ---------- Keeping a footer for next time ----------

/**
 * "Save as the usual footer": the footers of this broadcast, in every language that has one made from the English
 * as it is now, are kept, and every new broadcast starts with them. A picture in them (a logo) gets a copy that
 * belongs to the usual footer, because the copy of this broadcast goes away with its draft. Those copies are never
 * removed: emails that were sent with an earlier usual footer still show them.
 */
export async function saveBroadcastFooter(event: H3Event, staff: Staff, id: string): Promise<AdminBroadcast> {
  const db = useAdminSupabase(event)
  const row = await loadBroadcast(db, id)
  const footers = broadcastFootersToKeep(readBroadcastTexts(row.texts))
  if (!footers[UI_LANGUAGE_DEFAULT]) throw createError({ statusCode: 422, message: 'Write the English footer and save the draft first.' })

  const base = siteMediaBase(event)
  const folder = `${base}/${COVER_FOLDER}/`
  const bucket = db.storage.from(SITE_MEDIA_BUCKET)
  const kept = new Map<string, string>()
  for (const src of new Set(Object.values(footers).flatMap(f => broadcastPictures(f).map(p => p.src)))) {
    if (!src.startsWith(folder) || src.startsWith(folder + FOOTER_PICTURE_START)) continue
    const path = `${COVER_FOLDER}/${FOOTER_PICTURE_START}${randomBytes(4).toString('hex')}${src.slice(src.lastIndexOf('.'))}`
    const { error } = await bucket.copy(src.slice(base.length + 1), path)
    if (error) {
      console.error('[broadcast] usual footer picture:', error.message)
      throw createError({ statusCode: 502, message: 'The picture in the footer could not be kept just now. Please try again in a moment.' })
    }
    kept.set(src, `${base}/${path}`)
  }
  const texts = Object.fromEntries(Object.entries(footers).map(([code, footer]) => {
    let out = footer
    for (const [from, to] of kept) out = out.replaceAll(from, to)
    return [code, out]
  }))

  const { error } = await db.from(FOOTER_TABLE).upsert({ id: true, texts, saved_by_email: staff.email, saved_at: new Date().toISOString() })
  if (error) dbError(error, 'save usual footer')
  await logAdmin(event, staff, 'broadcast.footer', null, { broadcast: id, languages: Object.keys(texts).map(code => uiLanguage(code)?.name ?? code).join(', ') })
  if (row.status !== 'draft' || !kept.size) return toBroadcast(event, staff, row)

  // The draft shows the kept pictures too from now on, so its footers are, letter for letter, the usual ones. The
  // English changes by that (an address in it), so the languages made from it are tied to the new English.
  const before = readBroadcastTexts(row.texts)
  const oldKey = broadcastSourceKey(broadcastEnglish(before))
  const after: BroadcastTexts = {}
  for (const [code, version] of Object.entries(before)) {
    let footer = version.footer
    for (const [from, to] of kept) footer = footer.replaceAll(from, to)
    after[code] = { ...version, footer }
  }
  const newKey = broadcastSourceKey(broadcastEnglish(after))
  for (const [code, version] of Object.entries(after)) {
    if (code !== UI_LANGUAGE_DEFAULT && version.from === oldKey) version.from = newKey
  }
  const { data, error: notSaved } = await db.from(TABLE).update({ texts: after, updated_at: new Date().toISOString() }).eq('id', id).eq('status', 'draft').select(COLUMNS).maybeSingle()
  if (notSaved) dbError(notSaved, 'save broadcast')
  return toBroadcast(event, staff, (data as unknown as Row | null) ?? row)
}

/** "Forget it": new broadcasts start with an empty footer again. Broadcasts that have the footer keep it. */
export async function forgetBroadcastFooter(event: H3Event, staff: Staff, id: string): Promise<AdminBroadcast> {
  const db = useAdminSupabase(event)
  const row = await loadBroadcast(db, id)
  const { error } = await db.from(FOOTER_TABLE).delete().eq('id', true)
  if (error) dbError(error, 'forget usual footer')
  await logAdmin(event, staff, 'broadcast.footer_forget', null, { broadcast: id })
  return toBroadcast(event, staff, row)
}
