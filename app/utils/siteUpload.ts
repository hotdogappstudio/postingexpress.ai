/**
 * Getting a file ready in the browser and sending it to the website's library (admin → Website → Files).
 *
 * Pictures are made smaller here, before they are sent: at most 2560 pixels on the longest side, saved as WebP, with
 * smaller copies for phones. It happens in the browser because the file goes straight from the browser to storage
 * (our own server refuses anything over 4.5 MB), so the server never has the picture to work on.
 * Moving GIFs, SVG drawings, PDFs and videos are sent as they are.
 */

export interface PreparedUpload {
  /** What will be sent: the shrunk picture, or the file as it was chosen. */
  main: Blob
  contentType: string
  /** In pixels. Null when it could not be read (a PDF, or a drawing without a size). */
  width: number | null
  height: number | null
  /** The smaller copies, widest first. */
  copies: { width: number; blob: Blob }[]
  originalBytes: number
  /** True when what will be sent is not the chosen file itself. */
  changed: boolean
}

/** Something about the chosen file or the sending of it that the person can act on. The message is written for them. */
export class UploadProblem extends Error {}
/** What went wrong with an upload, in words for the person: ours, the server's, or a general line. */
export const uploadProblemText = (err: unknown) => (err instanceof UploadProblem ? err.message : apiErrorMessage(err))

const EXTENSIONS: Record<string, string> = { jpeg: 'image/jpeg', ...Object.fromEntries(SITE_MEDIA_TYPES.map(t => [t.ext, t.type])) }

/** Some systems hand over a file without saying what it is; then the end of its name decides. */
export function fileContentType(file: File): string {
  if (file.type && mediaTypeFor(file.type)) return file.type.toLowerCase()
  return EXTENSIONS[file.name.split('.').pop()?.toLowerCase() ?? ''] ?? file.type.toLowerCase()
}

/** The formats a browser can save a picture in. (No browser saves AVIF.) */
const SAVABLE = ['image/webp', 'image/jpeg', 'image/png']
const QUALITY = 0.82

async function save(picture: ImageBitmap, width: number, height: number, type: string): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  // JPG has no see-through parts: without this they would turn black.
  if (type === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, height) }
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(picture, 0, 0, width, height)
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, QUALITY))
  // A browser that cannot save this format quietly saves a PNG instead. That is not what was asked for.
  return blob && blob.type === type ? blob : null
}

const scaled = (w: number, h: number, toWidth: number) => ({ width: toWidth, height: Math.max(1, Math.round(h * toWidth / w)) })

function sizeFromElement(file: File, kind: 'img' | 'video'): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const done = (size: { width: number; height: number } | null) => { clearTimeout(timer); URL.revokeObjectURL(url); resolve(size && size.width > 0 && size.height > 0 ? size : null) }
    const timer = setTimeout(() => done(null), 5000)
    if (kind === 'video') {
      const el = document.createElement('video')
      el.preload = 'metadata'
      el.onloadedmetadata = () => done({ width: el.videoWidth, height: el.videoHeight })
      el.onerror = () => done(null)
      el.src = url
    } else {
      const el = new Image()
      el.onload = () => done({ width: el.naturalWidth, height: el.naturalHeight })
      el.onerror = () => done(null)
      el.src = url
    }
  })
}

/**
 * Gets one chosen file ready to send.
 * `keep`: send the file exactly as it is (smaller copies are still made where the browser can).
 * `as`: the format the result must have, for replacing a file that already has an address ending in that format.
 * Throws a plain-language Error when the file cannot be used.
 */
