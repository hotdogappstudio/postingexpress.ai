import { saveSiteSlot, siteSlotSchema } from '../../../../services/admin/website'

// Chooses the library picture one picture spot shows, or (with no picture) puts its original back.
export default defineEventHandler(async (event): Promise<SiteSlotRow> => {
  const staff = await requireStaff(event, 'website.manage')
  return saveSiteSlot(event, staff, String(getRouterParam(event, 'slot') ?? ''), await validateBody(event, siteSlotSchema))
})
