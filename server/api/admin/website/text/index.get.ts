import { getSitePageText } from '../../../../services/admin/website'

// The visible text of one public page for the admin form: its fields, what is live, the draft and earlier versions.
// The page's address is in the query (?path=/pricing), because it has slashes in it.
export default defineEventHandler(async (event): Promise<SitePageText> => {
  await requireStaff(event, 'website.view')
  return getSitePageText(event, String(getQuery(event).path ?? ''))
})
