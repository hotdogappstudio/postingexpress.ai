import { z } from 'zod'
import { getPaidCohorts } from '../../../services/admin/subscriptions'

const query = z.object({ tz: z.string().refine(isTimeZone, { error: 'Unknown time zone.' }).default('UTC') })

export default defineEventHandler(async (event): Promise<AdminMarketingCohorts> => {
  await requireStaff(event, 'subscriptions.view')
  return getPaidCohorts(event, validateQuery(event, query).tz)
})
