import { addRemark, remarkSchema } from '../../../../../services/admin/remarks'

// Adds a staff remark to a customer. Anyone on staff who can open the customer's page can write one.
export default defineEventHandler(async (event): Promise<AdminRemark> => {
  const staff = await requireStaff(event, 'customers.view')
  return addRemark(event, staff, adminRouteId(event), await validateBody(event, remarkSchema))
})
