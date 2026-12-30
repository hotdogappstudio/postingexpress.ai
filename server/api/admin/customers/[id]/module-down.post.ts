import { adminModuleDownSchema, adminMoveModuleDown } from '../../../../services/admin/actions'

/** "Move a module down": one module of an account sold in modules goes a size smaller from the account's next renewal. */
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'subscriptions.manage')
  const change = await adminMoveModuleDown(event, staff, adminRouteId(event), await validateBody(event, adminModuleDownSchema))
  return { ok: true, ...change }
})
