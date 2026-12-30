import { markTourSeen } from '../../services/account.service'

// The dashboard says that this person finished its first-login tour, or skipped it (components/dash/Tour.vue), so it
// is not shown to them again, on this device or another. It is kept on the login: each person on a team has their own.
export default defineEventHandler(async (event): Promise<{ saved: boolean }> => {
  const ws = await requireMember(event)
  await markTourSeen(event, ws.user.id)
  return { saved: true }
})
