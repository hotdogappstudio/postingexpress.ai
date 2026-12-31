/**
 * Gets a photo ready in the browser before it is sent: our server takes 4.5 MB at most, and a phone's photo is often
 * more. At most 2048 pixels on the longest side, saved as JPG. The server saves it once more (brandPictures.service.ts).
 */
const SIDE = 2048
const PICK_BYTES = 30 * 1024 * 1024
export const BRAND_PICTURE_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif'

/** Sends one photo of the product to a campaign. `base`: the address of the campaign. */
export async function sendCampaignPhoto(base: string, file: File): Promise<void> {
  const body = new FormData()
  body.append('file', await prepareBrandPicture(file), 'photo.jpg')
  await $fetch(`${base}/photos`, { method: 'POST', body })
}

export async function prepareBrandPicture(file: File): Promise<Blob> {
  if (file.size > PICK_BYTES) throw new UploadProblem(tx('This picture is too big. Please choose a smaller one.'))
  // 'from-image' turns a phone photo the right way up. Safari opens an iPhone's HEIC photo, other browsers do not.
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new UploadProblem(tx('This picture could not be opened. Please choose a JPG, PNG or WebP picture.'))
  })
  try {
    const size = fitInside(picture.width, picture.height, SIDE)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new UploadProblem(tx('Your browser could not open this picture. Please try another browser.'))
    // JPG has no see-through parts: without this they would turn black.
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, size.width, size.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(picture, 0, 0, size.width, size.height)
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.9))
    if (!blob) throw new UploadProblem(tx('Your browser could not make this picture smaller. Please try another browser.'))
    return blob
  } finally {
    picture.close()
  }
}
