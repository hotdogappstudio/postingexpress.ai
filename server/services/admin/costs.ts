import { z } from 'zod'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'
import { escapeHtml, jobSiteUrl, sendEmail } from '../email.service'
import { MODELS } from '../scan/models'
import { moduleNames, moduleRowsOf } from './modules'
import { adminRangeQuery, csvCell, resolveRange } from './reports'

/**
 * Cost control for the admin area: what every paid AI and data call cost, per customer, feature and section, the cost
 * budget check, and our own records against the providers' bills. The numbers come from `ai_usage` (one row per call,
 * written by server/utils/usage.ts) through the Postgres functions of the `usage` migration.
 * Nothing here ever stops a customer: going over budget raises an alert for staff, who decide what to do.
 */

type Row = Record<string, unknown>
const num = (v: unknown) => Number(v ?? 0) || 0
const str = (v: unknown) => (typeof v === 'string' ? v : null)
const orNull = (v: unknown) => (v === null || v === undefined ? null : num(v))

/** Works inside a request and in the daily job, which has none. */
async function rpc<T>(event: H3Event | undefined, fn: string, args: Row = {}): Promise<T> {
  const { data, error } = await useAdminSupabase(event).rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data as T
}

/** With real payments on, only plans started through Stripe pay anything; the rest are test or seeded accounts. */
const realProvider = (event?: H3Event) => (useRuntimeConfig(event).billingProvider === 'stripe' ? 'stripe' : null)
/**
 * The budget of an account on a plan sold before the modules is worked out from the plan's list price; the budget
 * of an account sold in modules from what it pays itself (see admin_cost_budget_rows in the `module_stats` migration).
 */
const budgetArgs = (event: H3Event | undefined, month: string) => ({ p_month: month, p_prices: budgetPriceMap(), p_share: COST_SHARE, p_provider: realProvider(event) })

// ---------- Requests ----------

const monthStart = z.string().regex(/^\d{4}-\d{2}$/, { error: 'Please pick a month.' }).transform(m => `${m}-01`).refine(isDay, { error: 'Please pick a month.' })
export const adminCostMonthQuery = z.object({ month: monthStart.optional() })
export const adminCostAccountsQuery = z.object({
  month: monthStart.optional(),
  q: z.string().trim().max(100).optional().transform(v => v || undefined),
  state: z.enum(['over', 'watch', 'ok', 'unpaid']).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25)
})
export const adminCostExportQuery = z.object({ kind: z.enum(['accounts', 'days']), month: monthStart.optional(), from: z.string().optional(), to: z.string().optional(), tz: z.string().optional() })

// ---------- Reading ----------

const toTotals = (j: Row): AdminCostTotals => ({
  costUsd: num(j.cost), calls: num(j.calls), failedCostUsd: num(j.failed_cost), failedCalls: num(j.failed_calls),
  internalCostUsd: num(j.internal_cost), trialCostUsd: num(j.trial_cost), creditCostUsd: num(j.credit_cost),
  autopilotCostUsd: num(j.autopilot_cost), untaggedCostUsd: num(j.untagged_cost), untaggedCalls: num(j.untagged_calls)
})
const toSections = (j: Row) => ((j.sections ?? []) as Row[]).map(s => ({ section: String(s.section) as UsageSection, costUsd: num(s.cost), calls: num(s.calls) }))
const toFeatures = (j: Row): AdminCostFeature[] => ((j.features ?? []) as Row[]).map(f => ({
  feature: String(f.feature), costUsd: num(f.cost), calls: num(f.calls), failedCostUsd: num(f.failed_cost),
  units: num(f.units), avgUnitUsd: orNull(f.avg_unit), maxUnitUsd: orNull(f.max_unit)
}))

const costReport = (event: H3Event | undefined, range: AdminRange, bucket: AdminBucket, tz: string, userId: string | null = null) =>
  rpc<Row>(event, 'admin_cost_report', { p_from: range.from, p_to: range.to, p_bucket: bucket, p_tz: tz, p_user: userId })

const toBudgetRow = (r: Row): AdminBudgetRow => {
  const budgetUsd = num(r.budget_usd)
  const planCostUsd = num(r.plan_cost_usd)
  return {
    id: String(r.user_id), email: str(r.email) ?? '', name: str(r.full_name), plan: String(r.plan), cycle: String(r.billing_cycle), status: String(r.status),
    modules: null,
    budgetUsd, planCostUsd, creditCostUsd: num(r.credit_cost_usd), trialCostUsd: num(r.trial_cost_usd), totalCostUsd: num(r.total_cost_usd),
    share: orNull(r.share), state: budgetState(planCostUsd, budgetUsd)
  }
}

/**
 * Says of each row sold in modules what it holds. The budget function only knows the `plan` column, which on such an
 * account is the largest size it holds and not what it pays for.
 */
