import { BROADCAST_COVER_COPY_WIDTH, BROADCAST_PICTURE_COPY_WIDTH } from '../../../shared/utils/broadcast'

/**
 * The cover of a broadcast email as every mail app shows it: a JPG, at most 1,200 pixels wide.
 *
 * The website's library keeps photos as WebP (or AVIF), which Outlook on Windows and some older mail apps show as
 * an empty box. So a broadcast never shows the library picture itself: when staff pick a cover, this makes the
 * broadcast a copy of its own. A see-through background becomes white, and a picture that was taken sideways is
 * turned upright. A picture narrower than 1,200 pixels keeps its size.
 */
export async function broadcastCoverJpeg(input: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  // Loaded only when a cover is made, as in content/shrinkCover.ts: if sharp cannot start, only this step fails.
  const { default: sharp } = await import('sharp')
  const made = await sharp(input, { failOn: 'none' })
    .rotate()
    .resize({ width: BROADCAST_COVER_COPY_WIDTH, withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 84 })
    .toBuffer()
  const meta = await sharp(made).metadata()
  if (meta.format !== 'jpeg' || !meta.width || !meta.height) throw new Error('The cover could not be made into a JPG.')
  // A copy in memory of our own. What sharp hands back still lies in the memory of its engine (the WebAssembly
  // build shares it between its workers), and an upload does not take bytes from there: it sends them as if they
  // were text, and the file that arrives is no picture any more. The first covers were saved broken that way.
  const data = Buffer.from(made)
  return { data, width: meta.width, height: meta.height }
}

/**
 * A picture for the text or the footer of a broadcast email (a photo, a logo), as every mail app shows it: at most
 * 1,072 pixels wide, twice the width of the text, so it stays sharp on a phone.
 *
 * A picture with a see-through background (most logos) becomes a PNG and keeps it. Every other picture becomes a
 * JPG, which is much smaller for a photo. A drawing (SVG), which no mail app shows, is made into a picture first.
 */
export async function broadcastPictureCopy(input: Buffer, contentType: string): Promise<{ data: Buffer; width: number; height: number; type: 'jpg' | 'png' }> {
  const { default: sharp } = await import('sharp')
  // A drawing has no pixels of its own: it is read at twice its stated size, so a small logo is still sharp.
  const open = () => sharp(input, contentType === 'image/svg+xml' ? { failOn: 'none', density: 144 } : { failOn: 'none' }).rotate()
    .resize({ width: BROADCAST_PICTURE_COPY_WIDTH, withoutEnlargement: true })
  const meta = await sharp(input, { failOn: 'none' }).metadata()
  const seeThrough = !!meta.hasAlpha && !(await sharp(input, { failOn: 'none' }).stats()).isOpaque
  const made = seeThrough
    ? await open().png({ compressionLevel: 9 }).toBuffer()
    : await open().flatten({ background: '#ffffff' }).jpeg({ quality: 84 }).toBuffer()
  const out = await sharp(made).metadata()
  if (out.format !== (seeThrough ? 'png' : 'jpeg') || !out.width || !out.height) throw new Error('The picture could not be made into a JPG or PNG.')
  // A copy in memory of our own, as for the cover: an upload does not take bytes from the memory of sharp's engine.
  return { data: Buffer.from(made), width: out.width, height: out.height, type: seeThrough ? 'png' : 'jpg' }
}
