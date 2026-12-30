/**
 * The picture spots of the public website: every place that shows a photo staff can swap in the admin area
 * (Website → Pages → Pictures). The picture named here is "the original": it is what the page shows until staff
 * choose a file from the library for the spot, and again after they press "Back to the original".
 *
 * A picture that appears in several places is one spot, so one swap changes them all. Pages show a spot with the
 * SitePicture component.
 */
export interface SiteSlot {
  /** Never change an id once it is live: the saved choice is kept under it. */
  id: string
  /** What staff see in the list. */
  name: string
  /** The public pages that show it. */
  pages: readonly string[]
  /** The original: a file in public/, or a stock photo on Unsplash by its photo id. */
  original: { file: string } | { unsplash: string }
  /** The file name and alt text suggested when the original is copied into the library. Staff can change both. */
  fileName: string
  alt: string
}

const section = (id: string, name: string, file: string, fileName: string, alt: string): SiteSlot =>
  ({ id, name: `Section photo: ${name}`, pages: ['/'], original: { file }, fileName, alt })

export const SITE_SLOTS: readonly SiteSlot[] = [
  section('home-photo-cafe', 'the café with no customers', '/images/cafe-owner-waiting-for-customers.jpg', 'cafe-owner-waiting-for-customers', 'Café owner polishing a cup behind the counter of his empty coffee shop'),
  section('home-photo-helper', 'the helper at her laptop', '/images/marketing-helper-at-her-laptop.jpg', 'marketing-helper-at-her-laptop', 'Smiling woman working on a laptop in a bright office, with a chart of rising visitors on the screen behind her'),
  section('home-photo-city', 'two people looking at their phones', '/images/customers-searching-on-their-phones.jpg', 'customers-searching-on-their-phones', 'A woman and a man walking down a city street, smiling at their phones'),
  // The cover photo of the sample article in step 4 of "How our AI articles work". It has no words on it, like the
  // cover photos the product makes, so it suits every language.
  section('home-photo-article-cover', 'the cover photo of the sample article', '/images/first-date-bouquet-on-a-cafe-table.jpg', 'first-date-bouquet-on-a-cafe-table', 'Bouquet of pink and peach flowers wrapped in brown paper on a café table, next to a cup of coffee')
  // The faces next to customer reviews are not spots: each review carries its writer's own picture (Website → Reviews).
]

export const siteSlot = (id: string): SiteSlot | undefined => SITE_SLOTS.find(s => s.id === id)

/** The spots one public page shows, in the order of the list above. */
export const siteSlotsOn = (path: string): SiteSlot[] => SITE_SLOTS.filter(s => s.pages.includes(path))

/**
 * The address of a spot's original picture. A stock photo is asked for at the size the page needs: `width` pixels
 * wide and `ratio` times as tall, cut around the face. A file of our own returns the JPG master (admin previews and
 * "copy into the library"); public pages use `slotOriginalDisplayUrl` / `slotOriginalSrcset` instead.
 */
export function slotOriginalUrl(slot: SiteSlot, width = 600, ratio = 1): string {
  if ('file' in slot.original) return slot.original.file
  return `https://images.unsplash.com/photo-${slot.original.unsplash}?w=${width}&h=${Math.round(width * ratio)}&fit=crop&crop=faces&auto=format&q=70`
}

/**
 * The original in the quality worth keeping, for copying it into the library: a stock photo is asked for large and
 * as a JPG (the upload then shrinks it and saves it as WebP like any other picture).
 */
export function slotCopyUrl(slot: SiteSlot): string {
  if ('file' in slot.original) return slot.original.file
  return `https://images.unsplash.com/photo-${slot.original.unsplash}?w=1200&h=1380&fit=crop&crop=faces&fm=jpg&q=85`
}

/**
 * WebP widths kept next to a public original under `public/images/` (`name-640.webp`, …): one for phones and one
 * for desktop screens.
 */
export function slotOriginalWidths(slot: SiteSlot): readonly number[] {
  if (!('file' in slot.original)) return []
  return [640, 1280]
}

/** Narrowest first. Empty for a stock-photo original (Unsplash already sizes the URL). */
export function slotOriginalCopies(slot: SiteSlot): { width: number; url: string }[] {
  if (!('file' in slot.original)) return []
  const base = slot.original.file.replace(/\.[^.]+$/, '')
  return slotOriginalWidths(slot).map(width => ({ width, url: `${base}-${width}.webp` }))
}

/**
 * What a public page shows when no library picture is chosen: the narrowest WebP copy as the fallback `src`, so a
 * phone never downloads the JPG master or a desktop-sized file when `srcset` is ignored. Wider screens pick from
 * `slotOriginalSrcset`. Falls back to `slotOriginalUrl` when the spot has no local file copies.
 */
export function slotOriginalDisplayUrl(slot: SiteSlot, width = 600, ratio = 1): string {
  const copies = slotOriginalCopies(slot)
  if (copies.length) return copies[0]!.url
  return slotOriginalUrl(slot, width, ratio)
}

/** Srcset for a file original's WebP copies. Empty when there is nothing to choose from. */
export function slotOriginalSrcset(slot: SiteSlot): string {
  const copies = slotOriginalCopies(slot)
  if (!copies.length) return ''
  return copies.map(c => `${c.url} ${c.width}w`).join(', ')
}

/** A library picture as a public page needs it: its address, alt text, size, and the smaller copies for phones. */
export interface SitePictureSaved {
  url: string
  alt: string
  width: number | null
  height: number | null
  /** Narrowest first. */
  copies: { width: number; url: string }[]
}

/**
 * What the browser is offered for a library picture: every copy with its width, so a phone loads a small file and a
 * large screen the full one. Empty when the picture has no copies (it is small, or a drawing).
 */
export function pictureSrcset(p: SitePictureSaved): string {
  if (!p.copies.length || !p.width) return ''
  return [...p.copies, { width: p.width, url: p.url }].map(c => `${c.url} ${c.width}w`).join(', ')
}
