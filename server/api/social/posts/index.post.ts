import type { SocialNetworkId } from '../../../../shared/utils/socialNetworks'
import { requireSocial } from '../../../services/social/accounts.service'
import { generatePosts } from '../../../services/social/posts.service'

// "Turn into social posts": the AI writes one post for every network ticked, from a written article. The person's
// own hashtags, if they typed any, go first in every post.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'social.post')
  await requirePlan(event, ws)
  await requireSocial(event, ws)
  const input = await validateBody(event, socialGenerateSchema)
  return generatePosts(event, ws, { articleId: input.articleId, networks: input.networks as SocialNetworkId[], hashtags: input.hashtags })
})
