import { listDiscountCodes } from '../../../services/admin/discounts'

export default defineEventHandler(async (event): Promise<AdminDiscountCode[]> => {
  await requireStaff(event, 'discounts.manage')
  return listDiscountCodes(event)
})
