import { z } from 'zod'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'
import { creditBalances } from '../credits.service'
import { ARTICLE_BUCKET } from '../articles.service'
import { MODULES_IN_DATABASE } from '../../utils/standing'
import { costCheck, getCustomerCost } from './costs'
import { MODULE_ACCOUNT_COLUMNS, moduleGroups, moduleNames, moduleRowsOf } from './modules'
import { listRemarks } from './remarks'
import { sitesWithoutCategory } from '../insights.service'

/**
 * Everything the admin area reads. The heavy lifting is done by Postgres functions (see the `admin` migration), so the
 * browser never receives raw rows to add up. Money figures are only put in an answer when the staff member's role may
 * see them: hiding them in the page would not be enough.
 */

// ---------- Requests ----------

const day = z.string().refine(isDay, { error: 'Please pick a valid date.' })
const optionalText = (max: number) => z.string().trim().max(max).optional().transform(v => v || undefined)
const page = z.coerce.number().int().min(1).max(10_000).default(1)
const pageSize = z.coerce.number().int().min(1).max(100).default(25)

const rangeShape = {
  from: day,
  to: day,
  tz: z.string().refine(isTimeZone, { error: 'Unknown time zone.' }).default('UTC'),
  bucket: z.enum(ADMIN_BUCKETS).optional(),
  compare: z.enum(['0', '1']).default('1')
}
const checkRange = <T extends { from: string; to: string }>(schema: z.ZodType<T>) => schema
  .refine(v => v.from <= v.to, { error: 'The start date must not be after the end date.' })
  .refine(v => rangeDays(v) <= ADMIN_MAX_RANGE_DAYS, { error: 'Please pick a period of 5 years or less.' })

export const adminRangeQuery = checkRange(z.object(rangeShape))

export const adminPaymentsQuery = checkRange(z.object({
  ...rangeShape,
  type: z.enum(['payments', 'refunds', 'failed', 'all']).default('payments'),
  page,
  pageSize
}))

export const adminCustomersQuery = z.object({
  q: optionalText(100),
  plan: z.enum(['starter', 'growth', 'agency']).optional(),
  status: z.enum(['free', 'trialing', 'active', 'past_due', 'canceled', 'canceling', 'suspended']).optional(),
  cycle: z.enum(['monthly', 'yearly']).optional(),
  scope: z.enum(['all', 'subscriptions']).default('all'),
  sort: z.enum(['newest', 'spend', 'renewal', 'last_seen']).default('newest'),
  page,
  pageSize
})

export const adminArticlesQuery = checkRange(z.object({
  ...rangeShape,
  q: optionalText(100),
  status: z.enum(['planned', 'writing', 'draft', 'publishing', 'published', 'failed']).optional(),
  source: z.enum(['autopilot', 'manual']).optional(),
  page,
  pageSize
}))

export interface ResolvedRange { range: AdminRange; previous: AdminRange; bucket: AdminBucket; tz: string; compare: boolean }

/** Fills in the grouping (a year by day would be unreadable, so only sensible ones are allowed) and the period before. */
export function resolveRange(q: z.output<typeof adminRangeQuery>): ResolvedRange {
  const range = { from: q.from, to: q.to }
  const bucket = q.bucket && allowedBuckets(range).includes(q.bucket) ? q.bucket : defaultBucket(range)
  return { range, previous: previousRange(range), bucket, tz: q.tz, compare: q.compare === '1' }
}

// ---------- Helpers ----------

type Row = Record<string, unknown>
const num = (v: unknown) => Number(v ?? 0) || 0
const str = (v: unknown) => (typeof v === 'string' ? v : null)

async function rpc<T>(event: H3Event, fn: string, args: Row = {}): Promise<T> {
  const { data, error } = await useAdminSupabase(event).rpc(fn, args)
  if (error) dbError(error, fn)
  return data as T
}
const rangeArgs = (range: AdminRange, tz: string) => ({ p_from: range.from, p_to: range.to, p_tz: tz })

const PAID_TYPES = ['subscribed', 'renewed', 'credit_purchased']
const PAYMENT_FILTERS: Record<z.output<typeof adminPaymentsQuery>['type'], string[] | null> = {
  payments: PAID_TYPES, refunds: ['refunded'], failed: ['payment_failed'], all: null
}

/**
 * With real payments on, a plan that was not started through Stripe is a test or seeded account. It is listed like
 * any other, but it is not counted as a subscriber or in MRR.
 */
