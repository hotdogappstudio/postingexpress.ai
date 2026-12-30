import { z } from 'zod'
import { requireSocial } from '../../../../services/social/accounts.service'
import { publishPostNow } from '../../../../services/social/posts.service'

// "Post now": sends the post to the account the website is connected to.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'social.post')
  await requirePlan(event, ws)
  await requireSocial(event, ws)
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Post not found.' })
  return publishPostNow(event, ws, id.data)
})
