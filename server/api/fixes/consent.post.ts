import { saveCodeConsent } from '../../services/fixes.service'

// The person read the warning above the code fixes and typed the word: keep a record of it.
// Anyone who can read the report can agree for themselves; it is their own agreement, not a change to the account.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain } = await validateBody(event, fixStatusQuerySchema)
  return saveCodeConsent(event, ws, domain, requestUiLanguage(event))
})
