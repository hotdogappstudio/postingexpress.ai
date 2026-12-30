import { z } from 'zod'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'
import { HEALTH_CAUSE_IDS, HEALTH_NOTE_MAX, HEALTH_PERIODS, HEALTH_REPEAT, HEALTH_WINDOW_HOURS, healthLabel, type HealthAlert, type HealthCause, type HealthSeverity } from '../../../shared/utils/health'

/**
 * System health for the admin area: the open issues (and their number in the menu), how scans went, how each model
 * and data source answered, and the log of scans that failed or finished with a part missing.
 * The rows are written by server/services/health.service.ts; the numbers come from the `health` migration's functions.
 */

type Row = Record<string, unknown>
const num = (v: unknown) => Number(v ?? 0) || 0
const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
const orNull = (v: unknown) => (v === null || v === undefined ? null : num(v))

async function rpc<T>(event: H3Event, fn: string, args: Row = {}): Promise<T> {
  const { data, error } = await useAdminSupabase(event).rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data as T
}

/** The rule for when a problem counts as an open issue. Kept in one place (shared/utils/health.ts) and handed to the database. */
const RULE = { p_repeat: HEALTH_REPEAT, p_hours: HEALTH_WINDOW_HOURS }

// ---------- Requests ----------

export const adminHealthEventsQuery = z.object({
  severity: z.enum(['failed', 'degraded']).optional(),
  cause: z.enum(HEALTH_CAUSE_IDS).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25)
})

export const adminHealthResolveSchema = z.object({
  cause: z.enum(HEALTH_CAUSE_IDS),
  model: z.string().max(200).default(''),
  note: z.string().trim().max(HEALTH_NOTE_MAX, { error: `Please keep the note under ${HEALTH_NOTE_MAX} characters.` }).optional().transform(v => v || undefined)
})

// ---------- Reading ----------

const toIssue = (r: Row): AdminHealthIssue => ({
  cause: String(r.cause) as HealthCause, model: String(r.model ?? ''), provider: String(r.provider ?? ''), severity: String(r.severity) as HealthSeverity,
  events: num(r.events), scans: num(r.scans), accounts: num(r.accounts), firstAt: String(r.first_at), lastAt: String(r.last_at),
  lastError: str(r.last_error), lastStage: str(r.last_stage), lastScanId: str(r.last_scan_id), lastDomain: str(r.last_domain),
  engines: Array.isArray(r.engines) ? r.engines.map(String) : []
})

const toEvent = (r: Row): AdminHealthEvent => ({
  id: num(r.id), createdAt: String(r.created_at), severity: String(r.severity) as HealthSeverity, cause: String(r.cause) as HealthCause,
  alert: String(r.alert) as HealthAlert, provider: String(r.provider ?? ''), model: String(r.model ?? ''), engine: String(r.engine ?? ''),
  stage: str(r.stage), progress: orNull(r.progress), error: str(r.error), scanId: str(r.scan_id), accountId: str(r.account_id),
  email: str(r.email), domain: str(r.domain), level: str(r.level), paidWith: str(r.paid_with), trigger: str(r.trigger),
  resolvedAt: str(r.resolved_at), resolvedBy: str(r.resolved_by), resolveNote: str(r.resolve_note)
})

const toScans = (hours: number, j: Row): AdminHealthScans => ({
  hours, total: num(j.total), done: num(j.done), failed: num(j.failed), running: num(j.running),
  siteUnreachable: num(j.site_unreachable), incomplete: num(j.incomplete),
  levels: ((j.levels ?? []) as Row[]).map(l => ({ level: String(l.level), total: num(l.total), done: num(l.done), failed: num(l.failed), avgSeconds: orNull(l.avg_seconds), maxSeconds: orNull(l.max_seconds) })),
  causes: ((j.causes ?? []) as Row[]).map(c => ({ cause: String(c.cause), events: num(c.events) }))
})

const toCalls = (r: Row): AdminHealthCalls => ({
  provider: String(r.provider ?? ''), model: String(r.model ?? ''), step: String(r.step ?? ''), calls: num(r.calls), failed: num(r.failed),
  avgMs: orNull(r.avg_ms), p95Ms: orNull(r.p95_ms), lastError: str(r.last_error), lastFailedAt: str(r.last_failed_at)
})

