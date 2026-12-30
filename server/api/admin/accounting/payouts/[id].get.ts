import { adminPagingQuery, getPayout } from '../../../../services/admin/accounting'

// One payout with every payment, refund and fee inside it.
export default defineEventHandler(async (event): Promise<AdminPayoutDetail> => {
  await requireStaff(event, 'accounting.view')
  const id = getRouterParam(event, 'id') ?? ''
  if (!/^po_[A-Za-z0-9]{1,100}$/.test(id)) throw createError({ statusCode: 404, message: 'Payout not found.' })
  return getPayout(event, id, validateQuery(event, adminPagingQuery))
})
