/**
 * Getting the pictures of a review ready in the browser, and sending a review's files to storage.
 *
 * A photo is made smaller before it is sent: at most 1600 pixels on the longest side, with a 640-pixel copy for the
 * grid, saved as WebP (or as JPG by a browser that cannot save WebP). A profile picture becomes a 160-pixel square.
 * It happens here because the files go straight from the browser to storage: our own server refuses anything over
 * 4.5 MB and never has the file to work on. Saving a picture again this way also drops what a phone writes into a
 * photo, such as where it was taken. Videos are in reviewVideo.ts.
 */

import type { PreparedVideo } from './reviewVideo'

export interface ReviewPicture {
  blob: Blob
  type: 'webp' | 'jpeg'
}

export interface PreparedPhoto {
  full: Blob
  small: Blob
  type: 'webp' | 'jpeg'
  width: number
  height: number
}

const QUALITY = 0.82
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const PHOTO_ENDINGS = ['jpg', 'jpeg', 'png', 'webp']
export const REVIEW_PHOTO_ACCEPT = PHOTO_TYPES.join(',')

type Drawable = ImageBitmap | HTMLCanvasElement | HTMLVideoElement

/** Draws a part of a picture at the size asked for and saves it. `as`: the format it must have, when a copy has to match. */
async function saveDrawn(source: Drawable, cut: { x: number; y: number; w: number; h: number }, width: number, height: number, as?: 'webp' | 'jpeg'): Promise<ReviewPicture> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new UploadProblem(tx('Your browser could not open this picture. Please try another browser.'))
  // JPG has no see-through parts: without this they would turn black.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, cut.x, cut.y, cut.w, cut.h, 0, 0, width, height)
  for (const type of (as ? [as] : ['webp', 'jpeg']) as ('webp' | 'jpeg')[]) {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, `image/${type}`, QUALITY))
    // A browser that cannot save WebP quietly saves a PNG instead. Then it is saved as JPG.
    if (blob && blob.type === `image/${type}`) return { blob, type }
  }
  throw new UploadProblem(tx('Your browser could not make this picture smaller. Please try another browser.'))
}

async function open(file: Blob): Promise<ImageBitmap> {
  try {
    // 'from-image' turns a phone photo the right way up.
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new UploadProblem(tx('This picture could not be opened. Please choose a JPG, PNG or WebP picture.'))
  }
}

/** Gets one chosen photo ready: the picture itself (up to 1600 pixels) and its small copy. */
export async function prepareReviewPhoto(file: File): Promise<PreparedPhoto> {
  const ending = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!(PHOTO_TYPES.includes(file.type.toLowerCase()) || (!file.type && PHOTO_ENDINGS.includes(ending)))) {
    throw new UploadProblem(tx('"{name}" is not a picture we can use. Please choose a JPG, PNG or WebP picture.', { name: file.name }))
  }
  if (file.size > REVIEW_LIMITS.photoPickBytes) {
    throw new UploadProblem(tx('"{name}" is {size}. A photo can be up to {max}.', { name: file.name, size: fileSizeText(file.size), max: fileSizeText(REVIEW_LIMITS.photoPickBytes) }))
  }
  const picture = await open(file)
  try {
    const whole = { x: 0, y: 0, w: picture.width, h: picture.height }
    const size = fitInside(picture.width, picture.height, REVIEW_LIMITS.photoSide)
    const full = await saveDrawn(picture, whole, size.width, size.height)
    const smallSize = fitInside(picture.width, picture.height, REVIEW_LIMITS.thumbSide)
    const small = await saveDrawn(picture, whole, smallSize.width, smallSize.height, full.type)
    return { full: full.blob, small: small.blob, type: full.type, width: size.width, height: size.height }
  } finally {
    picture.close()
  }
}