export async function getHealthReport(event: H3Event): Promise<AdminHealthReport> {
  const [issues, periods] = await Promise.all([
    rpc<Row[]>(event, 'admin_health_issues', RULE),
    Promise.all(HEALTH_PERIODS.map(async (p): Promise<AdminHealthPeriod> => {
      const [scans, calls] = await Promise.all([
        rpc<Row>(event, 'admin_health_scans', { p_hours: p.hours }),
        rpc<Row[]>(event, 'admin_health_calls', { p_hours: p.hours })
      ])
      return { hours: p.hours, scans: toScans(p.hours, scans ?? {}), calls: (calls ?? []).map(toCalls) }
    }))
  ])
  return { issues: (issues ?? []).map(toIssue), periods, repeat: HEALTH_REPEAT, windowHours: HEALTH_WINDOW_HOURS }
}

/** The number next to "System health" in the admin menu. */
export async function getHealthCount(event: H3Event): Promise<AdminHealthCount> {
  return { open: num(await rpc<number>(event, 'admin_health_open_count', RULE)) }
}

export async function getHealthEvents(event: H3Event, q: z.output<typeof adminHealthEventsQuery>): Promise<AdminPage<AdminHealthEvent>> {
  const rows = await rpc<Row[]>(event, 'admin_health_events', {
    p_limit: q.pageSize, p_offset: (q.page - 1) * q.pageSize, p_severity: q.severity ?? null, p_cause: q.cause ?? null, p_days: 90
  })
  return { rows: (rows ?? []).map(toEvent), total: num(rows?.[0]?.total), page: q.page, pageSize: q.pageSize }
}

/** Everything about one scan: where it stopped, what its report says is missing, and each kind of paid call it made. */
export async function getHealthScan(event: H3Event, scanId: string): Promise<AdminHealthScan> {
  const j = await rpc<Row | null>(event, 'admin_health_scan', { p_scan: scanId })
  if (!j) throw createError({ statusCode: 404, message: 'Scan not found.' })
  const limits = j.ai_limits as Row | null
  return {
    id: String(j.id), domain: String(j.domain ?? ''), level: String(j.level ?? ''), status: String(j.status ?? ''), progress: num(j.progress),
    stage: str(j.stage), error: str(j.error), costUsd: num(j.cost_usd), paidWith: str(j.paid_with),
    createdAt: String(j.created_at), startedAt: str(j.started_at), finishedAt: str(j.finished_at),
    accountId: str(j.account_id), email: str(j.email),
    aiLimits: limits ? { plan: String(limits.plan), engines: num(limits.engines), questions: num(limits.questions) } : null,
    notices: Array.isArray(j.notices) ? j.notices.map(String) : [],
    events: ((j.events ?? []) as Row[]).map((e) => {
      const { id, createdAt, severity, cause, alert, provider, model, engine, stage, progress, error, resolvedAt, resolvedBy, resolveNote } = toEvent(e)
      return { id, createdAt, severity, cause, alert, provider, model, engine, stage, progress, error, resolvedAt, resolvedBy, resolveNote }
    }),
    steps: ((j.steps ?? []) as Row[]).map(s => ({
      step: String(s.step ?? ''), engine: String(s.engine ?? ''), provider: String(s.provider ?? ''), model: String(s.model ?? ''),
      calls: num(s.calls), failed: num(s.failed), avgMs: orNull(s.avg_ms), maxMs: orNull(s.max_ms), costUsd: num(s.cost_usd),
      firstAt: String(s.first_at), lastAt: String(s.last_at)
    })),
    failedCalls: ((j.failed_calls ?? []) as Row[]).map(c => ({
      at: String(c.at), step: String(c.step ?? ''), engine: String(c.engine ?? ''), model: String(c.model ?? ''), error: str(c.error), ms: orNull(c.ms), costUsd: num(c.cost_usd)
    }))
  }
}

// ---------- Mark as solved ----------

/**
 * Closes one issue: every unsolved row with this cause and model is stamped with who solved it and their note.
 * Nothing is deleted, so the log still shows what happened. If the problem comes back, new rows open it again.
 */
export async function resolveHealthIssue(event: H3Event, staff: Staff, input: z.output<typeof adminHealthResolveSchema>): Promise<{ resolved: number; open: number }> {
  const { data, error } = await useAdminSupabase(event).from('health_events')
    .update({ resolved_at: new Date().toISOString(), resolved_by: staff.email, resolve_note: input.note ?? null })
    .eq('cause', input.cause).eq('model', input.model).is('resolved_at', null).neq('alert', 'none')
    .select('id')
  if (error) dbError(error, 'mark a health issue as solved')
  const resolved = data?.length ?? 0
  if (!resolved) throw createError({ statusCode: 409, message: 'This issue was already marked as solved. Refresh the page to see the current list.' })
  await logAdmin(event, staff, 'health.resolve', null, { issue: healthLabel(input.cause), model: input.model || undefined, events: resolved, note: input.note })
  return { resolved, open: (await getHealthCount(event)).open }
}
