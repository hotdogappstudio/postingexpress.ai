import { z } from 'zod'
import { saveUiLanguage } from '../../services/account.service'

// The language picker, for someone who is logged in: the language they chose is saved on their login, so the website
// and our emails are in it on every device.
const schema = z.object({ language: z.string().transform(normalizeUiLanguage).refine(isBuiltUiLanguage, phrase('We do not have that language yet.')) })

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { language } = await validateBody(event, schema)
  await saveUiLanguage(event, user.id, language as UiLanguageCode)
  return { language }
})
