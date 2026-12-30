// Ends the staff login on this browser. Customer logins are not touched.
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  await endStaffSession(event)
  return { ok: true }
})
