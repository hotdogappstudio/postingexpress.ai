import { z } from 'zod'
import { requireSocial } from '../../../../services/social/accounts.service'
import { markPosted } from '../../../../services/social/posts.service'

// "I posted it": the person published a handed-over post themselves. `posted: false` puts it back on the list.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'social.post')
  await requireSocial(event, ws)
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Post not found.' })
  const { posted } = await validateBody(event, socialPostedSchema)
  return markPosted(event, ws, id.data, posted)
})
