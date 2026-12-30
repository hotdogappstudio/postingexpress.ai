import { getMeOrSignOut } from '../../services/account.service'

// 200 with `null` when logged out, so the app can check status without handling errors.
export default defineEventHandler(async (event): Promise<Me | null> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const user = await getCurrentUser(event)
  return user ? getMeOrSignOut(event, user) : null
})