const countsAsRevenue = (event: H3Event, provider: string) =>
  useRuntimeConfig(event).billingProvider !== 'stripe' || provider === 'stripe'

// ---------- Numbers ----------

function toRevenue(j: Row): AdminRevenueKpis {
  const parts = { subscriptionCents: num(j.subscription_cents), creditsCents: num(j.credits_cents), refundsCents: num(j.refunds_cents) }
  return {
    ...parts, newCents: num(j.new_cents), renewalCents: num(j.renewal_cents), netCents: netRevenueCents(parts),
    payments: num(j.payments), payingCustomers: num(j.paying_customers), refunds: num(j.refunds),
    failedPayments: num(j.failed_payments), failedCents: num(j.failed_cents)
  }
}

const toKpis = (j: Row, money: boolean): AdminKpis => ({
  revenue: money ? toRevenue(j) : null,
  signups: num(j.signups), trialsStarted: num(j.trials_started), trialsConverted: num(j.trials_converted),
  newPaying: num(j.new_paying), cancellations: num(j.cancellations), churnedPaid: num(j.churned_paid),
  articlesWritten: num(j.articles_written), articlesFailed: num(j.articles_failed), articlesPublished: num(j.articles_published),
  scans: num(j.scans), articleCostUsd: num(j.article_cost_usd), scanCostUsd: num(j.scan_cost_usd), aiCostUsd: num(j.ai_cost_usd)
})

const kpisFor = (event: H3Event, range: AdminRange, tz: string) => rpc<Row>(event, 'admin_kpis', rangeArgs(range, tz))

async function revenueSeries(event: H3Event, range: AdminRange, bucket: AdminBucket, tz: string): Promise<AdminSeriesPoint[]> {
  const rows = await rpc<Row[]>(event, 'admin_revenue_series', { ...rangeArgs(range, tz), p_bucket: bucket })
  return rows.map((r) => {
    const parts = { subscriptionCents: num(r.subscription_cents), creditsCents: num(r.credits_cents), refundsCents: num(r.refunds_cents) }
    return {
      bucket: String(r.bucket), ...parts, newCents: num(r.new_cents), renewalCents: num(r.renewal_cents),
      netCents: netRevenueCents(parts), payments: num(r.payments), refunds: num(r.refunds), failed: num(r.failed)
    }
  })
}

/**
 * The trend chart on the Overview: visits, sign-ups, trials started and plan sales per hour, day, week or month, for
 * the period and for the one just before it. Visits to a developer's local copy only show on that local copy.
 */
async function trend(event: H3Event, range: AdminRange, previous: AdminRange, bucket: AdminBucket, tz: string, money: boolean): Promise<AdminTrend> {
  const unit = trendBucket(range, bucket)
  const series = async (r: AdminRange): Promise<AdminTrendPoint[]> => {
    const rows = await rpc<Row[]>(event, 'admin_trend_series', { ...rangeArgs(r, tz), p_bucket: unit, p_test: import.meta.dev })
    return rows.map(p => ({
      bucket: String(p.bucket), visits: num(p.visits), signups: num(p.signups), trials: num(p.trials),
      salesCents: money ? num(p.sales_cents) : null
    }))
  }
  const first = async () => {
    let q = useAdminSupabase(event).from('web_visits').select('hour')
    if (!import.meta.dev) q = q.eq('test', false)
    const { data, error } = await q.order('hour').limit(1)
    if (error) dbError(error, 'first counted visit')
    return str(data?.[0]?.hour)
  }
  const [cur, prev, visitsSince] = await Promise.all([series(range), series(previous), first()])
  return { bucket: unit, series: cur, previousSeries: prev, visitsSince }
}

/**
 * Where the subscriber base stands right now. The plans sold before the modules are counted by plan and valued at
 * the plan's list price; the accounts sold in modules are counted apart (admin_module_stats) and valued at what each
 * of them pays. Until the `module_stats` migration is on the database there are no module groups, and the first
 * count still holds every account, as it did before.
 */
