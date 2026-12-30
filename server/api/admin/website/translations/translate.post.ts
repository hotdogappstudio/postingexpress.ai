import { siteTranslateMissingSchema, translateMissing } from '../../../../services/admin/siteTranslate'

// "Translate what is missing": has the AI translate the texts of one public page that still wait in one language.
export default defineEventHandler(async (event): Promise<SitePageTranslations> => {
  const staff = await requireStaff(event, 'website.manage')
  return translateMissing(event, staff, await validateBody(event, siteTranslateMissingSchema))
})
