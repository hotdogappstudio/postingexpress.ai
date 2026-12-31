import { adminCostExportQuery, exportCostAccountsCsv, exportCostDaysCsv } from '../../../services/admin/costs'
import { adminRangeQuery } from '../../../services/admin/reports'

// Costs as a CSV download: a month's accounts with their budgets, or a period day by day. Taking data out is recorded.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'costs.view')
  const { kind, month } = validateQuery(event, adminCostExportQuery)
  let csv: string
  let name: string
  if (kind === 'accounts') {
    csv = await exportCostAccountsCsv(event, month)
    name = `budgets-${(month ?? budgetMonth()).slice(0, 7)}`
    await logAdmin(event, staff, 'export.costs', null, { what: 'customer budgets', month: (month ?? budgetMonth()).slice(0, 7) })
  } else {
    const q = validateQuery(event, adminRangeQuery)
    csv = await exportCostDaysCsv(event, q)
    name = `${q.from}-to-${q.to}`
    await logAdmin(event, staff, 'export.costs', null, { what: 'costs over time', from: q.from, to: q.to })
  }
  setResponseHeaders(event, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="postingexpress-costs-${name}.csv"`
  })
  return csv
})