async function withModules(event: H3Event | undefined, rows: AdminBudgetRow[]): Promise<AdminBudgetRow[]> {
  const held = await moduleRowsOf(event, rows.map(r => r.id))
  return held.size ? rows.map(r => ({ ...r, modules: moduleNames(held.get(r.id)).modules })) : rows
}

async function bills(event: H3Event | undefined, limit = 30): Promise<AdminCostBill[]> {
  const rows = await rpc<Row[]>(event, 'admin_cost_bills', { p_limit: limit })
  return rows.map((r) => {
    const billedUsd = num(r.billed_usd)
    const recordedUsd = num(r.recorded_usd)
    const { gap, flagged } = billGap(billedUsd, recordedUsd)
    return { provider: String(r.provider), from: String(r.from_at), to: String(r.to_at), billedUsd, recordedUsd, gapUsd: gap, flagged }
  })
}

/** The newest reading of each provider's account: what it has charged in total and what is left to spend. */
async function balances(event: H3Event | undefined): Promise<AdminProviderBalance[]> {
  const { data, error } = await useAdminSupabase(event).from('provider_bills').select('provider, taken_at, spent_usd, detail').order('taken_at', { ascending: false }).limit(20)
  if (error) throw new Error(`provider bills: ${error.message}`)
  const seen = new Set<string>()
  const out: AdminProviderBalance[] = []
  for (const r of data as Row[]) {
    const provider = String(r.provider)
    if (seen.has(provider)) continue
    seen.add(provider)
    const detail = (r.detail ?? {}) as Row
    const spentUsd = num(r.spent_usd)
    // Only a reading of this project's own keys can tell its spending apart from the rest of the account's.
    const ownOnly = detail.scope === 'key' || detail.scope === 'project'
    const otherUsd = ownOnly && typeof detail.accountSpent === 'number' ? Math.max(0, detail.accountSpent - spentUsd) : null
    const keys = (Array.isArray(detail.keys) ? detail.keys as Row[] : []).map(k => ({
      name: str(k.name) ?? 'Unnamed key', spentUsd: num(k.spentUsd), todayUsd: num(k.todayUsd), lastUsedAt: str(k.lastUsedAt), disabled: k.disabled === true
    }))
    out.push({ provider, takenAt: String(r.taken_at), spentUsd, balanceUsd: orNull(detail.balance), otherUsd, keys })
  }
  return out.sort((a, b) => a.provider.localeCompare(b.provider))
}

/**
 * OpenRouter's own figures for this project next to ours, for the UTC days of the period. Only a full day on both
 * sides can be compared: not today, not the day our records began, and not a day OpenRouter's figures have not been
 * read for yet. The models are added up over the days that can be compared.
 */
async function openRouterReport(event: H3Event | undefined, range: AdminRange): Promise<AdminOpenRouterReport> {
  const j = await rpc<Row>(event, 'admin_openrouter_days', { p_from: range.from, p_to: range.to })
  const readAt = str(j.read_at)
  const firstRecordedDay = str(j.first_recorded)
  const today = new Date().toISOString().slice(0, 10)
  const readDay = readAt ? new Date(readAt).toISOString().slice(0, 10) : null
  const cells = ((j.cells ?? []) as Row[]).map(c => ({
    day: String(c.day), model: String(c.model), billedUsd: orNull(c.billed), requests: num(c.requests), recordedUsd: num(c.recorded), calls: num(c.calls),
    tokensIn: num(c.tokens_in), tokensOut: num(c.tokens_out), tokensThinking: num(c.tokens_thinking)
  }))

  const days = new Map<string, AdminOpenRouterDay>()
  for (const c of cells) {
    const d: AdminOpenRouterDay = days.get(c.day) ?? { day: c.day, state: 'open', billedUsd: null, requests: 0, recordedUsd: 0, calls: 0 }
    if (c.billedUsd !== null) d.billedUsd = (d.billedUsd ?? 0) + c.billedUsd
    d.requests += c.requests
    d.recordedUsd += c.recordedUsd
    d.calls += c.calls
    days.set(c.day, d)
  }
  for (const d of days.values()) d.state = activityDayState({ day: d.day, today, readDay, firstRecordedDay, billedUsd: d.billedUsd, recordedUsd: d.recordedUsd })
  const compared = new Set([...days.values()].filter(d => d.state === 'match' || d.state === 'gap').map(d => d.day))

  const models = new Map<string, AdminOpenRouterModel>()
  for (const c of cells) {
    if (!compared.has(c.day)) continue
    const m: AdminOpenRouterModel = models.get(c.model) ?? { model: c.model, billedUsd: 0, requests: 0, recordedUsd: 0, calls: 0, gapUsd: 0, flagged: false, tokensIn: 0, tokensOut: 0, tokensThinking: 0 }
    m.billedUsd += c.billedUsd ?? 0
    m.requests += c.requests
    m.recordedUsd += c.recordedUsd
    m.calls += c.calls
    m.tokensIn += c.tokensIn
    m.tokensOut += c.tokensOut
    m.tokensThinking += c.tokensThinking
    models.set(c.model, m)
  }
  for (const m of models.values()) {
    const { gap, flagged } = billGap(m.billedUsd, m.recordedUsd)
    m.gapUsd = gap
    m.flagged = flagged
  }

  return {
    connected: !!useRuntimeConfig(event).openrouterManagementKey, readAt, firstRecordedDay,
    days: [...days.values()].sort((a, b) => b.day.localeCompare(a.day)), comparedDays: compared.size,
    models: [...models.values()].sort((a, b) => b.billedUsd - a.billedUsd || b.recordedUsd - a.recordedUsd)
  }
}

