import { socialPhoto } from '../../services/avatar.service'

// The picture of the account the logged-in customer logs in with (Google, Facebook, LINE, Naver), for the review
// form to offer as their profile picture. Only ever the person's own picture, and never kept by a browser or proxy.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  rateLimit(event, 'review-social-photo', 60, 10 * 60_000)
  const picture = await socialPhoto(event, user).catch(() => null)
  if (!picture) throw createError({ statusCode: 404, message: 'We have no picture for this account.' })
  setResponseHeader(event, 'Content-Type', picture.type)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
  return Buffer.from(picture.bytes)
})
