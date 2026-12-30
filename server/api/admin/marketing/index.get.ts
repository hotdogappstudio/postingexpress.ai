import { getMarketing, marketingCountriesQuery } from '../../../services/admin/marketing'
import { adminRangeQuery } from '../../../services/admin/reports'

export default defineEventHandler(async (event): Promise<AdminMarketing> => {
  const staff = await requireStaff(event, 'marketing.view')
  return getMarketing(event, staff, validateQuery(event, adminRangeQuery), validateQuery(event, marketingCountriesQuery).countries)
})
