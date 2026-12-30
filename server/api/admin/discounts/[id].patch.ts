import { discountUpdateSchema, updateDiscountCode } from '../../../services/admin/discounts'

export default defineEventHandler(async (event): Promise<AdminDiscountCode> => {
  const staff = await requireStaff(event, 'discounts.manage')
  return updateDiscountCode(event, staff, adminRouteId(event), await validateBody(event, discountUpdateSchema))
})
