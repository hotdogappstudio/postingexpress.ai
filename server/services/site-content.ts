import type { H3Event } from 'h3'

/**
 * What staff changed on the public pages (Website → Pages in the admin area), read for the public website: the
 * title and description of a page, its visible text, and the library pictures chosen for its picture spots.
 *
 * The public pages must never wait on this or break because of it: everything saved is read in one go and kept in
 * memory for a minute, a slow database is given up on after two seconds, and when nothing can be read the pages show
 * the text and pictures that are written in the site's code.
 */

const KEEP_MS = 60_000
const GIVE_UP_MS = 2000

let kept: { at: number; pages: Map<string, SitePageSaved>; pictures: Map<string, SitePictureSaved> } | null = null
let reading: Promise<void> | null = null

const line = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)

/**
 * Only what the public pages may show is passed on, whatever else is in the row. With the page's address, the
 * visible text staff changed is passed on too, checked against the page's list of text: a field that no longer
 * exists, or that could not be shown, is dropped and the page shows its original there.
 */
export function toSitePageSaved(live: unknown, path?: string): SitePageSaved {
  const j = (live && typeof live === 'object' ? live : {}) as Record<string, unknown>
  const title = line(j.title)
  const description = line(j.description)
  const def = path ? pageTextDef(path) : undefined
  const text = def ? cleanPageText(def, j.text) : {}
  return { ...(title ? { title } : {}), ...(description ? { description } : {}), ...(Object.keys(text).length ? { text } : {}) }
}

/** The public address of the bucket the website's files are in. A file's address is this, a slash, and its file name. */
export const siteMediaBase = (event?: H3Event) =>
  `${String(useRuntimeConfig(event).supabase.url).replace(/\/$/, '')}/storage/v1/object/public/${SITE_MEDIA_BUCKET}`

interface SlotRow {
  slot: string
  media: { file_name: string; version: number; widths: number[] | null; alt: string; width: number | null; height: number | null; kind: string; status: string } | null
}

/** A library file as a public page shows it. */
export const toSitePicture = (base: string, m: NonNullable<SlotRow['media']>): SitePictureSaved => ({
  url: mediaUrl(base, m.file_name, m.version),
  alt: m.alt,
  width: m.width,
  height: m.height,
  copies: [...(m.widths ?? [])].sort((a, b) => a - b).map(width => ({ width, url: mediaUrl(base, m.file_name, m.version, width) }))
})

async function read(event: H3Event): Promise<void> {
  const db = useAdminSupabase(event)
  const [pages, slots] = await Promise.all([
    db.from('site_page_content').select('path, live').limit(1000),
    db.from('site_slots').select('slot, media:site_media (file_name, version, widths, alt, width, height, kind, status)').limit(500)
  ])
  if (pages.error) throw new Error(pages.error.message)
  // The pictures are read on their own: if they cannot be, the titles are still used and the pictures stay as they were.
  let pictures = kept?.pictures ?? new Map<string, SitePictureSaved>()
  if (slots.error) console.error('[site-content] read picture spots:', slots.error.message)
  else {
    const base = siteMediaBase(event)
    pictures = new Map()
    for (const r of slots.data as unknown as SlotRow[]) {
      // A spot that is no longer in the code, or a file that is not a finished picture, is skipped: the original shows.
      if (siteSlot(r.slot) && r.media?.status === 'ready' && r.media.kind === 'image') pictures.set(r.slot, toSitePicture(base, r.media))
    }
  }
  kept = { at: Date.now(), pages: new Map((pages.data as { path: string; live: unknown }[]).map(r => [r.path, toSitePageSaved(r.live, r.path)])), pictures }
}

function refresh(event: H3Event): Promise<void> {
  reading ??= read(event)
    .catch((err) => {
      console.error('[site-content] read saved page text:', (err as Error).message)
      // Not asked again for a minute, so a database that is down does not slow every page.
      kept = { at: Date.now(), pages: kept?.pages ?? new Map(), pictures: kept?.pictures ?? new Map() }
    })
    .finally(() => { reading = null })
  return reading
}

