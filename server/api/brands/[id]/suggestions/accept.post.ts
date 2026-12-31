import { acceptSuggestions } from '../../../../services/brandReading.service'

export default defineEventHandler(async (event) => {
  const { ws, id } = await requireBrandEditor(event)
  rateLimit(event, 'brand-brain', 120, 10 * 60_000)
  const { ids } = await validateBody(event, brandSuggestionsSchema)
  const { name, count } = await acceptSuggestions(event, ws, id, ids)
  await logActivity(event, ws, 'brand.suggestions_accept', `Accepted ${count} for ${name}`)
  return { count }
})
