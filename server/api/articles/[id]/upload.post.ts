import { z } from 'zod'
import { uploadCover } from '../../../services/articles.service'

// Upload your own cover picture. It counts as one of the article's pictures.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Article not found.' })
  rateLimit(event, 'article-upload', 20, 60 * 60_000)
  const parts = await readMultipartFormData(event)
  const file = parts?.find(p => p.name === 'file' && p.data?.length)
  if (!file) throw createError({ statusCode: 400, message: 'Choose a picture to upload.' })
  return uploadCover(event, ws, id.data, { data: file.data, type: (file.type ?? '').toLowerCase() })
})
