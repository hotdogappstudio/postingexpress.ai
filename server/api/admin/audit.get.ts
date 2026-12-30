import { listAudit } from '../../services/admin/reports'

// The latest things staff did in the admin area.
export default defineEventHandler(async (event): Promise<AdminAuditItem[]> => {
  await requireStaff(event, 'audit.view')
  return listAudit(event)
})
