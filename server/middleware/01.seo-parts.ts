import { seoApiClosed } from '../../shared/utils/seoFeatures'

/**
 * The server side of the switched-off SEO parts (shared/utils/seoFeatures.ts): their addresses answer "not found"
 * before anything of them runs, so nothing is read, written or paid for.
 */
export default defineEventHandler((event) => {
  if (seoApiClosed(event.path || '/')) throw createError({ statusCode: 404 })
})
