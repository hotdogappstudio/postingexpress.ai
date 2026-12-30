import { createDiscountCode, discountCreateSchema } from '../../../services/admin/discounts'

export default defineEventHandler(async (event): Promise<AdminDiscountCode> => {
  const staff = await requireStaff(event, 'discounts.manage')
  return createDiscountCode(event, staff, await validateBody(event, discountCreateSchema))
})
