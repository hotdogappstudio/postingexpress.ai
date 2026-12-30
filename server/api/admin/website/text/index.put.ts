import { saveSiteTextDraft, siteTextDraftSchema } from '../../../../services/admin/website'

// Saves a draft of a page's visible text (or, with no text, throws the draft away). Visitors do not see a draft.
export default defineEventHandler(async (event): Promise<SitePageText> => {
  const staff = await requireStaff(event, 'website.manage')
  return saveSiteTextDraft(event, staff, await validateBody(event, siteTextDraftSchema))
})
