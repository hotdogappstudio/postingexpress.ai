import { staffReset } from '../../../services/admin/auth'

// Public: where the emailed link ends up. Saves the staff member's new password. If two-step login is already on,
// the app code still comes after it. If it is not, the person logs in with the new password before the app is set up.
export default defineEventHandler(async (event): Promise<AdminResetResult> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  rateLimit(event, 'staff-reset', 10, 10 * 60_000)
  return staffReset(event, await validateBody(event, staffResetSchema))
})