/** What staff saved for one public page. Empty when nothing was changed, or when it cannot be read right now. */
export async function sitePageSaved(event: H3Event, path: string): Promise<SitePageSaved> {
  if (!isSupabaseConfigured(event)) return {}
  if (!kept) {
    await Promise.race([refresh(event), new Promise<void>(resolve => setTimeout(resolve, GIVE_UP_MS))])
    // Still nothing: this page and the ones after it show what is in the code, until the answer arrives.
    kept ??= { at: Date.now(), pages: new Map(), pictures: new Map() }
  } else if (Date.now() - kept.at > KEEP_MS) {
    // The page gets what is in memory now; the next one gets the fresh copy.
    const job = refresh(event)
    event.waitUntil?.(job)
  }
  const pictures: Record<string, SitePictureSaved> = {}
  for (const s of siteSlotsOn(path)) {
    const chosen = kept.pictures.get(s.id)
    if (chosen) pictures[s.id] = chosen
  }
  return { ...kept.pages.get(path), ...(Object.keys(pictures).length ? { pictures } : {}) }
}

// ---------- Other languages ----------
// The translations of what staff saved (see server/services/admin/siteTranslate.ts), read per page and language the
// first time that page is opened in that language, and kept for a minute like the rest.

const keptTranslations = new Map<string, { at: number; texts: Record<string, string> }>()
const readingTranslations = new Map<string, Promise<void>>()
/** Goes up when staff save a change, so an answer that was asked for before the change is not kept after it. */
let translationsChanged = 0

/** Every translation saved for one page in one language: English text → translation. */
async function readPageTranslations(event: H3Event, path: string, lang: string): Promise<Record<string, string>> {
  const db = useAdminSupabase(event)
  const texts: Record<string, string> = {}
  // The database hands out 1,000 rows at a time.
  for (let from = 0; from < 10_000; from += 1000) {
    const { data, error } = await db.from('site_page_translations').select('source, text').eq('path', path).eq('lang', lang).order('id').range(from, from + 999)
    if (error) throw new Error(error.message)
    for (const r of data as { source: string; text: string }[]) texts[r.source] = r.text
    if (data.length < 1000) break
  }
  return texts
}

function refreshTranslations(event: H3Event, path: string, lang: string, key: string): Promise<void> {
  let job = readingTranslations.get(key)
  if (!job) {
    const asked = translationsChanged
    const mine: Promise<void> = readPageTranslations(event, path, lang)
      .then((texts) => { if (asked === translationsChanged) keptTranslations.set(key, { at: Date.now(), texts }) })
      .catch((err) => {
        console.error('[site-content] read page translations:', (err as Error).message)
        // Not asked again for a minute, so a database that is down does not slow every page.
        if (asked === translationsChanged) keptTranslations.set(key, { at: Date.now(), texts: keptTranslations.get(key)?.texts ?? {} })
      })
      .finally(() => { if (readingTranslations.get(key) === mine) readingTranslations.delete(key) })
    readingTranslations.set(key, mine)
    job = mine
  }
  return job
}

/**
 * For a page opened in another language than English: the translations of the English that is on the page now
 * (its title, description and every piece of its visible text), as English → that language. `saved` is what
 * sitePageSaved gave for the page. A translation made from an earlier English text is not passed on. Empty when
 * there are none, or when they cannot be read right now: the page then shows the website's own translation, or English.
 */
export async function sitePageTranslations(event: H3Event, path: string, lang: string, saved: SitePageSaved): Promise<Record<string, string>> {
  if (!isSupabaseConfigured(event)) return {}
  const key = `${lang} ${path}`
  const have = keptTranslations.get(key)
  if (!have) await Promise.race([refreshTranslations(event, path, lang, key), new Promise<void>(resolve => setTimeout(resolve, GIVE_UP_MS))])
  else if (Date.now() - have.at > KEEP_MS) event.waitUntil?.(refreshTranslations(event, path, lang, key))
  const all = keptTranslations.get(key)?.texts ?? {}
  const page = sitePage(path)
  // A Learn guide has its original title and description in its own file, which is not read here. The few
  // translations it has are all passed on: the page only uses the one whose English it really shows.
  if (!page) return all
  const texts: Record<string, string> = {}
  const boxes = sitePageBoxes({
    title: saved.title ?? page.title, description: saved.description ?? page.description,
    originalTitle: page.title, originalDescription: page.description, def: pageTextDef(path), text: saved.text
  })
  for (const box of boxes) if (Object.hasOwn(all, box.english)) texts[box.english] = all[box.english]!
  return texts
}

/** After staff save a change: the next page view reads the database again. */
export function forgetSitePages(): void {
  kept = null
  keptTranslations.clear()
  readingTranslations.clear()
  translationsChanged++
}
