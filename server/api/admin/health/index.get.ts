import { getHealthReport } from '../../../services/admin/health'

// System health: the open issues, how scans went, and how each AI model and data source answered.
export default defineEventHandler(async (event): Promise<AdminHealthReport> => {
  await requireStaff(event, 'health.view')
  return getHealthReport(event)
})
