import type Stripe from 'stripe'

/**
 * Copies Stripe's own records of our money into our database, for the admin Accounting page: the ledger ("balance
 * transactions": every payment with the fee Stripe kept, every refund, dispute and payout), the payouts to our bank
 * with what each is made of, and the disputes. It runs every hour and from the page's "Sync now" button.
 *
 * It only ever reads from Stripe. Everything is written by id, so running it twice, or two runs at the same moment,
 * changes nothing. A run has a time budget: a long history is copied over several runs, each carrying on where the
 * last one stopped (see `stripe_sync_state`).
 */

const DAY = 86400
const PAGE = 100
const iso = (unix: number) => new Date(unix * 1000).toISOString()
const id = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : v?.id ?? null)
const chunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))

type ListParams = { limit: number; created: { gte: number }; starting_after?: string }
interface Pass<T> {
  /** The name of the list in `stripe_sync_state`. */
  key: string
  /** A new pass reads this many days again: records change after they are made (a payout arrives, a dispute is won). */
  lookbackDays: number
  list: (params: ListParams) => Promise<{ data: T[]; has_more: boolean }>
  save: (items: T[]) => Promise<void>
}

/**
 * Reads one of Stripe's lists, newest first, a page at a time. The first pass reads everything there is. Later passes
 * read what is new since the last finished one, plus the days before it. A pass that runs out of time is not lost: its
 * place is saved after every page. Returns how many records were read and whether the pass finished.
 */
async function runPass<T extends { id: string }>(pass: Pass<T>, live: boolean, deadline: number): Promise<{ count: number; done: boolean }> {
  const db = useAdminSupabase()
  const key = `${pass.key}:${live ? 'live' : 'test'}`
  const { data: state, error } = await db.from('stripe_sync_state').select('cursor, since, pass_started, completed_through').eq('key', key).maybeSingle()
  if (error) dbError(error, 'load sync state')

  const now = Math.floor(Date.now() / 1000)
  let cursor: string | null = state?.cursor ?? null
  const since = cursor ? Number(state!.since) : state?.completed_through ? Math.max(0, Number(state.completed_through) - pass.lookbackDays * DAY) : 0
  const started = cursor && state!.pass_started ? Number(state!.pass_started) : now
  let count = 0

  for (;;) {
    let page: { data: T[]; has_more: boolean }
    try {
      page = await pass.list({ limit: PAGE, created: { gte: since }, ...(cursor ? { starting_after: cursor } : {}) })
    } catch (err) {
      // The saved place no longer exists in Stripe: start this pass again from the newest record.
      if (!cursor || (err as { code?: string }).code !== 'resource_missing') throw err
      cursor = null
      continue
    }
    if (page.data.length) await pass.save(page.data)
    count += page.data.length
    const done = !page.has_more || !page.data.length
    cursor = done ? null : page.data.at(-1)!.id
    const { error: saveError } = await db.from('stripe_sync_state').upsert({
      key, cursor, since, pass_started: started, ...(done ? { completed_through: started } : {}), updated_at: new Date().toISOString()
    })
    if (saveError) dbError(saveError, 'save sync state')
    if (done) return { count, done: true }
    if (Date.now() > deadline) return { count, done: false }
  }
}

async function upsert(table: string, rows: Record<string, unknown>[]) {
  for (const part of chunks(rows, 500)) {
    const { error } = await useAdminSupabase().from(table).upsert(part, { onConflict: 'id' })
    if (error) dbError(error, `save ${table}`)
  }
}

// ---------- Rows ----------
// Only what Stripe says goes into these rows. The payout a line went out in, and the invoice and account it belongs
// to, are written by their own steps below and are left alone here, so copying a record again never wipes them.

function payoutRow(p: Stripe.Payout, live: boolean) {
  const bank = (p.destination && typeof p.destination !== 'string' ? p.destination : null) as { bank_name?: string | null; brand?: string; last4?: string } | null
  return {
    id: p.id, livemode: live, amount: p.amount, currency: p.currency, status: p.status, automatic: p.automatic,
    created_at: iso(p.created), arrival_date: iso(p.arrival_date).slice(0, 10),
    bank_name: bank?.bank_name ?? bank?.brand ?? null, bank_last4: bank?.last4 ?? null,
    failure_message: p.failure_message, synced_at: new Date().toISOString()
  }
}

