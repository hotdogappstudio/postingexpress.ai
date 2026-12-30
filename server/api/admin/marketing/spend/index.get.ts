import { listSpend } from '../../../../services/admin/marketing'

export default defineEventHandler(async (event): Promise<AdminSpendEntry[]> => {
  await requireStaff(event, 'marketing.view')
  return listSpend(event)
})