async function snapshot(event: H3Event, money: boolean): Promise<AdminSnapshot> {
  const [rows, groups] = await Promise.all([rpc<Row[]>(event, 'admin_subscription_counts'), moduleGroups(event)])
  const out: AdminSnapshot = { active: 0, trialing: 0, pastDue: 0, canceling: 0, canceled: 0, free: 0, mrrCents: null, atRiskMrrCents: null, byPlan: [], modules: emptyModuleReport(money) }
  const real: PlanCount[] = []
  const plans = new Map<string, AdminPlanRow & { counts: PlanCount[] }>()
  for (const r of rows) {
    const status = String(r.status)
    const n = num(r.n)
    if (status === 'free') { out.free += n; continue }
    if (status === 'canceled') { out.canceled += n; continue }
    if (!countsAsRevenue(event, String(r.provider))) continue
    const count: PlanCount = { plan: String(r.plan), billingCycle: String(r.billing_cycle), status, canceling: r.canceling === true, n }
    real.push(count)
    if (status === 'active') out.active += n
    else if (status === 'trialing') out.trialing += n
    else if (status === 'past_due') out.pastDue += n
    if (count.canceling && (status === 'active' || status === 'trialing')) out.canceling += n

    const key = `${count.plan}/${count.billingCycle}`
    const row = plans.get(key) ?? { plan: count.plan, cycle: count.billingCycle, active: 0, trialing: 0, pastDue: 0, mrrCents: null, counts: [] }
    if (status === 'active') row.active += n
    else if (status === 'trialing') row.trialing += n
    else if (status === 'past_due') row.pastDue += n
    row.counts.push(count)
    plans.set(key, row)
  }
  // The accounts sold in modules. Ended and never-started ones count whoever they paid through, like the plans above.
  const everyone = moduleTotals(groups)
  out.free += everyone.free
  out.canceled += everyone.canceled
  const sold = groups.filter(g => countsAsRevenue(event, g.provider))
  const modules = moduleTotals(sold)
  out.active += modules.active
  out.trialing += modules.trialing
  out.pastDue += modules.pastDue
  out.canceling += modules.canceling
  out.modules = moduleReport(sold, money)
  if (money) {
    const total = mrrCents(real)
    out.mrrCents = total.mrr + modules.mrr
    out.atRiskMrrCents = total.atRisk + modules.atRisk
  }
  const order = Object.keys(PLANS)
  out.byPlan = [...plans.values()]
    .map(({ counts, ...row }) => ({ ...row, mrrCents: money ? mrrCents(counts).mrr : null }))
    .sort((a, b) => order.indexOf(a.plan) - order.indexOf(b.plan) || a.cycle.localeCompare(b.cycle))
  // They come last in the list of plans, as one row per billing cycle: which modules and sizes is the report beside it.
  for (const cycle of ['monthly', 'yearly'] as const) {
    const of = moduleTotals(sold.filter(g => g.cycle === cycle))
    if (of.active + of.trialing + of.pastDue > 0) {
      out.byPlan.push({ plan: MODULES_ROW, cycle, active: of.active, trialing: of.trialing, pastDue: of.pastDue, mrrCents: money ? of.mrr : null })
    }
  }
  return out
}

// ---------- Payments ----------

/** How we look up how much of a payment is already refunded (see handleChargeRefunded / adminRefund). */
export const paymentRefundKey = (r: { id?: unknown; stripe_invoice_id?: unknown }): string | null => {
  const invoice = str(r.stripe_invoice_id)
  if (!invoice) return typeof r.id === 'number' || typeof r.id === 'string' ? `sim:${r.id}` : null
  return invoice.startsWith('in_') ? invoice : null
}

export const toPayment = (r: Row, refundedCents = 0): AdminPayment => {
  const type = String(r.type) as AdminPayment['type']
  const invoice = str(r.stripe_invoice_id)
  const amount = num(r.amount_cents)
  // A real Stripe invoice, or a payment made in the simulated test mode (those have no invoice at all).
  // Hide the button once the full amount is already back.
  const canRefund = PAID_TYPES.includes(type) && amount > 0 && (!invoice || invoice.startsWith('in_')) && refundedCents < amount
  return {
    id: num(r.id), createdAt: String(r.created_at), userId: String(r.user_id), email: str(r.email) ?? '', name: str(r.full_name),
    type, plan: str(r.plan), amountCents: amount, detail: str(r.detail), cardLast4: str(r.card_last4),
    invoiceNumber: str(r.invoice_number),
    refundable: canRefund,
    viaStripe: !!invoice?.startsWith('in_')
  }
}

