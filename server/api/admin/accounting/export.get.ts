import { adminAccountingExportQuery, exportLedgerCsv, exportPayoutsCsv } from '../../../services/admin/accounting'
import { adminRangeQuery } from '../../../services/admin/reports'

// A period's ledger lines (with fees) or payouts as a CSV download. Taking data out of the system is recorded.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'accounting.view')
  if (!staff.can('revenue.export')) throw createError({ statusCode: 403, message: 'Your role does not allow this. Ask a super admin.' })
  const q = validateQuery(event, adminRangeQuery)
  const { what } = validateQuery(event, adminAccountingExportQuery)
  const csv = what === 'payouts' ? await exportPayoutsCsv(event, q) : await exportLedgerCsv(event, q)
  await logAdmin(event, staff, 'export.accounting', null, { what, from: q.from, to: q.to })
  setResponseHeaders(event, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="postingexpress-${what}-${q.from}-to-${q.to}.csv"`
  })
  return csv
})
