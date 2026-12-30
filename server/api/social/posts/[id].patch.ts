import { z } from 'zod'
import { requireSocial } from '../../../services/social/accounts.service'
import { updatePost } from '../../../services/social/posts.service'

// Changes a post's words, or when it goes out by itself.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'social.post')
  await requirePlan(event, ws)
  await requireSocial(event, ws)
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Post not found.' })
  return updatePost(event, ws, id.data, await validateBody(event, socialPostPatchSchema))
})
