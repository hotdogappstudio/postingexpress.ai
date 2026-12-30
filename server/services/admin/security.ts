import { z } from 'zod'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'
import { SECURITY_KIND_IDS, SECURITY_NOTE_MAX, securityLabel, type SecurityKind, type SecuritySeverity } from '../../../shared/utils/security'

/**
 * Security log for the admin area: the open alerts (and their number in the menu), the summary cards, and the
 * searchable list of events. Rows are written by server/utils/security-log.ts; the numbers come from the
 * `security_events` migration's functions.
 */

type Row = Record<string, unknown>
const num = (v: unknown) => Number(v ?? 0) || 0
const str = (v: unknown) => (typeof v === 'string' && v ? v : null)

async function rpc<T>(event: H3Event, fn: string, args: Row = {}): Promise<T> {
  const { data, error } = await useAdminSupabase(event).rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data as T
}

export const adminSecurityEventsQuery = z.object({
  severity: z.enum(['alert', 'warning', 'info']).optional(),
  kind: z.enum(SECURITY_KIND_IDS).optional(),
  status: z.enum(['open', 'reviewed', 'info']).optional(),
  days: z.coerce.number().int().min(1).max(365).default(30),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25)
})

export const adminSecurityReviewSchema = z.object({
  /** One row, or leave out and pass `kind` to mark every open row of that kind. */
  id: z.coerce.number().int().positive().optional(),
  kind: z.enum(SECURITY_KIND_IDS).optional(),
  note: z.string().trim().max(SECURITY_NOTE_MAX, { error: `Please keep the note under ${SECURITY_NOTE_MAX} characters.` }).optional().transform(v => v || undefined)
}).refine(v => v.id !== undefined || v.kind !== undefined, { error: 'Pick a row or a kind to mark as reviewed.' })

const toEvent = (r: Row): AdminSecurityEvent => ({
  id: num(r.id),
  createdAt: String(r.created_at),
  kind: String(r.kind),
  severity: String(r.severity) as SecuritySeverity,
  subject: String(r.subject ?? ''),
  ip: String(r.ip ?? ''),
  email: str(r.email),
  path: str(r.path),
  userAgent: str(r.user_agent),
  detail: (r.detail && typeof r.detail === 'object' && !Array.isArray(r.detail) ? r.detail : {}) as Record<string, unknown>,
  count: num(r.count),
  firstAt: String(r.first_at),
  lastAt: String(r.last_at),
  bucket: String(r.bucket),
  reviewedAt: str(r.reviewed_at),
  reviewedBy: str(r.reviewed_by),
  reviewNote: str(r.review_note)
})

const toSummary = (j: Row): AdminSecuritySummary => ({
  open: num(j.open),
  alerts: num(j.alerts),
  events24h: num(j.events24h),
  rows24h: num(j.rows24h),
  topNetworks: ((j.topNetworks ?? j.top_networks ?? []) as Row[]).map(t => ({ subject: String(t.subject ?? ''), hits: num(t.hits) })),
  topEmails: ((j.topEmails ?? j.top_emails ?? []) as Row[]).map(t => ({ subject: String(t.subject ?? ''), hits: num(t.hits) }))
})

export async function getSecurityReport(event: H3Event): Promise<AdminSecurityReport> {
  const summary = toSummary((await rpc<Row>(event, 'admin_security_summary', { p_hours: 24 })) ?? {})
  return { summary, open: summary.open }
}

export async function getSecurityCount(event: H3Event): Promise<AdminSecurityCount> {
  return { open: num(await rpc<number>(event, 'admin_security_count')) }
}

export async function getSecurityEvents(event: H3Event, q: z.output<typeof adminSecurityEventsQuery>): Promise<AdminPage<AdminSecurityEvent>> {
  const rows = await rpc<Row[]>(event, 'admin_security_events', {
    p_limit: q.pageSize,
    p_offset: (q.page - 1) * q.pageSize,
    p_severity: q.severity ?? null,
    p_kind: q.kind ?? null,
    p_days: q.days,
    p_status: q.status ?? null
  })
  return { rows: (rows ?? []).map(toEvent), total: num(rows?.[0]?.total), page: q.page, pageSize: q.pageSize }
}

/**
 * Marks one row, or every unreviewed alert/warning of a kind, as reviewed. Nothing is deleted: the log still shows
 * what happened. If the same thing happens again in a later hour, a new row brings the bubble back.
 */
export async function reviewSecurityEvents(
  event: H3Event,
  staff: Staff,
  input: z.output<typeof adminSecurityReviewSchema>
): Promise<{ reviewed: number; open: number }> {
  let query = useAdminSupabase(event).from('security_events')
    .update({
      reviewed_at: new Date().toISOString(),
      reviewed_by: staff.email,
      review_note: input.note ?? null
    })
    .is('reviewed_at', null)
    .in('severity', ['alert', 'warning'])
  if (input.id !== undefined) query = query.eq('id', input.id)
  else query = query.eq('kind', input.kind!)

  const { data, error } = await query.select('id, kind')
  if (error) dbError(error, 'mark a security event as reviewed')
  const reviewed = data?.length ?? 0
  if (!reviewed) {
    throw createError({ statusCode: 409, message: 'This was already marked as reviewed. Refresh the page to see the current list.' })
  }
  const kind = (input.kind ?? (data?.[0] as { kind?: string } | undefined)?.kind ?? 'security') as string
  await logAdmin(event, staff, 'security.review', null, {
    kind: securityLabel(kind),
    events: reviewed,
    id: input.id,
    note: input.note
  })
  return { reviewed, open: (await getSecurityCount(event)).open }
}

export type { SecurityKind }
