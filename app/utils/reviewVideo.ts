import type { ReviewPicture } from './reviewMedia'

/**
 * Getting a review video ready in the customer's browser, before it is sent.
 *
 * A video straight from a phone is far too heavy for a web page: a minute can be 100 MB or more. Here it is saved
 * again as an MP4 every browser plays (H.264 picture, AAC sound), at most 1280 pixels on the longest side (720p),
 * 30 pictures a second and about 12 MB a minute, with the part a player needs first at the start of the file so it
 * starts playing at once. That is sharp enough to watch someone talk, and light enough not to slow the page: the
 * Reviews page only loads a still picture until the visitor presses play. Saving it again also drops what a phone
 * writes into a video, such as where it was filmed.
 *
 * The work is done by the Mediabunny library, with the video tools built into the browser (Chrome, Edge and Safari
 * have them; some others do not). It is only loaded when someone actually picks a video. Where the browser cannot
 * do it, an MP4 that is already small enough is sent as it is; anything else gets a plain message with what to do.
 */

export interface PreparedVideo {
  blob: Blob
  /** A still picture for the box the video sits in before it is played. Null when none could be made. */
  poster: ReviewPicture | null
  seconds: number
  originalBytes: number
  /** False when the chosen file is sent as it is. */
  shrunk: boolean
}

/** Thrown when the person pressed Cancel while the video was being made smaller. Not a problem to show. */
export class VideoCanceled extends Error {}

const MAX_BYTES = REVIEW_FILES.video.maxBytes
const CANNOT = phrase('This browser could not make the video smaller. Please try again in Chrome on a computer, or put the video on YouTube and paste its link here.')
const tooLong = (seconds: number) => new UploadProblem(tx('This video is {length} long. A review video can be up to {minutes} minutes. Please choose a shorter one, or put it on YouTube and paste its link here.', { length: videoLengthText(seconds), minutes: REVIEW_LIMITS.videoSeconds / 60 }))
const tooHeavy = (bytes: number) => new UploadProblem(tx('This video is still {size} after it was made smaller, and the most is {max}. Please choose a shorter one, or put it on YouTube and paste its link here.', { size: fileSizeText(bytes), max: fileSizeText(MAX_BYTES) }))

const isMp4 = (file: File) => file.type === 'video/mp4' || (!file.type && /\.mp4$/i.test(file.name))

/** What the browser's own player says about a video: how long it is, and a still picture from about one second in. */
function withPlayer(file: Blob): Promise<{ seconds: number; poster: ReviewPicture | null } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const el = document.createElement('video')
    let seconds = 0
    const done = (answer: { seconds: number; poster: ReviewPicture | null } | null) => {
      clearTimeout(timer)
      el.removeAttribute('src')
      el.load()
      URL.revokeObjectURL(url)
      resolve(answer)
    }
    const timer = setTimeout(() => done(seconds ? { seconds, poster: null } : null), 8000)
    el.muted = true
    el.playsInline = true
    el.preload = 'auto'
    el.onerror = () => done(null)
    el.onloadedmetadata = () => {
      if (!el.videoWidth || !Number.isFinite(el.duration)) return done(null)
      seconds = el.duration
      el.currentTime = Math.min(1, seconds / 2)
    }
    el.onseeked = async () => {
      const poster = await stillPicture(el, el.videoWidth, el.videoHeight).catch(() => null)
      done({ seconds, poster })
    }
    el.src = url
  })
}

/** The chosen file as it is: only for an MP4 that is already small enough and that this browser can play. */
async function asItIs(file: File): Promise<PreparedVideo> {
  if (!isMp4(file) || file.size > MAX_BYTES) throw new UploadProblem(tx(CANNOT))
  const seen = await withPlayer(file)
  if (!seen) throw new UploadProblem(tx(CANNOT))
  if (seen.seconds > REVIEW_LIMITS.videoSeconds + 1) throw tooLong(seen.seconds)
  return { blob: file, poster: seen.poster, seconds: seen.seconds, originalBytes: file.size, shrunk: false }
}

/**
 * Makes a chosen video smaller. `onProgress` is told how far it is (0 to 1); `control.cancel` is filled in with what
 * stops it. Throws an UploadProblem with a message for the person when the video cannot be used.
 */
