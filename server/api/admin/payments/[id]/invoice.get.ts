import { adminInvoicePdf, adminPaymentId } from '../../../../services/admin/accounting'

// Downloads the invoice PDF of one payment, for staff. [id] is the billing history entry's id.
export default defineEventHandler(async (event) => {
  await requireStaff(event, 'billing.view')
  const id = adminPaymentId.safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Invoice not found.' })
  const { pdf, filename } = await adminInvoicePdf(event, id.data)
  setResponseHeaders(event, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'private, no-store'
  })
  return pdf
})
