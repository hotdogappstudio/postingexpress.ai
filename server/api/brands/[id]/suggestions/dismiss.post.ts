import { dismissSuggestions } from '../../../../services/brandReading.service'

export default defineEventHandler(async (event) => {
  const { ws, id } = await requireBrandEditor(event)
  rateLimit(event, 'brand-brain', 120, 10 * 60_000)
  const { ids } = await validateBody(event, brandSuggestionsSchema)
  const { name, count } = await dismissSuggestions(event, ws, id, ids)
  await logActivity(event, ws, 'brand.suggestions_dismiss', `Dismissed ${count} for ${name}`)
  return { count }
})