/** A profile picture: the middle of the picture, as a small square. */
export async function prepareReviewAvatar(file: Blob): Promise<ReviewPicture> {
  if (file.size > REVIEW_LIMITS.photoPickBytes) throw new UploadProblem(tx('This picture is {size}. A profile picture can be up to {max}.', { size: fileSizeText(file.size), max: fileSizeText(REVIEW_LIMITS.photoPickBytes) }))
  const picture = await open(file)
  try {
    const side = Math.min(picture.width, picture.height)
    // A little above the middle for a tall picture: that is where a face usually is.
    const cut = { x: Math.round((picture.width - side) / 2), y: Math.round((picture.height - side) * 0.3), w: side, h: side }
    return await saveDrawn(picture, cut, REVIEW_LIMITS.avatarSide, REVIEW_LIMITS.avatarSide)
  } finally {
    picture.close()
  }
}

/** A still picture taken from a canvas or a playing video, for the box a video sits in before it is played. */
export function stillPicture(source: HTMLCanvasElement | HTMLVideoElement, width: number, height: number): Promise<ReviewPicture> {
  const size = fitInside(width, height, REVIEW_LIMITS.videoSide)
  return saveDrawn(source, { x: 0, y: 0, w: width, h: height }, size.width, size.height)
}

/** The new files of a review that is about to be saved. Files the review already has are not sent again. */
export interface ReviewNewFiles {
  avatar?: ReviewPicture
  photos: PreparedPhoto[]
  video?: PreparedVideo
}

export interface ReviewSentFiles {
  avatar?: string
  photos: { path: string; thumb: string; width: number; height: number }[]
  video?: { path: string; poster: string | null; seconds: number }
}

/**
 * Sends the new files to storage and returns where each one landed, in the order they were given.
 * `ask` gets the one-time addresses (from the customer's or the admin's server route).
 */
export async function sendReviewFiles(files: ReviewNewFiles, ask: (wants: ReviewFileWant[]) => Promise<ReviewTicket[]>, onProgress?: (fraction: number) => void): Promise<ReviewSentFiles> {
  const wants: ReviewFileWant[] = [
    ...(files.avatar ? [{ kind: 'avatar' as const, type: files.avatar.type }] : []),
    ...files.photos.map(p => ({ kind: 'photo' as const, type: p.type })),
    ...(files.video ? [{ kind: 'video' as const, poster: files.video.poster?.type ?? null }] : [])
  ]
  const sent: ReviewSentFiles = { photos: [] }
  if (!wants.length) return sent
  const tickets = await ask(wants)
  if (tickets.length !== wants.length) throw new UploadProblem(tx('The files could not be sent. Please try again.'))

  const total = (files.avatar?.blob.size ?? 0) + files.photos.reduce((n, p) => n + p.full.size + p.small.size, 0)
    + (files.video ? files.video.blob.size + (files.video.poster?.blob.size ?? 0) : 0) || 1
  let before = 0
  const send = async (url: string, blob: Blob, type: string) => {
    await sendToStorage(url, blob, type, bytes => onProgress?.(Math.min(1, (before + bytes) / total)))
    before += blob.size
  }
  const mime = (t: 'webp' | 'jpeg') => `image/${t}`

  let i = 0
  if (files.avatar) {
    const t = tickets[i++]!
    await send(t.url, files.avatar.blob, mime(files.avatar.type))
    sent.avatar = t.path
  }
  for (const p of files.photos) {
    const t = tickets[i++]!
    if (!t.extra) throw new UploadProblem(tx('The files could not be sent. Please try again.'))
    await send(t.url, p.full, mime(p.type))
    await send(t.extra.url, p.small, mime(p.type))
    sent.photos.push({ path: t.path, thumb: t.extra.path, width: p.width, height: p.height })
  }
  if (files.video) {
    const t = tickets[i++]!
    await send(t.url, files.video.blob, 'video/mp4')
    if (files.video.poster && t.extra) await send(t.extra.url, files.video.poster.blob, mime(files.video.poster.type))
    sent.video = { path: t.path, poster: files.video.poster && t.extra ? t.extra.path : null, seconds: files.video.seconds }
  }
  return sent
}
