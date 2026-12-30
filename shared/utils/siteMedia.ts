/**
 * The website's own files (pictures, videos, documents), managed by staff in the admin area under Website → Files.
 * (Customers' article pictures are something else: they live in the `article-images` bucket.)
 * Everything here is plain logic with no database in it, so it can be tested on its own.
 */

export const SITE_MEDIA_BUCKET = 'site-media'

export type SiteMediaKind = 'image' | 'video' | 'file'

/** The kinds of file the library takes. `ext` is how the file name ends. */
export const SITE_MEDIA_TYPES = [
  { ext: 'jpg', type: 'image/jpeg', kind: 'image', label: 'JPG' },
  { ext: 'png', type: 'image/png', kind: 'image', label: 'PNG' },
  { ext: 'webp', type: 'image/webp', kind: 'image', label: 'WebP' },
  { ext: 'avif', type: 'image/avif', kind: 'image', label: 'AVIF' },
  { ext: 'gif', type: 'image/gif', kind: 'image', label: 'GIF' },
  { ext: 'svg', type: 'image/svg+xml', kind: 'image', label: 'SVG' },
  { ext: 'mp4', type: 'video/mp4', kind: 'video', label: 'MP4' },
  { ext: 'webm', type: 'video/webm', kind: 'video', label: 'WebM' },
  { ext: 'pdf', type: 'application/pdf', kind: 'file', label: 'PDF' }
] as const satisfies readonly { ext: string; type: string; kind: SiteMediaKind; label: string }[]

export type SiteMediaType = typeof SITE_MEDIA_TYPES[number]

export const mediaTypeFor = (contentType: string): SiteMediaType | undefined =>
  SITE_MEDIA_TYPES.find(t => t.type === contentType.toLowerCase().split(';')[0]!.trim())

/** For the file picker: what it lets a person choose. */
export const SITE_MEDIA_ACCEPT = SITE_MEDIA_TYPES.map(t => t.type).join(',')
export const SITE_MEDIA_TYPE_WORDS = 'JPG, PNG, WebP, AVIF, GIF, SVG, MP4, WebM or PDF'

const MB = 1024 * 1024
/** The largest file of each kind, in bytes. For pictures this is the size after shrinking. */
export const SITE_MEDIA_LIMITS: Record<SiteMediaKind, number> = { image: 10 * MB, video: 50 * MB, file: 20 * MB }
export const SITE_MEDIA_KIND_WORDS: Record<SiteMediaKind, string> = { image: 'picture', video: 'video', file: 'document' }

/** How many bytes from the start of a file `looksLike` needs. */
export const SITE_MEDIA_HEAD_BYTES = 64

/**
 * True when the first bytes of a file are what its kind always starts with, so a file cannot be uploaded as a
 * picture while it is really something else. SVG is text and is checked with `safeSvg` instead.
 */
export function looksLike(contentType: string, head: Uint8Array): boolean {
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to))
  const starts = (...bytes: number[]) => bytes.every((b, i) => head[i] === b)
  switch (contentType) {
    case 'image/jpeg': return starts(0xff, 0xd8, 0xff)
    case 'image/png': return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
    case 'image/gif': return ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a'
    case 'image/webp': return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP'
    case 'image/avif': return ascii(4, 8) === 'ftyp' && /avi[fs]/.test(ascii(8, Math.min(head.length, 48)))
    case 'video/mp4': return ascii(4, 8) === 'ftyp'
    case 'video/webm': return starts(0x1a, 0x45, 0xdf, 0xa3)
    case 'application/pdf': return ascii(0, 5) === '%PDF-'
    default: return false
  }
}

/**
 * True for an SVG that is only a drawing. An SVG can carry scripts, event handlers and links to other pages, which a
 * browser runs when the file is opened on its own, so any of those (or anything that is not an SVG) is refused.
 */
