import { rotateEmbedToken } from '../../services/embed.service'

// Gives the website new embed links; the old ones stop working.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const { domain } = await validateBody(event, planArticlesSchema)
  return rotateEmbedToken(event, ws, domain)
})
