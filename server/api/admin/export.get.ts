import { adminRangeQuery, exportPaymentsCsv } from '../../services/admin/reports'

// Payments and refunds of a period as a CSV download. Taking customer data out of the system is recorded.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'revenue.export')
  const q = validateQuery(event, adminRangeQuery)
  const csv = await exportPaymentsCsv(event, q)
  await logAdmin(event, staff, 'export.payments', null, { from: q.from, to: q.to })
  setResponseHeaders(event, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="postingexpress-payments-${q.from}-to-${q.to}.csv"`
  })
  return csv
})
