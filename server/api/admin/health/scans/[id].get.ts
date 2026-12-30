import { getHealthScan } from '../../../../services/admin/health'

// One scan in full: where it stopped, what its report says is missing, and every kind of paid call it made.
export default defineEventHandler(async (event): Promise<AdminHealthScan> => {
  await requireStaff(event, 'health.view')
  return getHealthScan(event, adminRouteId(event))
})