async function alerts(event: H3Event | undefined, limit = 20): Promise<AdminCostAlert[]> {
  const { data, error } = await useAdminSupabase(event).from('ai_cost_alerts').select('id, kind, account_id, period, detail, created_at').order('created_at', { ascending: false }).limit(limit)
  if (error) throw new Error(`cost alerts: ${error.message}`)
  return (data as Row[]).map((r) => {
    const detail = (r.detail ?? {}) as Record<string, unknown>
    const accountId = String(r.account_id)
    return {
      id: num(r.id), kind: String(r.kind) as AdminCostAlert['kind'], accountId: accountId === NO_ACCOUNT ? null : accountId,
      email: str(detail.email), period: String(r.period), detail, createdAt: String(r.created_at)
    }
  })
}
const NO_ACCOUNT = '00000000-0000-0000-0000-000000000000'

export async function getCostReport(event: H3Event, staff: Staff, q: z.output<typeof adminRangeQuery>): Promise<AdminCostReport> {
  const { range, previous, bucket, tz, compare } = resolveRange(q)
  const [cur, prev, kpis, billRows, balanceRows, openrouter, alertRows] = await Promise.all([
    costReport(event, range, bucket, tz),
    compare ? costReport(event, previous, bucket, tz) : null,
    staff.can('revenue.view') ? rpc<Row>(event, 'admin_kpis', { p_from: range.from, p_to: range.to, p_tz: tz }) : null,
    bills(event),
    balances(event),
    openRouterReport(event, range),
    alerts(event)
  ])
  return {
    range, previous, bucket, totals: toTotals(cur), previousTotals: prev ? toTotals(prev) : null,
    netRevenueCents: kpis
      ? netRevenueCents({ subscriptionCents: num(kpis.subscription_cents), creditsCents: num(kpis.credits_cents), refundsCents: num(kpis.refunds_cents) })
      : null,
    sections: toSections(cur), features: toFeatures(cur),
    steps: ((cur.steps ?? []) as Row[]).map(s => ({ section: String(s.section) as UsageSection, step: String(s.step), costUsd: num(s.cost), calls: num(s.calls) })),
    engines: ((cur.engines ?? []) as Row[]).map(e => ({ engine: String(e.engine), costUsd: num(e.cost), calls: num(e.calls), failedCalls: num(e.failed_calls), scans: num(e.scans) })),
    models: ((cur.models ?? []) as Row[]).map(m => ({
      provider: String(m.provider), model: String(m.model), costUsd: num(m.cost), calls: num(m.calls), tokensIn: num(m.tokens_in), tokensOut: num(m.tokens_out)
    })),
    series: ((cur.series ?? []) as Row[]).map(s => ({ bucket: String(s.bucket), seo: num(s.seo), geo: num(s.geo), content: num(s.content), internal: num(s.internal) })),
    bills: billRows, balances: balanceRows, openrouter, alerts: alertRows
  }
}

// ---------- The cost check (COST_SHARE) ----------

/** The content jobs, with the feature their calls are recorded under and the model they run on now. */
type ContentUnit = Exclude<keyof UnitCosts, 'scanFull' | 'scanLite'>
const CONTENT_UNITS: Record<ContentUnit, { feature: UsageFeature; model: string }> = {
  article: { feature: 'article', model: MODELS.articleWriter },
  picture: { feature: 'picture', model: MODELS.articleImage },
  topics: { feature: 'topics', model: MODELS.articlePlanner },
  profile: { feature: 'profile', model: MODELS.articlePlanner },
  reviewReply: { feature: 'review_reply', model: MODELS.helper },
  social: { feature: 'social', model: MODELS.articleWriter },
  // Not a model: what X charges for a post with a link in it (recorded by sendPost in server/services/social/posts.service.ts).
  xPost: { feature: 'x_post', model: 'post-with-link' }
}

const measuredUnit = (costs: number[]): AdminUnitCost | null => costs.length
  ? { typical: costs.reduce((a, b) => a + b, 0) / costs.length, worst: Math.max(...costs), jobs: costs.length, source: 'measured' }
  : null
const plannedUnit = (usd: number): AdminUnitCost => ({ typical: usd, worst: usd, jobs: 0, source: 'planned' })

