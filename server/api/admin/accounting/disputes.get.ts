import { listDisputes } from '../../../services/admin/accounting'

// Disputes (chargebacks): a customer's bank asked for the money back. The ones that wait for our answer come first.
export default defineEventHandler(async (event): Promise<AdminDispute[]> => {
  await requireStaff(event, 'accounting.view')
  return listDisputes(event)
})
