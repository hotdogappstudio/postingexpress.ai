import { adminPaymentId, adminResendReceipt, adminResendSchema } from '../../../../services/admin/accounting'

// Emails the receipt of a past payment again, with its invoice PDF. [id] is the billing history entry's id.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'invoices.resend')
  rateLimit(event, 'admin-resend-receipt', 30, 10 * 60_000)
  const id = adminPaymentId.safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Payment not found.' })
  const to = await adminResendReceipt(event, staff, id.data, await validateBody(event, adminResendSchema))
  return { ok: true, to }
})