/**
 * What one job really costs: the average and the dearest of the last 90 days. With nothing measured, the planning
 * figure stands in.
 *
 * A full scan is measured per plan, because its AI check is as big as the plan allows (see AI_SCAN_LIMITS): from the
 * total kept on each finished scan, grouped by the plan written on its report. Only scans whose AI assistants really
 * answered count, so a scan that skipped them does not make a plan look cheaper than it is. Scans made before the
 * size followed the plan asked every assistant 20 questions, so they count as the biggest size.
 * A quick refresh comes from the call records; those from before the records began use the scan's own total.
 *
 * The content jobs (an article's text, one picture, a set of topic ideas, a website reading, a review reply) come
 * from the call records too, but only jobs that ran on the model in use now (see admin_content_unit_costs): after a
 * change of model the older, cheaper or dearer jobs would otherwise decide whether a plan holds.
 */
async function unitCosts(event: H3Event | undefined): Promise<AdminUnitCosts> {
  const today = new Date().toISOString().slice(0, 10)
  const since = addDays(today, -89)
  const models = Object.fromEntries(Object.values(CONTENT_UNITS).map(u => [u.feature, u.model]))
  const [report, scans, content] = await Promise.all([
    costReport(event, { from: since, to: today }, 'month', 'UTC'),
    useAdminSupabase(event).from('scans').select('level, cost_usd, size:report->aiLimits->>plan, answers:report->visibility->>totalAnswers')
      .eq('status', 'done').gt('cost_usd', 0).in('level', ['full', 'lite']).gte('created_at', `${since}T00:00:00Z`).limit(5000),
    // If this cannot be read the planning figures stand in, so the rest of the page still loads.
    rpc<Row[]>(event, 'admin_content_unit_costs', { p_since: `${since}T00:00:00Z`, p_models: models })
      .catch((err) => { console.error('[costs] content unit costs', (err as Error).message); return [] as Row[] })
  ])
  if (scans.error) throw new Error(`scan costs: ${scans.error.message}`)
  const rows = (scans.data ?? []) as unknown as { level: string; cost_usd: number; size: string | null; answers: string | null }[]

  const lite = toFeatures(report).find(x => x.feature === 'scan_lite')
  const scanLite: AdminUnitCost = lite && lite.units > 0 && lite.avgUnitUsd !== null
    ? { typical: lite.avgUnitUsd, worst: lite.maxUnitUsd ?? lite.avgUnitUsd, jobs: lite.units, source: 'measured' }
    : measuredUnit(rows.filter(s => s.level === 'lite').map(s => num(s.cost_usd))) ?? plannedUnit(PLANNED_UNIT_COSTS.scanLite)

  const contentUnit = (key: ContentUnit): AdminUnitCost => {
    const r = content.find(x => x.feature === CONTENT_UNITS[key].feature)
    return r && num(r.jobs) > 0
      ? { typical: num(r.avg_cost), worst: num(r.max_cost), jobs: num(r.jobs), source: 'measured' }
      : plannedUnit(PLANNED_UNIT_COSTS[key])
  }
  const full = rows.filter(s => s.level === 'full' && num(s.answers) > 0)
  const fullOn = (plan: PlanId): AdminUnitCost =>
    measuredUnit(full.filter(s => (isPlanId(s.size) ? s.size : 'agency') === plan).map(s => num(s.cost_usd))) ?? plannedUnit(PLANNED_UNIT_COSTS.scanFull[plan])

  return {
    scanFull: { starter: fullOn('starter'), growth: fullOn('growth'), agency: fullOn('agency') },
    scanLite, article: contentUnit('article'), picture: contentUnit('picture'),
    topics: contentUnit('topics'), profile: contentUnit('profile'), reviewReply: contentUnit('reviewReply'),
    social: contentUnit('social'), xPost: contentUnit('xPost')
  }
}

