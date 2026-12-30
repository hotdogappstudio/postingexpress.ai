import { staffLoginStep } from '../../../services/admin/auth'

// Public: where this browser is in the staff login (after a reload, or after choosing a password through a link).
// Null when the password step has not been passed here in the last 10 minutes.
export default defineEventHandler(async (event): Promise<AdminLoginStep | null> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  rateLimit(event, 'staff-step', 20, 60_000)
  return staffLoginStep(event)
})
