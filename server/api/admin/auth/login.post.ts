import { staffLogin } from '../../../services/admin/auth'

// Public: the staff login page (/admin-login). Only a staff account's own email and password work here.
// A right password is only the first step: the answer says whether the app code (or setting up the app) comes next.
export default defineEventHandler(async (event): Promise<AdminLoginStep> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  rateLimit(event, 'staff-login', 5, 60_000)
  return staffLogin(event, await validateBody(event, staffLoginSchema))
})
