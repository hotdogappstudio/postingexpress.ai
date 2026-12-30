import { staffCode } from '../../../services/admin/auth'

// Public: the second step of the staff login, the 6-digit code from the authenticator app. Only works in the browser
// that passed the password step in the last 10 minutes.
export default defineEventHandler(async (event): Promise<AdminMe> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  rateLimit(event, 'staff-code', 10, 60_000)
  return staffCode(event, (await validateBody(event, staffCodeSchema)).code)
})
