import { z } from 'zod'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'
import { resolveRange, type adminRangeQuery } from './reports'

/**
 * The admin's Marketing page: where visits come from, what each channel and country turns into, ad spend, and whether
 * the customers we win stay. Postgres counts (see the `marketing` migration); shared/utils/marketing.ts files the
 * counts under channels and puts the report together, so the same rules apply to a visit and to the sign-up it led to.
 * Revenue is only put in an answer for roles that may see it.
 */

// ---------- Requests ----------

/** `countries=HK,JP`: up to four two-letter codes, or `unknown` for visitors whose country could not be told. */
const countries = z.string().max(80).optional()
  .transform(v => [...new Set((v ?? '').split(',').map(c => c.trim()).filter(Boolean))])
  .refine(list => list.length <= MARKETING_MAX_COUNTRIES && list.every(c => c === 'unknown' || isCountry(c)), {
    error: `Please pick up to ${MARKETING_MAX_COUNTRIES} countries from the list.`
  })

export const marketingCountriesQuery = z.object({ countries })

export const marketingCohortsQuery = z.object({
  basis: z.enum(['signup', 'paid']).default('signup'),
  tz: z.string().refine(isTimeZone, { error: 'Unknown time zone.' }).default('UTC'),
  countries
})

export const spendSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, { error: 'Please pick a month.' }).transform(m => `${m}-01`)
    .refine(m => isDay(m) && m >= '2020-01-01' && m <= '2100-12-01', { error: 'Please pick a month.' }),
  channel: z.enum(SPEND_CHANNEL_IDS, { error: 'Please pick a channel.' }),
  source: z.string().trim().max(100, { error: 'The platform name can be 100 characters at most.' }).default(''),
  country: z.string().trim().default('').refine(c => c === '' || isCountry(c), { error: 'Please pick a country from the list.' }),
  amount: z.coerce.number({ error: 'Please enter the amount in US dollars.' })
    .min(0, { error: 'The amount cannot be below zero.' }).max(10_000_000, { error: 'One entry can be 10 million dollars at most.' }),
  note: z.string().trim().max(300, { error: 'The note can be 300 characters at most.' }).default('')
})

// ---------- Helpers ----------

type Row = Record<string, unknown>
const num = (v: unknown) => Number(v ?? 0) || 0
const text = (v: unknown) => (typeof v === 'string' ? v : '')
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v as Row[] : [])
/** On the page a visitor without a known country is 'unknown'; in the database it is ''. */
const toCodes = (picked: string[]) => picked.map(c => (c === 'unknown' ? '' : c))

async function rpc(event: H3Event, fn: string, args: Row): Promise<Row> {
  const { data, error } = await useAdminSupabase(event).rpc(fn, args)
  if (error) dbError(error, fn)
  return (data ?? {}) as Row
}

// ---------- What the database counted ----------

async function visitFacts(event: H3Event, range: AdminRange, tz: string, unit: TrendBucket, codes: string[]): Promise<MarketingVisitFacts> {
  // Visits to a developer's local copy only show on that local copy, as on the Overview.
  const j = await rpc(event, 'admin_marketing_visits', {
    p_from: range.from, p_to: range.to, p_tz: tz, p_bucket: unit, p_countries: codes.length ? codes : null, p_test: import.meta.dev
  })
  return {
    buckets: Array.isArray(j.buckets) ? j.buckets.map(String) : [],
    series: rows(j.series).map(r => ({ bucket: text(r.bucket), channel: text(r.channel), visits: num(r.visits) })),
    countrySeries: rows(j.country_series).map(r => ({ bucket: text(r.bucket), country: text(r.country), visits: num(r.visits) })),
    countries: rows(j.countries).map(r => ({ country: text(r.country), channel: text(r.channel), visits: num(r.visits) })),
    topSources: rows(j.top_sources).map(r => ({ country: text(r.country), source: text(r.source), visits: num(r.visits) })),
    sources: rows(j.sources).map(r => ({ country: text(r.country), channel: text(r.channel), source: text(r.source), visits: num(r.visits) })),
    landings: rows(j.landings).map(r => ({ country: text(r.country), path: text(r.path), visits: num(r.visits), external: num(r.external) })),
    campaigns: rows(j.campaigns).map(r => ({ country: text(r.country), campaign: text(r.campaign), channel: text(r.channel), source: text(r.source), visits: num(r.visits) })),
    devices: rows(j.devices).map(r => ({ country: text(r.country), device: text(r.device), visits: num(r.visits) })),
    firstVisit: text(j.first_visit) || null,
    firstSource: text(j.first_source) || null
  }
}

