import { z } from 'zod'
import { requireSocial } from '../../../services/social/accounts.service'
import { deletePost } from '../../../services/social/posts.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'social.post')
  await requireSocial(event, ws)
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Post not found.' })
  await deletePost(event, ws, id.data)
  return { ok: true }
})
