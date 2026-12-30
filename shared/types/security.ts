import type { SecurityKind, SecuritySeverity } from '../utils/security'

/** One grouped security row (kind + subject + hour). */
export interface AdminSecurityEvent {
  id: number
  createdAt: string
  kind: SecurityKind | string
  severity: SecuritySeverity
  subject: string
  ip: string
  email: string | null
  path: string | null
  userAgent: string | null
  detail: Record<string, unknown>
  count: number
  firstAt: string
  lastAt: string
  bucket: string
  reviewedAt: string | null
  reviewedBy: string | null
  reviewNote: string | null
}

export interface AdminSecuritySummary {
  open: number
  alerts: number
  events24h: number
  rows24h: number
  topNetworks: { subject: string; hits: number }[]
  topEmails: { subject: string; hits: number }[]
}

export interface AdminSecurityReport {
  summary: AdminSecuritySummary
  /** Same number as the red bubble. */
  open: number
}

export interface AdminSecurityCount { open: number }
