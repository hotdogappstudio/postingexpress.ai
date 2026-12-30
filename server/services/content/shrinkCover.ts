import { PREVIEW_COVER_PX } from '../../../shared/utils/scanPreviewArticle'

/** Shrinks a newly generated cover to 320 pixels wide. The scan page shows this small file, not the model's original. */
export async function shrinkPreviewCover(input: Buffer): Promise<{ data: Buffer; contentType: 'image/jpeg' }> {
  // Load sharp only when a cover is shrunk. A missing native binary must not crash the whole /scan article route.
  const { default: sharp } = await import('sharp')
  const data = await sharp(input, { failOn: 'none' })
    .rotate()
    .resize({ width: PREVIEW_COVER_PX, withoutEnlargement: false })
    .jpeg({ quality: 74 })
    .toBuffer()
  const meta = await sharp(data).metadata()
  if (meta.width !== PREVIEW_COVER_PX) throw new Error('The cover photo could not be made 320 pixels wide.')
  return { data, contentType: 'image/jpeg' }
}
