import type { H3Event } from 'h3'
import { escapeHtml, sendEmail } from '../services/email.service'
import {
  SECURITY_KINDS, isSecurityKind, securitySeverityFor, worseSeverity,
  type SecurityKind, type SecuritySeverity
} from '../../shared/utils/security'

/**
 * Writes one security hit into `security_events`. Never throws and never slows the request: failures are logged
 * and the caller's response goes out as usual. Rows are grouped by kind + subject + hour in the database.
 */

type Opts = {
  /** Email involved (staff or customer). Also used as the subject when `subject` is left out. */
  email?: string | null
  /** Grouping key: email or network. Defaults to the email, then the visitor’s network. */
  subject?: string | null
  detail?: Record<string, unknown>
  /** Force a level; otherwise the kind’s level (and its escalate rule) decide. */
  severity?: SecuritySeverity
}

type Recorded = { is_new: boolean; event_count: number; event_severity: string; event_id: number }

function visitorIp(event: H3Event | undefined): string {
  if (!event) return ''
  return getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
}

function subjectOf(event: H3Event | undefined, opts: Opts): string {
  const email = opts.email?.trim().toLowerCase()
  if (opts.subject?.trim()) return opts.subject.trim().toLowerCase()
  if (email) return email
  const ip = visitorIp(event)
  return ip && ip !== 'unknown' ? networkOf(ip) : ip || ''
}

async function record(event: H3Event | undefined, kind: SecurityKind, opts: Opts): Promise<void> {
  const meta = SECURITY_KINDS[kind]
  const ip = visitorIp(event)
  const email = opts.email?.trim().toLowerCase() || null
  const subject = subjectOf(event, opts)
  const path = event?.path ? String(event.path).slice(0, 500) : null
  const userAgent = event ? (getRequestHeader(event, 'user-agent') ?? null) : null
  const detail = opts.detail ?? {}
  // Base level for this kind; after the write we may raise it once the hour’s count is known.
  const base = opts.severity ?? meta.severity

  const db = useAdminSupabase(event)
  const { data, error } = await db.rpc('record_security_event', {
    p_kind: kind,
    p_severity: base,
    p_subject: subject,
    p_ip: ip === 'unknown' ? '' : ip,
    p_email: email,
    p_path: path,
    p_user_agent: userAgent ? userAgent.slice(0, 500) : null,
    p_detail: detail
  })
  if (error) {
    console.error('[security]', kind, error.message)
    return
  }
  const row = (Array.isArray(data) ? data[0] : data) as Recorded | null
  if (!row) return

  const count = Number(row.event_count) || 1
  const wanted = securitySeverityFor(kind, count, opts.severity)
  const stored = (row.event_severity as SecuritySeverity) || base
  let level = worseSeverity(stored, wanted)
  // Raise the stored level without bumping the count again.
  if (level !== stored) {
    const { error: bumpError } = await db.from('security_events').update({ severity: level }).eq('id', row.event_id)
    if (bumpError) console.error('[security] escalate', kind, bumpError.message)
  }

  // Email only for alerts, and only the first time this hour (or the moment it escalates to alert).
  const justEscalated = stored !== 'alert' && level === 'alert'
  if (level === 'alert' && (row.is_new || justEscalated)) {
    await mailAlert(event, kind, { subject, email, ip, path, count, detail }).catch(err =>
      console.error('[security] alert email', (err as Error).message)
    )
  }
}

async function mailAlert(
  event: H3Event | undefined,
  kind: SecurityKind,
  info: { subject: string; email: string | null; ip: string; path: string | null; count: number; detail: Record<string, unknown> }
): Promise<void> {
  const { billingNotifyEmail } = useRuntimeConfig(event)
  if (!billingNotifyEmail) return
  const meta = SECURITY_KINDS[kind]
  const lines = [
    `Security alert: ${meta.label}`,
    meta.meaning,
    info.subject ? `Subject: ${info.subject}` : null,
    info.email && info.email !== info.subject ? `Email: ${info.email}` : null,
    info.ip ? `IP: ${info.ip}` : null,
    info.path ? `Path: ${info.path}` : null,
    info.count > 1 ? `Count this hour: ${info.count}` : null,
    Object.keys(info.detail).length ? `Detail: ${JSON.stringify(info.detail)}` : null,
    '',
    `What to do: ${meta.todo}`,
    'Open /admin/security to investigate and mark as reviewed.'
  ].filter(l => l !== null) as string[]
  const text = lines.join('\n')
  await sendEmail(event, {
    to: billingNotifyEmail,
    subject: `Security: ${meta.label}`,
    text,
    html: text.split('\n').map(l => (l ? `<p>${escapeHtml(l)}</p>` : '<br>')).join('')
  })
}

/**
 * Record a security event. Safe to call from middleware, catch blocks and background jobs: it never throws.
 * Pass a request `event` when there is one (IP, path and user agent are taken from it).
 */
export function logSecurity(event: H3Event | undefined, kind: string, opts: Opts = {}): void {
  if (!isSecurityKind(kind)) {
    console.error('[security] unknown kind', kind)
    return
  }
  const job = record(event, kind, opts).catch(err => console.error('[security]', kind, (err as Error).message))
  event?.waitUntil?.(job)
}
