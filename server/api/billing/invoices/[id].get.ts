import { z } from 'zod'
import { fetchInvoicePdf } from '../../../services/billing/fulfil'

// Downloads the invoice PDF for one line of the billing history. [id] is the billing event's id. Only the account's own
// invoices can be fetched: the event must belong to the account and the Stripe invoice to its customer.
const idSchema = z.coerce.number().int().positive()

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'billing.view')
  rateLimit(event, 'invoice', 30, 10 * 60_000)
  const parsed = idSchema.safeParse(getRouterParam(event, 'id'))
  if (!parsed.success) throw createError({ statusCode: 404, message: 'Invoice not found.' })

  const db = useAdminSupabase(event)
  const { data: row, error } = await db.from('billing_events').select('stripe_invoice_id, invoice_number').eq('id', parsed.data).eq('user_id', ws.accountId).maybeSingle()
  if (error) dbError(error, 'load invoice')
  if (!row?.stripe_invoice_id?.startsWith('in_')) throw createError({ statusCode: 404, message: 'There is no invoice for this payment.' })
  const { data: sub } = await db.from('subscriptions').select('provider_customer_id').eq('user_id', ws.accountId).maybeSingle()

  try {
    const invoice = await useStripe().invoices.retrieve(row.stripe_invoice_id)
    const customer = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id
    if (!sub?.provider_customer_id || customer !== sub.provider_customer_id) throw createError({ statusCode: 404, message: 'Invoice not found.' })
    const pdf = await fetchInvoicePdf(invoice)
    if (!pdf) throw createError({ statusCode: 404, message: 'This invoice is not ready yet. Please try again in a minute.' })
    const name = `Invoice-${(row.invoice_number ?? row.stripe_invoice_id).replace(/[^A-Za-z0-9._-]/g, '_')}.pdf`
    setResponseHeaders(event, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store'
    })
    return pdf
  } catch (err) {
    if ((err as { statusCode?: number }).statusCode) throw err
    console.error('[stripe] invoice download', (err as Error).message)
    throw createError({ statusCode: 502, message: 'We could not download this invoice. Please try again.' })
  }
})