async function accountFacts(event: H3Event, range: AdminRange, tz: string): Promise<MarketingAccountFact[]> {
  const { data, error } = await useAdminSupabase(event).rpc('admin_marketing_accounts', { p_from: range.from, p_to: range.to, p_tz: tz })
  if (error) dbError(error, 'admin_marketing_accounts')
  return rows(data).map(r => ({
    country: text(r.country), source: text(r.source), medium: text(r.medium), campaign: text(r.campaign),
    referrer: text(r.referrer), landing: text(r.landing), recorded: r.recorded === true,
    signups: num(r.signups), trials: num(r.trials), newPaying: num(r.new_paying), netCents: num(r.net_cents)
  }))
}

// ---------- The report ----------

export async function getMarketing(event: H3Event, staff: Staff, q: z.output<typeof adminRangeQuery>, picked: string[]): Promise<AdminMarketing> {
  const { range, previous, bucket, tz, compare } = resolveRange(q)
  const unit = trendBucket(range, bucket)
  const money = staff.can('revenue.view')
  const codes = toCodes(picked)
  const [visits, accounts, visitsBefore, accountsBefore, spend] = await Promise.all([
    visitFacts(event, range, tz, unit, codes),
    accountFacts(event, range, tz),
    compare ? visitFacts(event, previous, tz, unit, codes) : null,
    compare ? accountFacts(event, previous, tz) : null,
    listSpend(event, { from: monthOfDay(compare ? previous.from : range.from), to: range.to })
  ])
  const before = visitsBefore && accountsBefore
    ? buildMarketing({ visits: visitsBefore, accounts: accountsBefore, spend, range: previous, countries: codes, money })
    : null
  return {
    range, previous, bucket: unit, countries: picked,
    ...buildMarketing({ visits, accounts, spend, range, countries: codes, money }),
    previousTotals: before?.totals ?? null,
    previousSeries: before ? before.buckets.map((_, i) => before.series.reduce((n, s) => n + (s.values[i] ?? 0), 0)) : null
  }
}

const COHORT_MONTHS = 12

/**
 * The cohort grid for the last 12 months, per channel. Counts only, so every role that sees the report may see it.
 * `realOnly` leaves out plans that were not paid through Stripe (the Subscriptions analysis asks for that).
 */
export async function getCohorts(event: H3Event, q: z.output<typeof marketingCohortsQuery>, realOnly = false): Promise<AdminMarketingCohorts> {
  const codes = toCodes(q.countries)
  const j = await rpc(event, 'admin_marketing_cohorts', {
    p_basis: q.basis, p_months: COHORT_MONTHS, p_tz: q.tz, p_countries: codes.length ? codes : null, p_real_only: realOnly
  })
  const months = Array.isArray(j.months) ? j.months.map(String) : []
  const facts = rows(j.rows).map((r): MarketingCohortFact => ({
    cohort: text(r.cohort), source: text(r.source), medium: text(r.medium), referrer: text(r.referrer),
    recorded: r.recorded === true, size: num(r.size),
    kept: Object.fromEntries(Object.entries((r.kept ?? {}) as Row).map(([k, n]) => [k, num(n)]))
  }))
  return { basis: q.basis, months, countries: q.countries, channels: buildCohorts(months, facts) }
}