function txnRow(t: Stripe.BalanceTransaction, live: boolean) {
  const refs = ledgerRefs(t.source)
  return {
    id: t.id, livemode: live, kind: ledgerKind(t.reporting_category, t.type), type: t.type, reporting_category: t.reporting_category,
    description: t.description, amount: t.amount, fee: t.fee, net: t.net, currency: t.currency,
    created_at: iso(t.created), available_on: t.available_on ? iso(t.available_on) : null,
    source_id: refs.sourceId, charge_id: refs.chargeId, payment_intent_id: refs.paymentIntentId, customer_id: refs.customerId,
    synced_at: new Date().toISOString()
  }
}

const disputeRow = (d: Stripe.Dispute, live: boolean) => ({
  id: d.id, livemode: live, charge_id: id(d.charge), payment_intent_id: id(d.payment_intent), amount: d.amount, currency: d.currency,
  reason: d.reason, status: d.status, created_at: iso(d.created),
  evidence_due_at: d.evidence_details?.due_by ? iso(d.evidence_details.due_by) : null, synced_at: new Date().toISOString()
})

// ---------- What each payout is made of ----------

/**
 * Stripe knows which ledger lines went out in each automatic payout. They are copied once per payout: the set is fixed
 * the moment the payout is made. Returns false when it ran out of time.
 */
async function syncPayoutLines(live: boolean, deadline: number): Promise<boolean> {
  const db = useAdminSupabase()
  const stripe = useStripe()
  for (;;) {
    const { data: waiting, error } = await db.from('stripe_payouts').select('id')
      .eq('livemode', live).eq('automatic', true).is('lines_synced_at', null).order('created_at').limit(25)
    if (error) dbError(error, 'load payouts without lines')
    if (!waiting.length) return true
    for (const payout of waiting as { id: string }[]) {
      if (Date.now() > deadline) return false
      const rows: Record<string, unknown>[] = []
      for await (const t of stripe.balanceTransactions.list({ payout: payout.id, limit: PAGE, expand: ['data.source'] })) {
        rows.push({ ...txnRow(t, live), payout_id: payout.id })
      }
      await upsert('stripe_balance_txns', rows)
      const { error: markError } = await db.from('stripe_payouts').update({ lines_synced_at: new Date().toISOString() }).eq('id', payout.id)
      if (markError) dbError(markError, 'mark payout lines')
    }
  }
}

// ---------- Whose payment is it ----------

const LINK_BATCH = 150

/**
 * Finds the invoice and the customer account behind each payment, refund and dispute line. Stripe is asked for the
 * invoice once per payment; a refund or dispute of the same payment reuses the answer. The account comes from our own
 * billing history (the invoice), or else from the Stripe customer. A line is marked as looked up also when nothing was
 * found, so it is not asked for again.
 */
