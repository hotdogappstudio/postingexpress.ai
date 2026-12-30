// Who is looking at the admin area, and what their role may do. Only a staff login counts: a customer login gets 401.
export default defineEventHandler(async (event): Promise<AdminMe> => toAdminMe(event, await requireStaff(event)))
