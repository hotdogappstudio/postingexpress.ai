import { getCustomer } from '../../../../services/admin/reports'

export default defineEventHandler(async (event): Promise<AdminCustomerDetail> => {
  const staff = await requireStaff(event, 'customers.view')
  return getCustomer(event, staff, adminRouteId(event))
})
