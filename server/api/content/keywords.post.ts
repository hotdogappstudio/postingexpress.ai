import { setKeywordDismissed } from '../../services/contentKeywords.service'

// Hide a keyword from the picker, or bring it back.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const { domain, keyword, dismissed } = await validateBody(event, dismissKeywordSchema)
  return { dismissed: await setKeywordDismissed(event, ws, domain, keyword, dismissed) }
})