export async function getCostMonth(event: H3Event, month = budgetMonth()): Promise<AdminCostMonth> {
  const [s, units] = await Promise.all([
    rpc<Row>(event, 'admin_cost_budget_summary', { ...budgetArgs(event, month), p_watch: BUDGET_WATCH_AT }),
    unitCosts(event)
  ])
  const pick = (which: 'typical' | 'worst'): UnitCosts => ({
    scanFull: { starter: units.scanFull.starter[which], growth: units.scanFull.growth[which], agency: units.scanFull.agency[which] },
    scanLite: units.scanLite[which], article: units.article[which], picture: units.picture[which],
    topics: units.topics[which], profile: units.profile[which], reviewReply: units.reviewReply[which],
    social: units.social[which], xPost: units.xPost[which]
  })
  const real = (s.plans ?? []) as Row[]
  // Missing until the `module_stats` migration is on the database: nobody is counted as sold in modules until then.
  const sold = (s.modules ?? {}) as Row
  return {
    month, share: COST_SHARE, watchAt: BUDGET_WATCH_AT,
    summary: {
      paying: num(s.paying), over: num(s.over), watch: num(s.watch), budgetUsd: num(s.budget), planCostUsd: num(s.plan_cost),
      creditCostUsd: num(s.credit_cost), trialCostUsd: num(s.trial_cost), trialAccounts: num(s.trial_accounts), unpaidCostUsd: num(s.unpaid_cost)
    },
    unitCosts: units,
    plans: planCheck(pick('typical'), pick('worst')).map((p) => {
      const r = real.find(x => x.plan === p.plan && x.cycle === p.cycle)
      return { ...p, paying: num(r?.paying), avgCostUsd: r ? orNull(r.avg_cost) : null, maxCostUsd: r ? orNull(r.max_cost) : null, over: num(r?.over) }
    }),
    modules: modulePlanCheck(pick('typical'), pick('worst')),
    moduleAccounts: {
      paying: num(sold.paying), budgetUsd: num(sold.budget), avgCostUsd: num(sold.paying) ? orNull(sold.avg_cost) : null,
      maxCostUsd: num(sold.paying) ? orNull(sold.max_cost) : null, over: num(sold.over)
    }
  }
}

export async function listCostAccounts(event: H3Event, q: z.output<typeof adminCostAccountsQuery>): Promise<AdminPage<AdminBudgetRow>> {
  const rows = await rpc<Row[]>(event, 'admin_cost_accounts', {
    ...budgetArgs(event, q.month ?? budgetMonth()), p_watch: BUDGET_WATCH_AT, p_search: q.q ?? null, p_state: q.state ?? null,
    p_limit: q.pageSize, p_offset: (q.page - 1) * q.pageSize
  })
  return { rows: await withModules(event, rows.map(toBudgetRow)), total: num(rows[0]?.total), page: q.page, pageSize: q.pageSize }
}

/** The cost check in one line, for the Overview. */
export async function costCheck(event: H3Event): Promise<NonNullable<AdminOverview['costCheck']>> {
  const month = budgetMonth()
  const s = await rpc<Row>(event, 'admin_cost_budget_summary', { ...budgetArgs(event, month), p_watch: BUDGET_WATCH_AT })
  return { month, paying: num(s.paying), over: num(s.over), watch: num(s.watch) }
}

const firstOfMonth = (month: string, back: number) => {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m - 1 - back, 1)).toISOString().slice(0, 10)
}
const lastOfMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

/** One customer against their budget this month, what the money went on, and the six months before. */
export async function getCustomerCost(event: H3Event, id: string): Promise<AdminCustomerCost> {
  const month = budgetMonth()
  const budgetFor = async (m: string) => (await rpc<Row[]>(event, 'admin_cost_budget_rows', { ...budgetArgs(event, m), p_user: id }))[0]
  const [row, report, ...earlier] = await Promise.all([
    budgetFor(month),
    costReport(event, { from: month, to: lastOfMonth(month) }, 'month', 'UTC', id),
    ...[6, 5, 4, 3, 2, 1].map(back => budgetFor(firstOfMonth(month, back)))
  ])
  return {
    month, budget: row ? (await withModules(event, [toBudgetRow(row)]))[0]! : null, sections: toSections(report), features: toFeatures(report), failedCostUsd: num(report.failed_cost),
    history: earlier.map((r, i) => ({
      month: firstOfMonth(month, 6 - i), planCostUsd: num(r?.plan_cost_usd), totalCostUsd: num(r?.total_cost_usd), budgetUsd: num(r?.budget_usd)
    }))
  }
}

// ---------- Export ----------

const csv = (lines: (string | number | null)[][]) => `\uFEFF${lines.map(l => l.map(csvCell).join(',')).join('\r\n')}\r\n`

/** Every account of a month with its budget and spend. */
export async function exportCostAccountsCsv(event: H3Event, month = budgetMonth()): Promise<string> {
  const lines: (string | number | null)[][] = [['Month', 'Customer', 'Email', 'Plan', 'Billing', 'Status', 'Budget (USD)', 'Plan cost (USD)', 'Share of budget (%)', 'Credit cost (USD)', 'Trial cost (USD)', 'Total cost (USD)', 'State', 'Customer ID']]
  for (let offset = 0; offset < 20_000; offset += 1000) {
    const rows = await rpc<Row[]>(event, 'admin_cost_accounts', { ...budgetArgs(event, month), p_watch: BUDGET_WATCH_AT, p_limit: 1000, p_offset: offset })
    for (const r of await withModules(event, rows.map(toBudgetRow))) {
      lines.push([
        // An account sold in modules has its modules in the Plan column: the budget beside it is worked out from them.
        month.slice(0, 7), r.name, r.email, r.modules ?? (isPlanId(r.plan) ? PLANS[r.plan].name : r.plan), r.cycle, r.status, r.budgetUsd.toFixed(2), r.planCostUsd.toFixed(4),
        r.share === null ? null : (r.share * 100).toFixed(1), r.creditCostUsd.toFixed(4), r.trialCostUsd.toFixed(4), r.totalCostUsd.toFixed(4), r.state, r.id
      ])
    }
    if (rows.length < 1000) break
  }
  return csv(lines)
}

