import { listSiteSlots } from '../../../../services/admin/website'

// The picture spots of the public pages, each with the picture it shows now (Website → Pages → Pictures).
export default defineEventHandler(async (event): Promise<SiteSlotRow[]> => {
  await requireStaff(event, 'website.view')
  return listSiteSlots(event)
})
