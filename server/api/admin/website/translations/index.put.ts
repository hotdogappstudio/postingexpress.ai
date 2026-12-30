import { saveSiteTranslation, siteTranslationSaveSchema } from '../../../../services/admin/siteTranslate'

// Saves the translation a member of staff typed for one English text of a public page, or (with no text) takes
// their wording out again, so the automatic translation shows. Visitors see it within about a minute.
export default defineEventHandler(async (event): Promise<SitePageTranslations> => {
  const staff = await requireStaff(event, 'website.manage')
  return saveSiteTranslation(event, staff, await validateBody(event, siteTranslationSaveSchema))
})