export async function prepareReviewVideo(file: File, onProgress: (fraction: number) => void, control: { cancel?: () => void } = {}): Promise<PreparedVideo> {
  if (file.size > REVIEW_LIMITS.videoPickBytes) {
    throw new UploadProblem(tx('This video is {size}. The most we can take is {max}. Please choose a shorter one, or put it on YouTube and paste its link here.', { size: fileSizeText(file.size), max: fileSizeText(REVIEW_LIMITS.videoPickBytes) }))
  }
  if (file.type && !file.type.startsWith('video/')) throw new UploadProblem(tx('This file is not a video. Please choose a video, such as an MP4 or MOV file.'))

  // The library is only fetched now, so the page is no heavier for everyone who never sends a video.
  let mb: typeof import('mediabunny')
  try {
    mb = await import('mediabunny')
  } catch {
    return asItIs(file)
  }
  if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') return asItIs(file)

  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
  let canceled = false
  try {
    const track = await input.canRead().then(ok => (ok ? input.getPrimaryVideoTrack() : null)).catch(() => null)
    if (!track) throw new UploadProblem(tx('This file could not be read as a video. Please choose an MP4 or MOV video.'))
    const seconds = await input.computeDuration()
    if (seconds > REVIEW_LIMITS.videoSeconds + 1) throw tooLong(seconds)
    const [width, height] = [await track.getDisplayWidth(), await track.getDisplayHeight()]
    const size = fitInside(width, height, REVIEW_LIMITS.videoSide, true)
    // Slow-motion and 60-a-second videos are brought down to 30; a video with fewer pictures a second keeps its own.
    const fast = await track.computePacketStats(100).then(s => s.averagePacketRate > REVIEW_LIMITS.videoFps + 1).catch(() => false)

    // One go at saving the video again, at this picture size and with so many bits a second for the picture: first
    // set up, then run.
    const setUp = async (size: { width: number; height: number }, bitrate: number) => {
      const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() })
      const conversion = await mb.Conversion.init({
        input,
        output,
        tracks: 'primary',
        showWarnings: false,
        video: {
          width: size.width, height: size.height, fit: 'fill', codec: 'avc', forceTranscode: true,
          quality: new mb.Quality({ bitrate }),
          ...(fast ? { frameRate: REVIEW_LIMITS.videoFps } : {})
        },
        audio: { codec: 'aac', quality: new mb.Quality({ bitrate: REVIEW_LIMITS.audioBitrate }) },
        // Nothing the phone wrote into the file (place, date, device) is carried over.
        tags: {}
      })
      return { output, conversion }
    }
    const run = async ({ output, conversion }: Awaited<ReturnType<typeof setUp>>) => {
      conversion.onProgress = fraction => onProgress(Math.min(1, fraction))
      control.cancel = () => { canceled = true; void conversion.cancel() }
      await conversion.execute()
      const buffer = output.target.buffer
      if (!buffer) throw new UploadProblem(tx(CANNOT))
      return new Blob([buffer], { type: 'video/mp4' })
    }

    const first = await setUp(size, REVIEW_LIMITS.videoBitrate)
    const conversion = first.conversion
    // Both the picture and the sound must make it: a review video without sound is no use.
    const sound = await input.getPrimaryAudioTrack().catch(() => null)
    const used = (id: number) => conversion.utilizedTracks.some(t => t.id === id)
    if (!conversion.isValid || !used(track.id) || (sound && !used(sound.id))) {
      // This browser cannot save it again. A small MP4 can go as it is, but only with the picture format every
      // browser plays: a phone's newer format (HEVC) would show a black box to many visitors.
      const plain = await track.getCodec().then(codec => codec === 'avc').catch(() => false)
      input.dispose()
      if (!plain) throw new UploadProblem(tx(CANNOT))
      return await asItIs(file)
    }

    // The still picture, from about one second in. Never worth failing the whole video for.
    const poster = await (async () => {
      const sink = new mb.CanvasSink(track, { width: size.width, height: size.height, fit: 'fill' })
      const frame = await sink.getCanvas(await track.getFirstTimestamp() + Math.min(1, seconds / 2))
      const canvas = frame?.canvas
      return canvas && 'toBlob' in canvas ? await stillPicture(canvas, canvas.width, canvas.height) : null
    })().catch(() => null)

    let blob = await run(first)
    if (blob.size > MAX_BYTES && !canceled) {
      // A video with a lot going on in it (a busy street, a shaky hand) can come out heavier than it was asked to be.
      // Rather than turn a kind customer away after the wait, it is done once more with a smaller picture (asking for
      // fewer bits alone is not enough: for such a video the browser is already at the least it can do at that
      // size). The progress bar starts again from the beginning.
      const smaller = fitInside(width, height, REVIEW_LIMITS.videoSideSmall, true)
      const lower = Math.floor(REVIEW_LIMITS.videoBitrate * Math.min(1, MAX_BYTES / blob.size) * 0.85)
      onProgress(0)
      blob = await run(await setUp(smaller, lower))
    }
    if (blob.size > MAX_BYTES) throw tooHeavy(blob.size)
    return { blob, poster, seconds, originalBytes: file.size, shrunk: true }
  } catch (err) {
    if (canceled) throw new VideoCanceled()
    if (err instanceof UploadProblem) throw err
    // The browser gave up half-way (some phones run out of memory). Nothing half-made is ever sent.
    console.warn('[review video]', err)
    throw new UploadProblem(tx(CANNOT))
  } finally {
    control.cancel = undefined
    if (!input.disposed) input.dispose()
  }
}
