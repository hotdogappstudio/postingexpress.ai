import { adminCustomersQuery, listCustomers } from '../../../services/admin/reports'

// The customer list, and (with scope=subscriptions) the subscription list.
export default defineEventHandler(async (event): Promise<AdminPage<AdminCustomerRow>> => {
  await requireStaff(event)
  const q = validateQuery(event, adminCustomersQuery)
  const staff = await requireStaff(event, q.scope === 'subscriptions' ? 'subscriptions.view' : 'customers.view')
  return listCustomers(event, staff, q)
})