export function safeSvg(text: string): boolean {
  const body = text.replace(/^\uFEFF/, '')
  if (!/^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*(<!doctype svg[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(body)) return false
  const risky = [
    /<\s*(script|foreignobject|iframe|embed|object|audio|video|handler|listener)\b/i,
    /\son[a-z]+\s*=/i,
    /\b(javascript|vbscript|data)\s*:/i,
    /<!entity/i,
    // Links may only point inside the drawing itself (href="#shape").
    /href\s*=\s*(?!["']?\s*#)/i,
    /@import|url\s*\(\s*(?!["']?\s*#)/i,
    /<\s*(set|animate)\b[^>]*\battributename\s*=\s*["']?\s*(href|xlink:href|on[a-z]+)/i
  ]
  return !risky.some(r => r.test(body))
}

/** A picture larger than this on its longest side is shrunk to it before it is uploaded. */
export const SITE_MEDIA_MAX_SIDE = 2560
/** The smaller copies made of a picture, by width in pixels, so phones load a small file. */
export const SITE_MEDIA_WIDTHS = [1280, 640] as const
/** The copies a picture of this width gets: only the ones smaller than the picture itself. */
export const mediaWidthsFor = (width: number | null | undefined): number[] =>
  (width ? SITE_MEDIA_WIDTHS.filter(w => width > w) : [])

/** Pictures the browser can shrink and save again. The others (GIF may move, SVG is a drawing) are kept as they are. */
export const SITE_MEDIA_SHRINKABLE = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const
export const isShrinkable = (contentType: string) => (SITE_MEDIA_SHRINKABLE as readonly string[]).includes(contentType)

export const SITE_MEDIA_NAME_MAX = 80
export const SITE_MEDIA_ALT_MAX = 300
/** Longer alt text is cut off by many screen readers and adds nothing for search engines. */
export const SITE_MEDIA_ALT_GOOD = 125
export const SITE_FOLDER_NAME_MAX = 60
/** Folders inside folders: at most this many levels. */
export const SITE_FOLDER_DEPTH = 4

/**
 * A file name search engines can read: lowercase English letters and numbers, words joined by hyphens, no extension.
 * "Flower Shop – Hong Kong (final).JPG" becomes "flower-shop-hong-kong-final". Empty when nothing usable is left
 * (for example a name written only in Chinese).
 */
export function cleanMediaBase(name: string): string {
  const known = SITE_MEDIA_TYPES.map(t => t.ext).join('|')
  const plain = name.trim().replace(new RegExp(`\\.(${known}|jpeg)$`, 'i'), '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  if (plain.length <= SITE_MEDIA_NAME_MAX) return plain
  const cut = plain.slice(0, SITE_MEDIA_NAME_MAX)
  // Cut at a whole word where there is one.
  return (cut.lastIndexOf('-') > 20 ? cut.slice(0, cut.lastIndexOf('-')) : cut).replace(/-+$/, '')
}

/** "flower-shop.webp" as its two parts. The extension is '' when the name has none we know. */
export function splitMediaName(fileName: string): { base: string; ext: string } {
  const at = fileName.lastIndexOf('.')
  const ext = at > 0 ? fileName.slice(at + 1).toLowerCase() : ''
  return SITE_MEDIA_TYPES.some(t => t.ext === ext) ? { base: fileName.slice(0, at), ext } : { base: fileName, ext: '' }
}

export const isMediaFileName = (name: string) =>
  name.length <= SITE_MEDIA_NAME_MAX + 5 && new RegExp(`^[a-z0-9]+(-[a-z0-9]+)*\\.(${SITE_MEDIA_TYPES.map(t => t.ext).join('|')})$`).test(name)

/** The first name that is still free: "photo.webp", then "photo-2.webp", "photo-3.webp"... */
export function freeMediaName(base: string, ext: string, taken: ReadonlySet<string>): string {
  const first = `${base}.${ext}`
  if (!taken.has(first)) return first
  for (let n = 2; n < 1000; n++) {
    const next = `${base.slice(0, SITE_MEDIA_NAME_MAX - String(n).length - 1)}-${n}.${ext}`
    if (!taken.has(next)) return next
  }
  return `${base.slice(0, SITE_MEDIA_NAME_MAX - 14)}-${Date.now()}.${ext}`
}

/** Where one file is kept in the bucket: the file itself, or one of its smaller copies. */
export const mediaPath = (fileName: string, width?: number) => (width ? `w${width}/${fileName}` : fileName)

/**
 * The public address of a file or one of its smaller copies. `base` is the public address of the bucket. The version
 * is part of the address once a file has been replaced, so browsers fetch the new one.
 */
export const mediaUrl = (base: string, fileName: string, version: number, width?: number) =>
  `${base}/${mediaPath(fileName, width)}${version > 1 ? `?v=${version}` : ''}`

/** A first alt text from a file name, for the person to improve: "flower-shop-hong-kong" becomes "Flower shop hong kong". */
export function altFromName(fileName: string): string {
  const words = splitMediaName(fileName).base.replace(/-+/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim()
  return words ? words[0]!.toUpperCase() + words.slice(1) : ''
}

/** 1,536 bytes as "1.5 KB". */
export function fileSizeText(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return '–'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < MB) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`
  return `${(bytes / MB).toFixed(bytes < 10 * MB ? 1 : 0)} MB`
}

/** A file's address with every sign that means something to a regular expression made harmless. */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Rewrites every link to one file inside a text (a guide's Markdown), after the file was renamed or replaced.
 * `base` is the public address of the bucket. Links to the file's smaller copies and links that carry an older
 * version number are rewritten too. Returns the text unchanged when it has no such link.
 * `widths`, when given, are the smaller copies the file has now: a link to a copy that no longer exists (the new
 * picture is smaller than the old one) then leads to the file itself.
 */
export function relinkMedia(text: string, base: string, from: string, to: { fileName: string; version: number; widths?: readonly number[] }): string {
  const link = new RegExp(`${escapeRe(base)}/(?:w(\\d+)/)?${escapeRe(from)}(\\?v=\\d+)?(?![a-z0-9.-])`, 'g')
  return text.replace(link, (_whole, copy: string | undefined) => {
    const width = copy && (!to.widths || to.widths.includes(Number(copy))) ? Number(copy) : undefined
    return `${base}/${mediaPath(to.fileName, width)}${to.version > 1 ? `?v=${to.version}` : ''}`
  })
}

/** Whether a text links to this file. */
export const linksToMedia = (text: string, base: string, fileName: string) =>
  new RegExp(`${escapeRe(base)}/(w\\d+/)?${escapeRe(fileName)}(?![a-z0-9.-])`).test(text)