async function linkPayments(live: boolean, deadline: number): Promise<{ linked: number; done: boolean }> {
  const db = useAdminSupabase()
  const stripe = useStripe()
  let linked = 0
  for (;;) {
    const { data, error } = await db.from('stripe_balance_txns').select('id, payment_intent_id, customer_id')
      .eq('livemode', live).is('linked_at', null).in('kind', ['payment', 'refund', 'dispute'])
      .order('created_at', { ascending: false }).limit(LINK_BATCH)
    if (error) dbError(error, 'load unlinked ledger lines')
    const rows = data as { id: string; payment_intent_id: string | null; customer_id: string | null }[]
    if (!rows.length) return { linked, done: true }

    const intents = [...new Set(rows.map(r => r.payment_intent_id).filter((v): v is string => !!v))]
    const invoiceOf = new Map<string, string | null>()
    const customerOf = new Map<string, string>()
    if (intents.length) {
      // What earlier runs already found for these payments, and the Stripe customer on the payment line itself.
      const { data: known, error: knownError } = await db.from('stripe_balance_txns')
        .select('payment_intent_id, invoice_id, customer_id, linked_at').in('payment_intent_id', intents).eq('kind', 'payment')
      if (knownError) dbError(knownError, 'load linked ledger lines')
      for (const k of known as { payment_intent_id: string; invoice_id: string | null; customer_id: string | null; linked_at: string | null }[]) {
        if (k.linked_at) invoiceOf.set(k.payment_intent_id, k.invoice_id)
        if (k.customer_id) customerOf.set(k.payment_intent_id, k.customer_id)
      }
    }
    let outOfTime = false
    for (const part of chunks(intents.filter(pi => !invoiceOf.has(pi)), 5)) {
      if (Date.now() > deadline) { outOfTime = true; break }
      await Promise.all(part.map(async (pi) => {
        const found = await stripe.invoicePayments.list({ payment: { type: 'payment_intent', payment_intent: pi }, limit: 1 })
        invoiceOf.set(pi, id(found.data[0]?.invoice))
      }))
    }

    const invoices = [...new Set([...invoiceOf.values()].filter((v): v is string => !!v))]
    const customers = [...new Set([...rows.map(r => r.customer_id), ...customerOf.values()].filter((v): v is string => !!v))]
    const [events, subs] = await Promise.all([
      invoices.length ? db.from('billing_events').select('stripe_invoice_id, user_id').in('stripe_invoice_id', invoices) : null,
      customers.length ? db.from('subscriptions').select('provider_customer_id, user_id').in('provider_customer_id', customers) : null
    ])
    if (events?.error) dbError(events.error, 'load billing events')
    if (subs?.error) dbError(subs.error, 'load stripe customers')
    const accountOfInvoice = new Map((events?.data ?? []).map(e => [e.stripe_invoice_id as string, e.user_id as string]))
    const accountOfCustomer = new Map((subs?.data ?? []).map(s => [s.provider_customer_id as string, s.user_id as string]))

    const ready = rows.filter(r => !r.payment_intent_id || invoiceOf.has(r.payment_intent_id)).map((r) => {
      const invoice = r.payment_intent_id ? invoiceOf.get(r.payment_intent_id) ?? null : null
      const customer = r.customer_id ?? (r.payment_intent_id ? customerOf.get(r.payment_intent_id) : null) ?? null
      return { id: r.id, invoice_id: invoice, user_id: (invoice && accountOfInvoice.get(invoice)) || (customer && accountOfCustomer.get(customer)) || null }
    })
    if (ready.length) {
      const { error: linkError } = await db.rpc('stripe_link_txns', { p_rows: ready })
      if (linkError) dbError(linkError, 'link ledger lines')
      linked += ready.length
    }
    if (outOfTime) return { linked, done: false }
    if (rows.length < LINK_BATCH) return { linked, done: true }
  }
}

// ---------- The whole copy ----------

/** Copies what is new in Stripe. `budgetMs` is how long it may take before it stops and leaves the rest to the next run. */
export async function syncLedger(budgetMs = 40_000): Promise<AdminLedgerSync> {
  if (!stripeEnabled() || !useRuntimeConfig().stripe.secretKey) {
    return { ran: false, payouts: 0, transactions: 0, disputes: 0, linked: 0, more: false }
  }
  const deadline = Date.now() + budgetMs
  const live = stripeLivemode()
  const stripe = useStripe()

  const payouts = await runPass<Stripe.Payout>({
    key: 'payouts', lookbackDays: 30,
    list: p => stripe.payouts.list({ ...p, expand: ['data.destination'] }),
    save: items => upsert('stripe_payouts', items.map(p => payoutRow(p, live)))
  }, live, deadline)
  const txns = await runPass<Stripe.BalanceTransaction>({
    key: 'txns', lookbackDays: 3,
    list: p => stripe.balanceTransactions.list({ ...p, expand: ['data.source'] }),
    save: items => upsert('stripe_balance_txns', items.map(t => txnRow(t, live)))
  }, live, deadline)
  const disputes = await runPass<Stripe.Dispute>({
    key: 'disputes', lookbackDays: 180,
    list: p => stripe.disputes.list(p),
    save: items => upsert('stripe_disputes', items.map(d => disputeRow(d, live)))
  }, live, deadline)
  const linesDone = await syncPayoutLines(live, deadline)
  // A refund finds its customer through the line of the payment it belongs to. Stripe hands the newest lines out
  // first, so while the ledger is still being copied that payment may not be here yet: wait until it all is.
  const links = txns.done ? await linkPayments(live, deadline) : { linked: 0, done: false }

  return {
    ran: true, payouts: payouts.count, transactions: txns.count, disputes: disputes.count, linked: links.linked,
    more: !(payouts.done && txns.done && disputes.done && linesDone && links.done)
  }
}