/** The period day by day (or week, or month), split by section, followed by the split by feature. */
export async function exportCostDaysCsv(event: H3Event, q: z.output<typeof adminRangeQuery>): Promise<string> {
  const { range, bucket, tz } = resolveRange(q)
  const r = await costReport(event, range, bucket, tz)
  const lines: (string | number | null)[][] = [[`From (${bucket})`, 'SEO (USD)', 'GEO (USD)', 'Content (USD)', 'Internal (USD)', 'Total (USD)']]
  for (const s of (r.series ?? []) as Row[]) {
    const parts = [num(s.seo), num(s.geo), num(s.content), num(s.internal)]
    lines.push([String(s.bucket), ...parts.map(p => p.toFixed(4)), parts.reduce((a, b) => a + b, 0).toFixed(4)])
  }
  lines.push([], ['Feature', 'Cost (USD)', 'Calls', 'Spent on failed calls (USD)', 'Jobs', 'Average per job (USD)', 'Dearest job (USD)'])
  for (const f of toFeatures(r)) {
    lines.push([usageFeatureLabel(f.feature), f.costUsd.toFixed(4), f.calls, f.failedCostUsd.toFixed(4), f.units, f.avgUnitUsd?.toFixed(4) ?? null, f.maxUnitUsd?.toFixed(4) ?? null])
  }
  return csv(lines)
}

// ---------- The daily job ----------

interface BillReading { provider: string; spentUsd: number; detail: Record<string, unknown> }

// A management key belongs to one OpenRouter project and cannot run AI models. It reads that project's keys and
// its spending per day and model. Both requests are free.
async function openRouterManage<T>(key: string, path: string): Promise<T> {
  const res = await fetch(`https://openrouter.ai/api/v1/${path}`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`${path.split('?')[0]}: HTTP ${res.status}`)
  const data = (await res.json() as { data?: T }).data
  if (!Array.isArray(data)) throw new Error(`${path.split('?')[0]}: no list in the answer`)
  return data
}

/** Every API key of the project, by name, with what it has spent. Turned-off keys are included: their spending still counts. */
async function openRouterKeys(key: string): Promise<AdminProviderKey[]> {
  type KeyRow = { name?: string; usage?: number; usage_daily?: number; last_used_at?: string | null; disabled?: boolean }
  const out: AdminProviderKey[] = []
  for (let offset = 0; offset < 2000; offset += 100) {
    const page = await openRouterManage<KeyRow[]>(key, `keys?include_disabled=true&offset=${offset}`)
    for (const k of page) {
      out.push({ name: String(k.name || 'Unnamed key').slice(0, 80), spentUsd: num(k.usage), todayUsd: num(k.usage_daily), lastUsedAt: str(k.last_used_at), disabled: k.disabled === true })
    }
    if (page.length < 100) break
  }
  return out
}

/**
 * Saves OpenRouter's own figures for the project: every finished UTC day of the last 30, per model and per company
 * that ran it. A finished day does not change, so reading it again writes the same row. Returns how many rows were read.
 */
async function readOpenRouterActivity(): Promise<number> {
  const key = useRuntimeConfig().openrouterManagementKey
  if (!key) return 0
  type ActivityRow = {
    date?: string; model?: string; model_permaslug?: string; endpoint_id?: string; provider_name?: string
    usage?: number; requests?: number; prompt_tokens?: number; completion_tokens?: number; reasoning_tokens?: number
  }
  const readAt = new Date().toISOString()
  const rows = new Map<string, Row>()
  for (const a of await openRouterManage<ActivityRow[]>(key, 'activity')) {
    const day = String(a.date ?? '').slice(0, 10)
    if (!isDay(day) || !a.model) continue
    const row = {
      day, model: a.model, model_permaslug: a.model_permaslug ?? a.model, endpoint_id: a.endpoint_id ?? '', provider_name: a.provider_name ?? '',
      requests: Math.round(num(a.requests)), tokens_in: Math.round(num(a.prompt_tokens)), tokens_out: Math.round(num(a.completion_tokens)),
      tokens_thinking: Math.round(num(a.reasoning_tokens)), cost_usd: num(a.usage), read_at: readAt
    }
    rows.set(`${row.day}/${row.model_permaslug}/${row.endpoint_id}`, row)
  }
  const list = [...rows.values()]
  for (let i = 0; i < list.length; i += 500) {
    const { error } = await useAdminSupabase().from('openrouter_activity').upsert(list.slice(i, i + 500), { onConflict: 'day,model_permaslug,endpoint_id' })
    if (error) throw new Error(error.message)
  }
  return list.length
}