/** Sum of refunded cents keyed by `sim:{paymentId}` or Stripe invoice id (`in_…`). */
export async function refundedCentsByPayment(event: H3Event, payments: Row[]): Promise<Map<string, number>> {
  const keys = new Map<string, string>() // refund row prefix → map key
  const userIds = new Set<string>()
  for (const r of payments) {
    if (!PAID_TYPES.includes(String(r.type))) continue
    const mapKey = paymentRefundKey(r)
    if (!mapKey) continue
    userIds.add(String(r.user_id))
    keys.set(mapKey.startsWith('sim:') ? `refund:${mapKey}:` : `refund:${mapKey}:`, mapKey)
  }
  const out = new Map<string, number>()
  if (!keys.size) return out
  const { data, error } = await useAdminSupabase(event).from('billing_events')
    .select('amount_cents, stripe_invoice_id')
    .eq('type', 'refunded')
    .in('user_id', [...userIds])
  if (error) dbError(error, 'load refunds for payments')
  for (const row of data ?? []) {
    const id = str(row.stripe_invoice_id) ?? ''
    for (const [prefix, mapKey] of keys) {
      if (!id.startsWith(prefix)) continue
      out.set(mapKey, (out.get(mapKey) ?? 0) + num(row.amount_cents))
      break
    }
  }
  return out
}

async function payments(event: H3Event, args: Row): Promise<{ rows: AdminPayment[]; total: number }> {
  const rows = await rpc<Row[]>(event, 'admin_payments', args)
  const refunded = await refundedCentsByPayment(event, rows)
  return {
    rows: rows.map(r => toPayment(r, refunded.get(paymentRefundKey(r) ?? '') ?? 0)),
    total: num(rows[0]?.total)
  }
}

export async function listPayments(event: H3Event, q: z.output<typeof adminPaymentsQuery>): Promise<AdminPage<AdminPayment>> {
  const res = await payments(event, {
    ...rangeArgs(q, q.tz), p_types: PAYMENT_FILTERS[q.type], p_limit: q.pageSize, p_offset: (q.page - 1) * q.pageSize
  })
  return { ...res, page: q.page, pageSize: q.pageSize }
}

