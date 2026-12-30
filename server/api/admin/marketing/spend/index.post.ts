import { saveSpend, spendSchema } from '../../../../services/admin/marketing'

export default defineEventHandler(async (event): Promise<AdminSpendEntry> => {
  const staff = await requireStaff(event, 'marketing.manage')
  return saveSpend(event, staff, await validateBody(event, spendSchema))
})