/** Asks each provider what it has charged us in total. Both requests are free. A provider that cannot be read is skipped. */
async function readBills(): Promise<BillReading[]> {
  const config = useRuntimeConfig()
  const out: BillReading[] = []
  const tryRead = async (provider: string, read: () => Promise<BillReading | null>) => {
    try {
      const reading = await read()
      if (reading) out.push(reading)
    } catch (err) {
      console.warn(`[usage] ${provider} bill could not be read:`, (err as Error).message)
    }
  }
  await tryRead('openrouter', async () => {
    if (!config.openrouterApiKey) return null
    const ask = async <T>(path: string) => {
      const res = await fetch(`https://openrouter.ai/api/v1/${path}`, { headers: { authorization: `Bearer ${config.openrouterApiKey}` }, signal: AbortSignal.timeout(20_000) })
      if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
      return (await res.json() as { data?: T }).data
    }
    // OpenRouter counts spending per API key, and this project has keys of its own. So the bill we check against is
    // what this project's keys have spent: another project on the same OpenRouter account can never look like
    // spending we failed to record. With a management key that is every key of the project (so a second key, say
    // one for the live site and one for testing, is counted too); without one, the key this server runs on.
    // The credit left is the whole account's, which every project draws on.
    const [keys, key, account] = await Promise.all([
      config.openrouterManagementKey ? openRouterKeys(config.openrouterManagementKey) : null,
      config.openrouterManagementKey ? null : ask<{ usage?: number }>('key'),
      ask<{ total_credits?: number; total_usage?: number }>('credits').catch(() => undefined)
    ])
    const spentUsd = keys ? keys.reduce((sum, k) => sum + k.spentUsd, 0) : key?.usage
    if (typeof spentUsd !== 'number') throw new Error('no usage in the answer')
    const credits = typeof account?.total_credits === 'number' ? account.total_credits : null
    const accountSpent = typeof account?.total_usage === 'number' ? account.total_usage : null
    return {
      provider: 'openrouter', spentUsd,
      detail: {
        scope: keys ? 'project' : 'key', credits, accountSpent, balance: credits === null || accountSpent === null ? null : credits - accountSpent,
        ...(keys ? { keys } : {})
      }
    }
  })
  await tryRead('dataforseo', async () => {
    const { login, password } = config.dataforseo
    if (!login || !password) return null
    const res = await fetch('https://api.dataforseo.com/v3/appendix/user_data', {
      headers: { authorization: `Basic ${Buffer.from(`${login}:${password}`).toString('base64')}` }, signal: AbortSignal.timeout(20_000)
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const money = (await res.json() as { tasks?: { result?: { money?: { total?: number; balance?: number } }[] }[] }).tasks?.[0]?.result?.[0]?.money
    if (typeof money?.total !== 'number' || typeof money.balance !== 'number') throw new Error('no balance in the answer')
    return { provider: 'dataforseo', spentUsd: money.total - money.balance, detail: { credits: money.total, balance: money.balance } }
  })
  return out
}

type NewAlert = { kind: AdminCostAlert['kind']; account_id: string; period: string; detail: Record<string, unknown> }

/** Saves the alerts that were not raised before and returns only those. */
async function raise(found: NewAlert[]): Promise<NewAlert[]> {
  if (!found.length) return []
  const { data, error } = await useAdminSupabase().from('ai_cost_alerts')
    .upsert(found, { onConflict: 'kind,account_id,period', ignoreDuplicates: true }).select('kind, account_id, period, detail')
  if (error) throw new Error(`save alerts: ${error.message}`)
  return (data ?? []) as NewAlert[]
}

async function emailSuperAdmins(fresh: NewAlert[]): Promise<number> {
  const { data, error } = await useAdminSupabase().from('staff_accounts').select('email').eq('role', 'super_admin').eq('status', 'active')
  if (error) throw new Error(`load super admins: ${error.message}`)
  const to = [...new Set((data ?? []).map(s => String(s.email)).filter(Boolean))]
  if (!to.length) return 0
  const order: AdminCostAlert['kind'][] = ['over_budget', 'bill_gap', 'spike', 'watch']
  const lines = [...fresh].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).map(costAlertText)
  const link = jobSiteUrl() ? `${jobSiteUrl()}/admin/costs` : null
  const over = fresh.filter(a => a.kind === 'over_budget').length
  const subject = over ? `AI cost alert: ${over} customer${over === 1 ? '' : 's'} over budget` : `AI cost alert: ${fresh.length} thing${fresh.length === 1 ? '' : 's'} to look at`
  const note = 'Nobody was blocked: customers keep working as normal. This is for you to decide what to do.'
  for (const address of to) {
    await sendEmail(undefined, {
      to: address, subject,
      text: `${lines.map(l => `- ${l}`).join('\n')}\n\n${note}${link ? `\n\nOpen the Costs page: ${link}` : ''}`,
      html: `<ul>${lines.map(l => `<li>${escapeHtml(l)}</li>`).join('')}</ul><p>${escapeHtml(note)}</p>${link ? `<p><a href="${escapeHtml(link)}">Open the Costs page</a></p>` : ''}`
    })
  }
  return to.length
}

/**
 * Once a day: adds the finished days up and deletes call-by-call rows older than 90 days, reads the providers' bills,
 * checks every paying customer against the budget, looks for a jump in spending and for a gap between a bill and our
 * records, and emails the super admins only when something is new.
 */
export async function runUsageDaily(): Promise<Record<string, unknown>> {
  const db = useAdminSupabase()
  await flushUsage()
  const rolled = await rpc<Row>(undefined, 'admin_usage_rollup')

  const readings = await readBills()
  if (readings.length) {
    const { error } = await db.from('provider_bills').insert(readings.map(r => ({ provider: r.provider, spent_usd: r.spentUsd, detail: r.detail })))
    if (error) console.warn('[usage] save bills', error.message)
  }
  let activityRows = 0
  try {
    activityRows = await readOpenRouterActivity()
  } catch (err) {
    console.warn('[usage] OpenRouter daily figures could not be read:', (err as Error).message)
  }

  const found: NewAlert[] = []
  const today = new Date().toISOString().slice(0, 10)
  const yesterday = addDays(today, -1)

  // The month that has just had a day added, and the new month on its first day.
  for (const month of [...new Set([budgetMonth(new Date(`${yesterday}T00:00:00Z`)), budgetMonth()])]) {
    for (const state of ['over', 'watch'] as const) {
      const rows = await rpc<Row[]>(undefined, 'admin_cost_accounts', { ...budgetArgs(undefined, month), p_watch: BUDGET_WATCH_AT, p_state: state, p_limit: 1000 })
      for (const r of await withModules(undefined, rows.map(toBudgetRow))) {
        found.push({
          kind: state === 'over' ? 'over_budget' : 'watch', account_id: r.id, period: month.slice(0, 7),
          // An account sold in modules is named by its modules: its budget is worked out from them, not from a plan.
          detail: { email: r.email, plan: r.modules ?? r.plan, cycle: r.cycle, budgetUsd: r.budgetUsd, costUsd: r.planCostUsd, share: r.share }
        })
      }
    }
  }

  const week = await costReport(undefined, { from: addDays(yesterday, -7), to: yesterday }, 'day', 'UTC')
  const perDay = ((week.series ?? []) as Row[]).map(s => num(s.seo) + num(s.geo) + num(s.content) + num(s.internal))
  const last = perDay.at(-1) ?? 0
  const earlier = perDay.slice(0, -1)
  if (isCostSpike(last, earlier)) {
    found.push({ kind: 'spike', account_id: NO_ACCOUNT, period: yesterday, detail: { costUsd: last, usualUsd: earlier.reduce((a, b) => a + b, 0) / earlier.length } })
  }

  const newest = new Map<string, AdminCostBill>()
  for (const b of await bills(undefined, 10)) if (!newest.has(b.provider)) newest.set(b.provider, b)
  for (const b of newest.values()) {
    if (!b.flagged) continue
    found.push({ kind: 'bill_gap', account_id: NO_ACCOUNT, period: `${b.provider}:${b.to.slice(0, 10)}`, detail: { provider: b.provider, from: b.from, to: b.to, billedUsd: b.billedUsd, recordedUsd: b.recordedUsd } })
  }

  const fresh = await raise(found)
  let emailed = 0
  if (fresh.length) {
    try { emailed = await emailSuperAdmins(fresh) } catch (err) { console.warn('[usage] alert email', (err as Error).message) }
  }

  // Security log: drop old noise (info) and old reviewed rows so the table stays readable.
  let securityPruned = 0
  try {
    const infoBefore = new Date(Date.now() - 30 * 86400_000).toISOString()
    const reviewedBefore = new Date(Date.now() - 180 * 86400_000).toISOString()
    const { data: infoGone, error: infoError } = await db.from('security_events').delete().eq('severity', 'info').lt('created_at', infoBefore).select('id')
    if (infoError) console.warn('[usage] prune security info', infoError.message)
    else securityPruned += infoGone?.length ?? 0
    const { data: reviewedGone, error: reviewedError } = await db.from('security_events').delete().not('reviewed_at', 'is', null).lt('created_at', reviewedBefore).select('id')
    if (reviewedError) console.warn('[usage] prune security reviewed', reviewedError.message)
    else securityPruned += reviewedGone?.length ?? 0
  } catch (err) {
    console.warn('[usage] prune security', (err as Error).message)
  }

  return { rolled, bills: readings.length, activityRows, alerts: found.length, newAlerts: fresh.length, emailed, securityPruned }
}
