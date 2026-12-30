import { staffForgot } from '../../../services/admin/auth'

// Public: emails a staff member a one-time link to choose a new password. Always answers the same way, so nobody
// can use this form to find out which emails are staff.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'staff-forgot', 5, 10 * 60_000)
  const { email } = await validateBody(event, staffForgotSchema)
  await staffForgot(event, email)
  setResponseStatus(event, 204)
  return null
})