export async function prepareUpload(file: File, opts: { keep?: boolean; as?: string } = {}): Promise<PreparedUpload> {
  const contentType = fileContentType(file)
  const type = mediaTypeFor(contentType)
  if (!type) throw new UploadProblem(`This kind of file cannot be uploaded. Please use ${SITE_MEDIA_TYPE_WORDS}.`)
  const mustBe = opts.as ? mediaTypeFor(opts.as) : undefined
  const asIs = (size: { width: number; height: number } | null): PreparedUpload =>
    ({ main: file, contentType, width: size?.width ?? null, height: size?.height ?? null, copies: [], originalBytes: file.size, changed: false })
  const wrongKind = () => new UploadProblem(`This file is a ${type.label}. The file it replaces is a ${mustBe!.label}, and its address ends in .${mustBe!.ext}. Please choose a ${mustBe!.label} file, or upload this one as a new file.`)

  if (!isShrinkable(contentType)) {
    if (mustBe && mustBe.type !== contentType) throw wrongKind()
    return asIs(type.kind === 'file' ? null : await sizeFromElement(file, type.kind === 'video' ? 'video' : 'img'))
  }

  let picture: ImageBitmap
  try {
    // 'from-image' turns a phone photo the right way up.
    picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // The browser cannot open it (some cannot read AVIF). It can still be sent as it is.
    if (mustBe && mustBe.type !== contentType) throw wrongKind()
    return asIs(await sizeFromElement(file, 'img'))
  }

  try {
    const full = { width: picture.width, height: picture.height }
    const longest = Math.max(full.width, full.height)
    const fits = longest <= SITE_MEDIA_MAX_SIDE
    const size = fits ? full : { width: Math.round(full.width * SITE_MEDIA_MAX_SIDE / longest), height: Math.round(full.height * SITE_MEDIA_MAX_SIDE / longest) }

    let main: Blob = file
    let mainType = contentType
    let mainSize = full
    // Replacing a file of another format: the picture has to be saved in the format the address ends in.
    const mustConvert = !!mustBe && mustBe.type !== contentType
    if (!opts.keep || mustConvert) {
      // First the format that is wanted; a browser that cannot save WebP keeps the picture's own format.
      const tries = [mustBe?.type ?? 'image/webp', ...(mustBe ? [] : [contentType])].filter(t => SAVABLE.includes(t))
      let made: Blob | null = null
      for (const t of tries) {
        made = await save(picture, size.width, size.height, t)
        if (made) break
      }
      if (!made) {
        if (mustConvert) throw wrongKind()
        if (!fits) throw new UploadProblem(`This picture is larger than ${SITE_MEDIA_MAX_SIDE} pixels and your browser could not make it smaller. Please make it smaller first, or switch on "Keep the files as they are".`)
      } else if (mustConvert || !fits || made.size < file.size) {
        // Otherwise the chosen file is already as light as what was made from it, and it is sent as it is.
        main = made
        mainType = made.type
        mainSize = size
      }
    }

    const copies: PreparedUpload['copies'] = []
    if (SAVABLE.includes(mainType)) {
      for (const w of mediaWidthsFor(mainSize.width)) {
        const s = scaled(mainSize.width, mainSize.height, w)
        const blob = await save(picture, s.width, s.height, mainType)
        if (blob) copies.push({ width: w, blob })
      }
    }
    return { main, contentType: mainType, width: mainSize.width, height: mainSize.height, copies, originalBytes: file.size, changed: main !== file }
  } finally {
    picture.close()
  }
}

/** Everything that will be sent for one file, in bytes: the file and its smaller copies. */
export const uploadBytes = (p: PreparedUpload) => p.main.size + p.copies.reduce((n, c) => n + c.blob.size, 0)

/** Sends one file to a one-time storage address. `onSent` is told how many bytes have gone so far. */
export function sendToStorage(url: string, blob: Blob, contentType: string, onSent: (bytes: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const failed = () => reject(new UploadProblem('The file could not be sent. Check your connection and try again.'))
    const form = new FormData()
    // Browsers may keep the file for a year: when a file is replaced its address changes (it gets a version number).
    form.append('cacheControl', '31536000')
    form.append('', new File([blob], 'file', { type: contentType }))
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('x-upsert', 'true')
    xhr.upload.onprogress = e => onSent(Math.min(e.loaded, blob.size))
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? (onSent(blob.size), resolve()) : failed())
    xhr.onerror = failed
    xhr.onabort = failed
    xhr.send(form)
  })
}

async function sendAll(ticket: SiteUploadTicket, p: PreparedUpload, onProgress?: (fraction: number) => void): Promise<void> {
  const total = uploadBytes(p) || 1
  let before = 0
  for (const upload of ticket.uploads) {
    const blob = upload.width ? p.copies.find(c => c.width === upload.width)?.blob : p.main
    if (!blob) continue
    await sendToStorage(upload.url, blob, p.contentType, sent => onProgress?.(Math.min(1, (before + sent) / total)))
    before += blob.size
  }
}

/** Uploads a new file to the library and returns it as the library lists it. */
export async function uploadSiteFile(p: PreparedUpload, meta: { name: string; alt: string; folderId: string | null }, onProgress?: (fraction: number) => void): Promise<SiteMediaFile> {
  const ticket = await $fetch<SiteUploadTicket>('/api/admin/website/files', {
    method: 'POST',
    body: { ...meta, contentType: p.contentType, sizeBytes: p.main.size, width: p.width, height: p.height, widths: p.copies.map(c => c.width) }
  })
  try {
    await sendAll(ticket, p, onProgress)
  } catch (err) {
    // The upload stopped half-way: what did arrive is cleared, so trying again gets the same name.
    await $fetch(`/api/admin/website/files/${ticket.id}`, { method: 'DELETE' }).catch(() => {})
    throw err
  }
  return $fetch<SiteMediaFile>(`/api/admin/website/files/${ticket.id}/done`, { method: 'POST', body: { width: p.width, height: p.height } })
}

/** Puts a new version in the place of a file. Its name and address stay the same. */
export async function replaceSiteFile(id: string, p: PreparedUpload, onProgress?: (fraction: number) => void): Promise<SiteMediaFile> {
  const ticket = await $fetch<SiteUploadTicket>(`/api/admin/website/files/${id}/replace`, {
    method: 'POST',
    body: { contentType: p.contentType, sizeBytes: p.main.size, widths: p.copies.map(c => c.width) }
  })
  await sendAll(ticket, p, onProgress)
  return $fetch<SiteMediaFile>(`/api/admin/website/files/${id}/done`, { method: 'POST', body: { width: p.width, height: p.height } })
}
