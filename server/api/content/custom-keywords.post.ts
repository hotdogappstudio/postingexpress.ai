import { setCustomKeyword } from '../../services/contentKeywords.service'

// Add a keyword of the owner's own to the picker, or remove one they added.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  rateLimit(event, 'content-custom-keyword', 120, 60 * 60_000)
  const { domain, keyword, remove } = await validateBody(event, customKeywordSchema)
  return setCustomKeyword(event, ws, domain, keyword, remove)
})
