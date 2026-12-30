import { getMomentum } from '../../../services/admin/subscriptions'

export default defineEventHandler(async (event): Promise<AdminMomentum> => {
  const staff = await requireStaff(event, 'subscriptions.view')
  return getMomentum(event, staff)
})
