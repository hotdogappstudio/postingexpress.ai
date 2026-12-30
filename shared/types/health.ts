import type { HealthAlert, HealthCause, HealthSeverity } from '../utils/health'

/** One problem that staff should look at: every unsolved event with the same cause and model, counted as one. */
export interface AdminHealthIssue {
  cause: HealthCause
  /** The AI model or data source it is about. Empty when the cause is not about one. */
  model: string
  provider: string
  severity: HealthSeverity
  /** How many times it happened, in how many scans, to how many accounts. */
  events: number
  scans: number
  accounts: number
  firstAt: string
  lastAt: string
  lastError: string | null
  lastStage: string | null
  lastScanId: string | null
  lastDomain: string | null
  /** The AI assistants involved, when the cause is about them. */
  engines: string[]
}

/** One line of the log: a scan that failed, or finished with a part missing. */
export interface AdminHealthEvent {
  id: number
  createdAt: string
  severity: HealthSeverity
  cause: HealthCause
  alert: HealthAlert
  provider: string
  model: string
  engine: string
  stage: string | null
  progress: number | null
  error: string | null
  scanId: string | null
  accountId: string | null
  email: string | null
  domain: string | null
  level: string | null
  paidWith: string | null
  trigger: string | null
  resolvedAt: string | null
  resolvedBy: string | null
  resolveNote: string | null
}

/** How scans went in one period. */
export interface AdminHealthScans {
  hours: number
  total: number
  done: number
  failed: number
  running: number
  /** Failed because the customer's own website could not be opened. Not held against us. */
  siteUnreachable: number
  /** Finished, but with at least one part of the report missing. */
  incomplete: number
  levels: { level: string; total: number; done: number; failed: number; avgSeconds: number | null; maxSeconds: number | null }[]
  causes: { cause: string; events: number }[]
}

/** How one model or data source answered in one period, for one kind of call. */
export interface AdminHealthCalls {
  provider: string
  model: string
  step: string
  calls: number
  failed: number
  avgMs: number | null
  p95Ms: number | null
  lastError: string | null
  lastFailedAt: string | null
}

export interface AdminHealthPeriod { hours: number; scans: AdminHealthScans; calls: AdminHealthCalls[] }

export interface AdminHealthReport {
  issues: AdminHealthIssue[]
  periods: AdminHealthPeriod[]
  /** The rule behind the number in the menu, for the page to explain. */
  repeat: number
  windowHours: number
}

/** Everything known about one scan, for the "View" pop-up. */
export interface AdminHealthScan {
  id: string
  domain: string
  level: string
  status: string
  progress: number
  stage: string | null
  error: string | null
  costUsd: number
  paidWith: string | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  accountId: string | null
  email: string | null
  /** The plan size the AI check ran at, when the scan got that far. */
  aiLimits: { plan: string; engines: number; questions: number } | null
  /** What the customer's report says is missing. */
  notices: string[]
  events: Pick<AdminHealthEvent, 'id' | 'createdAt' | 'severity' | 'cause' | 'alert' | 'provider' | 'model' | 'engine' | 'stage' | 'progress' | 'error' | 'resolvedAt' | 'resolvedBy' | 'resolveNote'>[]
  /** The paid calls the scan made, added up per kind of call. */
  steps: { step: string; engine: string; provider: string; model: string; calls: number; failed: number; avgMs: number | null; maxMs: number | null; costUsd: number; firstAt: string; lastAt: string }[]
  /** Its calls that failed, oldest first (the first 50). */
  failedCalls: { at: string; step: string; engine: string; model: string; error: string | null; ms: number | null; costUsd: number }[]
}

export interface AdminHealthCount { open: number }