const CSV_MAX_ROWS = 20_000
/** A cell that a spreadsheet would run as a formula gets a leading apostrophe, so exported text is never executed. */
export const csvCell = (v: string | number | null) => {
  let s = v === null ? '' : String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Every money movement in the period as a CSV file for the accountant. Refunds are negative. */
export async function exportPaymentsCsv(event: H3Event, q: z.output<typeof adminRangeQuery>): Promise<string> {
  const lines = [['Date (UTC)', 'Customer', 'Email', 'Type', 'Plan', 'Description', 'Amount (USD)', 'Card', 'Invoice', 'Customer ID'].join(',')]
  const types = [...PAID_TYPES, 'refunded']
  for (let offset = 0; offset < CSV_MAX_ROWS; offset += 1000) {
    const { rows } = await payments(event, { ...rangeArgs(q, q.tz), p_types: types, p_limit: 1000, p_offset: offset })
    for (const p of rows) {
      const cents = p.type === 'refunded' ? -p.amountCents : p.amountCents
      lines.push([
        p.createdAt.slice(0, 19).replace('T', ' '), p.name, p.email, p.type, p.plan && isPlanId(p.plan) ? PLANS[p.plan].name : p.plan, p.detail, (cents / 100).toFixed(2),
        p.cardLast4 ? `**** ${p.cardLast4}` : null, p.invoiceNumber, p.userId
      ].map(csvCell).join(','))
    }
    if (rows.length < 1000) break
  }
  // The byte order mark makes Excel read the file as UTF-8, so names in Chinese, Japanese or Thai stay readable.
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

// ---------- Customers ----------

function toCustomer(event: H3Event, r: Row, billing: boolean, money: boolean): AdminCustomerRow {
  const plan = String(r.plan)
  const status = String(r.status) as PlanStatus
  const cycle = String(r.billing_cycle)
  const provider = String(r.provider)
  const paying = (status === 'active' || status === 'past_due') && isPlanId(plan) && countsAsRevenue(event, provider)
  // Only there when the row carries the module columns (the lists read them for the rows they show).
  const held = moduleNames(r as ModuleAccountRow)
  return {
    id: String(r.user_id), email: str(r.email) ?? '', name: str(r.full_name), createdAt: String(r.created_at), lastSeenAt: str(r.last_sign_in_at),
    plan, status, cycle, periodEnd: str(r.current_period_end), trialEnd: str(r.trial_end), graceUntil: str(r.grace_until),
    cancelAtPeriodEnd: r.cancel_at_period_end === true, pendingPlan: comingPlan(r), provider,
    modules: held.modules, pendingModules: held.pendingModules,
    card: str(r.card_brand) ? { brand: String(r.card_brand), last4: str(r.card_last4) ?? '' } : null,
    suspended: r.suspended === true, sites: num(r.sites), articles: num(r.articles),
    paidCents: billing ? num(r.paid_cents) : null, refundedCents: billing ? num(r.refunded_cents) : null,
    lastPaidAt: billing ? str(r.last_paid_at) : null,
    // A plan sold before the modules brings in its list price; an account sold in modules what it pays itself.
    mrrCents: money && paying ? accountMonthlyCents({ ...(r as ModuleAccountRow), plan, billing_cycle: cycle }) : null
  }
}

export async function listCustomers(event: H3Event, staff: Staff, q: z.output<typeof adminCustomersQuery>): Promise<AdminPage<AdminCustomerRow>> {
  const billing = staff.can('billing.view')
  const rows = await rpc<Row[]>(event, 'admin_customers', {
    p_search: q.q ?? null, p_plan: q.plan ?? null, p_status: q.status ?? null, p_cycle: q.cycle ?? null, p_scope: q.scope,
    // Sorting by spend would give away who pays the most to a role that may not see payments.
    p_sort: q.sort === 'spend' && !billing ? 'newest' : q.sort, p_limit: q.pageSize, p_offset: (q.page - 1) * q.pageSize
  })
  // The list's own query does not know about a smaller plan that waits for the renewal: read it for the rows shown.
  const ids = rows.map(r => String(r.user_id))
  const { data: waiting, error } = ids.length
    ? await useAdminSupabase(event).from('subscriptions').select('user_id, pending_plan, pending_from').in('user_id', ids).not('pending_plan', 'is', null)
    : { data: [], error: null }
  if (error) dbError(error, 'load waiting plans')
  const waitingOf = new Map((waiting as Row[]).map(w => [String(w.user_id), w]))
  // Nor about modules: what an account sold in modules holds, pays and has waiting is read the same way.
  const modulesOf = await moduleRowsOf(event, ids)
  return {
    rows: rows.map(r => toCustomer(event, { ...r, ...waitingOf.get(String(r.user_id)), ...modulesOf.get(String(r.user_id)) }, billing, staff.can('revenue.view'))),
    total: num(rows[0]?.total), page: q.page, pageSize: q.pageSize
  }
}

const toAudit = (r: Row): AdminAuditItem => ({
  id: num(r.id), actor: str(r.actor_email) ?? 'Someone', role: str(r.actor_role), action: String(r.action),
  targetUserId: str(r.target_user_id), detail: (r.detail ?? {}) as Record<string, unknown>, createdAt: String(r.created_at)
})

export async function listAudit(event: H3Event, targetUserId?: string, limit = 100): Promise<AdminAuditItem[]> {
  let q = useAdminSupabase(event).from('admin_audit_log').select('id, actor_email, actor_role, action, target_user_id, detail, created_at')
  if (targetUserId) q = q.eq('target_user_id', targetUserId)
  const { data, error } = await q.order('created_at', { ascending: false }).limit(limit)
  if (error) dbError(error, 'list admin activity')
  return (data as Row[]).map(toAudit)
}

export async function getCustomer(event: H3Event, staff: Staff, id: string): Promise<AdminCustomerDetail> {
  const db = useAdminSupabase(event)
  const billing = staff.can('billing.view')
  const readArticles = staff.can('articles.view')
  const [auth, sub, profile, sites, team, suspension, credits, articleRows, scanRows, paid, articles, activity, customerActivityRows, cost, settings, seen, kinds, places, feedback, remarks] = await Promise.all([
    db.auth.admin.getUserById(id),
    db.from('subscriptions').select(`${MODULE_ACCOUNT_COLUMNS}, current_period_end, trial_end, grace_until, pending_plan, provider, card_brand, card_last4`).eq('user_id', id).maybeSingle(),
    db.from('profiles').select('full_name').eq('id', id).maybeSingle(),
    // With the marks that say which websites and people each module works for (only read for an account sold in modules).
    db.from('sites').select(`id, domain, autopilot, auto_publish, created_at${MODULES_IN_DATABASE ? ', scan_covered, content_covered' : ''}`).eq('user_id', id).order('created_at'),
    db.from('account_members').select(`id, email, role, status, created_at${MODULES_IN_DATABASE ? ', use_scan, use_content, use_social' : ''}`).eq('account_id', id).order('created_at'),
    db.from('account_suspensions').select('reason, created_at').eq('account_id', id).maybeSingle(),
    creditBalances(db, id),
    db.from('articles').select('status, cost_usd').eq('user_id', id).limit(5000),
    db.from('scans').select('cost_usd').eq('user_id', id).limit(5000),
    billing ? payments(event, { p_user: id, p_limit: 200 }) : null,
    readArticles ? listArticleRows(event, { p_user: id, p_limit: 50 }) : null,
    listAudit(event, id, 50),
    db.from('audit_log').select('id, actor_email, action, detail, created_at').eq('account_id', id).order('created_at', { ascending: false }).limit(50),
    staff.can('costs.view') ? getCustomerCost(event, id) : null,
    db.from('account_settings').select('country').eq('account_id', id).maybeSingle(),
    db.from('account_insights').select('signup_country, source, medium, campaign, referrer_host, landing_path, first_visit_at, last_active_on').eq('account_id', id).maybeSingle(),
    db.from('site_insights').select('site_id, category, selling_model').eq('account_id', id),
    db.from('site_content_profiles').select('site_id, country:business_info->>country').eq('user_id', id),
    db.from('cancel_feedback').select('reason, comment, plan, created_at').eq('account_id', id).order('created_at', { ascending: false }).limit(1),
    listRemarks(event, staff, id)
  ])
  // An invited team member has no plan of their own: only account owners are customers.
  if (auth.error || !auth.data.user || !sub.data) throw createError({ statusCode: 404, message: 'Customer not found.' })
  for (const res of [sub, profile, sites, team, suspension, articleRows, scanRows, customerActivityRows, settings, seen, kinds, places, feedback]) if (res.error) dbError(res.error, 'load customer')
  const kindOf = new Map((kinds.data ?? []).map(k => [k.site_id as string, k]))
  const placeOf = new Map(((places.data ?? []) as { site_id: string; country: string | null }[]).map(p => [p.site_id, cleanCountry(p.country) || null]))
  const lastCancel = feedback.data?.[0]

  const user = auth.data.user
  const articlesByStatus: Record<string, number> = {}
  let articleCostUsd = 0
  for (const a of articleRows.data ?? []) {
    articlesByStatus[a.status] = (articlesByStatus[a.status] ?? 0) + 1
    articleCostUsd += num(a.cost_usd)
  }
  const written = ['draft', 'publishing', 'published'].reduce((n, s) => n + (articlesByStatus[s] ?? 0), 0)
  const sum = (types: string[]) => (paid?.rows ?? []).filter(p => types.includes(p.type)).reduce((n, p) => n + p.amountCents, 0)
  const lastPaid = paid?.rows.find(p => PAID_TYPES.includes(p.type) && p.amountCents > 0)
  const subRow = sub.data as unknown as Row & ModuleAccountRow
  const siteRows = (sites.data ?? []) as unknown as (ModuleSite & { autopilot: boolean; auto_publish: boolean; created_at: string })[]
  const memberRows = (team.data ?? []) as unknown as (ModuleMember & { role: string; status: string })[]

  return {
    customer: toCustomer(event, {
      ...subRow, user_id: id, email: user.email, full_name: profile.data?.full_name, created_at: user.created_at,
      last_sign_in_at: user.last_sign_in_at, suspended: !!suspension.data, sites: siteRows.length, articles: written,
      paid_cents: sum(PAID_TYPES), refunded_cents: sum(['refunded']), last_paid_at: lastPaid?.createdAt
    }, billing, staff.can('revenue.view')),
    modules: accountModules(subRow, siteRows, memberRows),
    loginMethods: (user.app_metadata?.providers as string[] | undefined) ?? [],
    suspension: suspension.data ? { reason: suspension.data.reason, at: suspension.data.created_at } : null,
    credits,
    sites: siteRows.map(s => ({
      id: s.id, domain: s.domain, autopilot: s.autopilot, autoPublish: s.auto_publish, createdAt: s.created_at,
      country: placeOf.get(s.id) ?? null, category: kindOf.get(s.id)?.category ?? null, sellingModel: kindOf.get(s.id)?.selling_model ?? null
    })),
    insights: {
      country: cleanCountry(settings.data?.country) || null,
      signupCountry: seen.data?.signup_country ?? null,
      source: seen.data?.first_visit_at
        ? { source: seen.data.source, medium: seen.data.medium, campaign: seen.data.campaign, referrer: seen.data.referrer_host, landing: seen.data.landing_path, firstVisitAt: seen.data.first_visit_at }
        : null,
      lastActiveOn: seen.data?.last_active_on ?? null,
      cancel: lastCancel ? { reason: lastCancel.reason, comment: lastCancel.comment, plan: lastCancel.plan, at: lastCancel.created_at } : null
    },
    // The owner's own seat is the account itself, so only the people they invited are listed.
    team: memberRows.filter(m => m.role !== 'owner').map(m => ({ email: m.email, role: m.role, status: m.status })),
    usage: {
      articlesByStatus, articleCostUsd, scans: scanRows.data?.length ?? 0,
      scanCostUsd: (scanRows.data ?? []).reduce((n, s) => n + num(s.cost_usd), 0)
    },
    cost,
    payments: paid?.rows ?? null,
    articles: articles?.rows ?? null,
    activity,
    customerActivity: (customerActivityRows.data ?? []).map(r => ({
      id: r.id as number,
      actor: (r.actor_email as string | null) ?? '',
      action: r.action as string,
      detail: (r.detail as string) ?? '',
      createdAt: r.created_at as string
    })),
    remarks
  }
}

// ---------- Dashboards ----------

/**
 * Customers by country: one country per account (see admin_country_counts). Counts only, no money.
 * "Paying" follows the same rule as "Subscribers right now": test-mode plans do not count once Stripe is on.
 */
async function countryCounts(event: H3Event, range: AdminRange, tz: string): Promise<CountryBox> {
  const { data, error } = await useAdminSupabase(event).rpc('admin_country_counts', {
    p_from: range.from, p_to: range.to, p_tz: tz, p_real_only: useRuntimeConfig(event).billingProvider === 'stripe'
  })
  if (error) dbError(error, 'country counts')
  return countryBox(((data ?? []) as { country: string; confirmed: boolean; accounts: number; paying: number; new_accounts: number }[])
    .map(r => ({ country: r.country, confirmed: r.confirmed, accounts: num(r.accounts), paying: num(r.paying), newAccounts: num(r.new_accounts) })))
}

export async function getOverview(event: H3Event, staff: Staff, q: z.output<typeof adminRangeQuery>): Promise<AdminOverview> {
  const { range, previous, bucket, tz } = resolveRange(q)
  const money = staff.can('revenue.view')
  const [cur, prev, lines, series, snap, recent, signups, check, countries, uncategorised] = await Promise.all([
    kpisFor(event, range, tz),
    kpisFor(event, previous, tz),
    trend(event, range, previous, bucket, tz, money),
    money ? revenueSeries(event, range, bucket, tz) : [],
    snapshot(event, money),
    money ? payments(event, { p_types: [...PAID_TYPES, 'refunded', 'payment_failed'], p_limit: 8 }) : null,
    staff.can('customers.view') ? listCustomers(event, staff, adminCustomersQuery.parse({ pageSize: 6 })) : null,
    staff.can('costs.view') ? costCheck(event) : null,
    staff.can('customers.view') ? countryCounts(event, range, tz) : null,
    staff.role === 'super_admin' ? sitesWithoutCategory() : null
  ])
  return {
    range, previous, bucket, kpis: toKpis(cur, money), previousKpis: toKpis(prev, money), trend: lines, series, snapshot: snap,
    recentPayments: recent?.rows ?? [], recentSignups: signups?.rows ?? [], costCheck: check, countries, sitesWithoutCategory: uncategorised
  }
}

export async function getSales(event: H3Event, q: z.output<typeof adminRangeQuery>): Promise<AdminSales> {
  const { range, previous, bucket, tz, compare } = resolveRange(q)
  const [cur, prev, series, previousSeries, byPlan, top, snap] = await Promise.all([
    kpisFor(event, range, tz),
    compare ? kpisFor(event, previous, tz) : null,
    revenueSeries(event, range, bucket, tz),
    compare ? revenueSeries(event, previous, bucket, tz) : null,
    rpc<Row[]>(event, 'admin_revenue_by_plan', rangeArgs(range, tz)),
    rpc<Row[]>(event, 'admin_top_customers', { ...rangeArgs(range, tz), p_limit: 10 }),
    snapshot(event, true)
  ])
  return {
    range, previous, bucket, kpis: toRevenue(cur), previousKpis: prev ? toRevenue(prev) : null, series, previousSeries,
    byPlan: byPlan.map(r => ({
      plan: str(r.plan), subscriptionCents: num(r.subscription_cents), creditsCents: num(r.credits_cents),
      refundsCents: num(r.refunds_cents), payments: num(r.payments)
    })),
    topCustomers: top.map(r => ({
      id: String(r.user_id), email: str(r.email) ?? '', name: str(r.full_name), plan: str(r.plan), status: str(r.status),
      netCents: num(r.net_cents), payments: num(r.payments)
    })),
    snapshot: snap
  }
}

// ---------- AI articles ----------

const toArticle = (r: Row): AdminArticleRow => ({
  id: String(r.id), userId: String(r.user_id), email: str(r.email) ?? '', domain: str(r.domain) ?? '', topic: String(r.topic), title: str(r.title),
  status: String(r.status) as AdminArticleRow['status'], source: String(r.source) as AdminArticleRow['source'],
  paidWith: String(r.paid_with) as AdminArticleRow['paidWith'], language: String(r.language), costUsd: num(r.cost_usd),
  seoScore: r.seo_score === null || r.seo_score === undefined ? null : num(r.seo_score), error: str(r.error),
  plannedFor: String(r.planned_for), writingStartedAt: str(r.writing_started_at), publishedAt: str(r.published_at),
  publishedUrl: str(r.published_url), createdAt: String(r.created_at), updatedAt: String(r.updated_at)
})

async function listArticleRows(event: H3Event, args: Row): Promise<{ rows: AdminArticleRow[]; total: number }> {
  const rows = await rpc<Row[]>(event, 'admin_articles', args)
  return { rows: rows.map(toArticle), total: num(rows[0]?.total) }
}

export async function listArticles(event: H3Event, q: z.output<typeof adminArticlesQuery>): Promise<AdminPage<AdminArticleRow>> {
  const res = await listArticleRows(event, {
    ...rangeArgs(q, q.tz), p_search: q.q ?? null, p_status: q.status ?? null, p_source: q.source ?? null,
    p_limit: q.pageSize, p_offset: (q.page - 1) * q.pageSize
  })
  return { ...res, page: q.page, pageSize: q.pageSize }
}

export async function getArticleReport(event: H3Event, q: z.output<typeof adminRangeQuery>): Promise<AdminArticles> {
  const { range, bucket, tz } = resolveRange(q)
  const [stats, series] = await Promise.all([
    rpc<Row>(event, 'admin_article_stats', rangeArgs(range, tz)),
    rpc<Row[]>(event, 'admin_article_series', { ...rangeArgs(range, tz), p_bucket: bucket })
  ])
  return {
    range, bucket,
    stats: {
      pipeline: (stats.pipeline ?? {}) as Record<string, number>, stuck: num(stats.stuck), written: num(stats.written),
      failed: num(stats.failed), published: num(stats.published), costUsd: num(stats.cost_usd),
      avgScore: stats.avg_score === null || stats.avg_score === undefined ? null : num(stats.avg_score),
      autopilot: num(stats.autopilot), manual: num(stats.manual), paidWith: (stats.paid_with ?? {}) as Record<string, number>
    },
    series: series.map(r => ({ bucket: String(r.bucket), written: num(r.written), failed: num(r.failed), costUsd: num(r.cost_usd) }))
  }
}

/** One article with its text, for staff to read. */
export async function getArticleDetail(event: H3Event, id: string): Promise<AdminArticleDetail> {
  const db = useAdminSupabase(event)
  const { data, error } = await db.from('articles')
    .select('id, user_id, topic, title, status, source, paid_with, language, cost_usd, seo_score, error, planned_for, writing_started_at, published_at, published_url, created_at, updated_at, meta_description, keywords, html, image_path, sites(domain)')
    .eq('id', id).maybeSingle()
  if (error) dbError(error, 'load article')
  if (!data) throw createError({ statusCode: 404, message: 'Article not found.' })
  const { data: owner } = await db.auth.admin.getUserById(data.user_id)
  const site = data.sites as unknown as { domain: string } | null
  return {
    ...toArticle({ ...data, email: owner.user?.email, domain: site?.domain }),
    metaDescription: data.meta_description, keywords: data.keywords ?? [], html: data.html,
    imageUrl: data.image_path ? db.storage.from(ARTICLE_BUCKET).getPublicUrl(data.image_path).data.publicUrl : null
  }
}