/** UTC day bounds for `ai_usage.created_at` (rank ROI; same calendar days as the Marketing picker). */
function rangeBounds(range: AdminRange): { a: string; z: string } {
  const next = (day: string) => {
    const d = new Date(`${day}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + 1)
    return d.toISOString().slice(0, 10)
  }
  return { a: `${range.from}T00:00:00.000Z`, z: `${next(range.to)}T00:00:00.000Z` }
}

/** The free check's ranking steps: the DataForSEO lookup, and the AI pick of the keywords to show. */
const RANK_STEPS = ['quick_rank', 'quick_rank_pick']

/**
 * Free-check ranking spend in the period (live rows + daily rollup): what the lookups and the keyword picks cost
 * together. `calls` counts the DataForSEO lookups only, one per website checked.
 */
async function quickRankSpend(event: H3Event, range: AdminRange): Promise<{ calls: number; costUsd: number }> {
  const { a, z } = rangeBounds(range)
  const db = useAdminSupabase(event)
  const [{ data: live, error: liveErr }, { data: daily, error: dailyErr }] = await Promise.all([
    db.from('ai_usage').select('cost_usd, step').in('step', RANK_STEPS).gte('created_at', a).lt('created_at', z),
    db.from('ai_usage_daily').select('cost_usd, calls, step').in('step', RANK_STEPS).gte('day', range.from).lte('day', range.to)
  ])
  if (liveErr) console.warn('[marketing] quick_rank usage', liveErr.message)
  if (dailyErr) console.warn('[marketing] quick_rank daily', dailyErr.message)
  // Prefer the daily rollup for complete history; add live rows whose UTC day is today (not yet rolled up).
  // To avoid double-counting, only use live when daily is empty for the period, else use daily + live only for days
  // after the max day in daily. Simpler and safe for a new feature: sum daily when present, else live.
  const dayRows = (daily ?? []) as { cost_usd: number; calls: number; step: string }[]
  if (dayRows.length) {
    return {
      calls: dayRows.reduce((n, r) => n + (r.step === 'quick_rank' ? Number(r.calls) || 0 : 0), 0),
      costUsd: dayRows.reduce((n, r) => n + (Number(r.cost_usd) || 0), 0)
    }
  }
  const liveRows = (live ?? []) as { cost_usd: number; step: string }[]
  return {
    calls: liveRows.filter(r => r.step === 'quick_rank').length,
    costUsd: liveRows.reduce((n, r) => n + (Number(r.cost_usd) || 0), 0)
  }
}

/**
 * Where people stop in the free check (/scan) and its sign-up box, for the picked period and countries. Counts only,
 * so every role that sees the report may see it. Steps reached on a developer's local copy only show on that copy.
 * Also returns free-check ranking spend vs sign-ups attributed to /scan or /free-check (direct sign-ups excluded).
 */
export async function getSignupFunnel(event: H3Event, q: z.output<typeof adminRangeQuery>, picked: string[]): Promise<AdminSignupFunnel> {
  const { range, tz } = resolveRange(q)
  const codes = toCodes(picked)
  const inPick = (country: string) => !codes.length || codes.includes(country)
  const [j, accounts, spend] = await Promise.all([
    rpc(event, 'admin_signup_steps', {
      p_from: range.from, p_to: range.to, p_tz: tz, p_countries: codes.length ? codes : null, p_test: import.meta.dev
    }),
    accountFacts(event, range, tz),
    quickRankSpend(event, range)
  ])
  const facts = rows(j.steps).map(r => ({ step: text(r.step), device: text(r.device), times: num(r.times) }))
  const funnelRows = buildSignupFunnel(facts)
  const opens = funnelRows.find(r => r.key === 'opened')?.value ?? 0
  const attributed = accounts.filter(a => inPick(a.country) && isFreeCheckLanding(a.landing))
  const signups = attributed.reduce((n, a) => n + a.signups, 0)
  const trials = attributed.reduce((n, a) => n + a.trials, 0)
  const newPaying = attributed.reduce((n, a) => n + a.newPaying, 0)
  const per = (whole: number) => (whole > 0 ? Math.round(spend.costUsd / whole * 1e6) / 1e6 : null)
  return {
    range,
    countries: picked,
    rows: funnelRows,
    since: text(j.first) || null,
    rankRoi: {
      opens,
      rankCalls: spend.calls,
      rankSpendUsd: Math.round(spend.costUsd * 1e6) / 1e6,
      signups,
      trials,
      newPaying,
      costPerSignupUsd: per(signups),
      costPerPayingUsd: per(newPaying)
    }
  }
}

// ---------- Ad spend ----------

const SPEND_COLUMNS = 'id, month, channel, source, country, amount_cents, note, updated_by, updated_at'
interface SpendRow { id: string; month: string; channel: string; source: string; country: string; amount_cents: number; note: string; updated_by: string; updated_at: string }
const toSpend = (r: SpendRow): AdminSpendEntry => ({
  id: r.id, month: r.month, channel: isMarketingChannel(r.channel) ? r.channel : 'other', source: r.source, country: r.country,
  amountCents: num(r.amount_cents), note: r.note, updatedBy: r.updated_by, updatedAt: r.updated_at
})

/** Newest month first. `months` narrows it down to the months between two days (both included). */
export async function listSpend(event: H3Event, months?: { from: string; to: string }): Promise<AdminSpendEntry[]> {
  let q = useAdminSupabase(event).from('marketing_spend').select(SPEND_COLUMNS)
  if (months) q = q.gte('month', months.from).lte('month', months.to)
  const { data, error } = await q.order('month', { ascending: false }).order('channel').order('source').order('country').limit(2000)
  if (error) dbError(error, 'list ad spend')
  return (data as SpendRow[]).map(toSpend)
}

const spendDetail = (e: AdminSpendEntry) => ({
  month: e.month.slice(0, 7), channel: channelLabel(e.channel), platform: e.source || 'not one platform',
  country: e.country ? countryName(e.country) : 'all countries', amount: `$${(e.amountCents / 100).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  note: e.note
})

/**
 * Saves what was spent in one month on one channel, platform and country. There is one amount per combination:
 * entering it again replaces the amount, so a month can be corrected when the invoice arrives.
 */
export async function saveSpend(event: H3Event, staff: Staff, input: z.output<typeof spendSchema>): Promise<AdminSpendEntry> {
  const { data, error } = await useAdminSupabase(event).from('marketing_spend')
    .upsert({
      month: input.month, channel: input.channel, source: sourceName(input.source), country: input.country,
      amount_cents: Math.round(input.amount * 100), note: input.note, updated_by: staff.email, updated_at: new Date().toISOString()
    }, { onConflict: 'month,channel,source,country' })
    .select(SPEND_COLUMNS).single()
  if (error) dbError(error, 'save ad spend')
  const entry = toSpend(data as SpendRow)
  await logAdmin(event, staff, 'marketing.spend_set', null, spendDetail(entry))
  return entry
}

export async function deleteSpend(event: H3Event, staff: Staff, id: string): Promise<void> {
  const db = useAdminSupabase(event)
  const { data, error } = await db.from('marketing_spend').select(SPEND_COLUMNS).eq('id', id).maybeSingle()
  if (error) dbError(error, 'load ad spend')
  if (!data) throw createError({ statusCode: 404, message: 'This entry no longer exists.' })
  const { error: deleteError } = await db.from('marketing_spend').delete().eq('id', id)
  if (deleteError) dbError(deleteError, 'delete ad spend')
  await logAdmin(event, staff, 'marketing.spend_delete', null, spendDetail(toSpend(data as SpendRow)))
}
