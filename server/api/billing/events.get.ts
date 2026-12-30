export default defineEventHandler(async (event): Promise<BillingEvent[]> => {
  const ws = await requireMember(event, 'billing.view')
  const { data, error } = await useServerSupabase(event).from('billing_events')
    .select('id, type, plan, detail, amount_cents, card_last4, stripe_invoice_id, invoice_number, created_at')
    .eq('user_id', ws.accountId).order('created_at', { ascending: false }).limit(50)
  if (error) dbError(error, 'list billing events')
  return data.map(e => ({
    id: e.id, type: e.type, plan: e.plan, detail: e.detail, amount: e.amount_cents / 100, cardLast4: e.card_last4,
    // Only real Stripe invoices (ids start with "in_") can be downloaded.
    hasInvoice: !!e.stripe_invoice_id?.startsWith('in_'), invoiceNumber: e.invoice_number, createdAt: e.created_at
  }))
})
