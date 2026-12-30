import { getSignupFunnel, marketingCountriesQuery } from '../../../services/admin/marketing'
import { adminRangeQuery } from '../../../services/admin/reports'

export default defineEventHandler(async (event): Promise<AdminSignupFunnel> => {
  await requireStaff(event, 'marketing.view')
  return getSignupFunnel(event, validateQuery(event, adminRangeQuery), validateQuery(event, marketingCountriesQuery).countries)
})
