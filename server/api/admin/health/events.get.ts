import { adminHealthEventsQuery, getHealthEvents } from '../../../services/admin/health'

// The log: scans that failed, or finished with a part of the report missing, newest first.
export default defineEventHandler(async (event): Promise<AdminPage<AdminHealthEvent>> => {
  await requireStaff(event, 'health.view')
  return getHealthEvents(event, validateQuery(event, adminHealthEventsQuery))
})
