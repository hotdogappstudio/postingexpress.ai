import { getCohorts, marketingCohortsQuery } from '../../../services/admin/marketing'

export default defineEventHandler(async (event): Promise<AdminMarketingCohorts> => {
  await requireStaff(event, 'marketing.view')
  return getCohorts(event, validateQuery(event, marketingCohortsQuery))
})
