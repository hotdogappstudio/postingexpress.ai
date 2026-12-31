import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Cost recording. Every paid call to an outside service (OpenRouter text and pictures, DataForSEO, a post sent to X) ends up as one row
 * in `ai_usage`, written by the three functions that actually spend the money, so no feature can forget.
 *
 * A job says once whose money it is spending (`withUsage`), and each call adds which step it is (`UsageTag`).
 * A call made outside any job is still recorded, as "untagged", so it shows up in the admin area instead of hiding.
 */

export interface UsageOwner {
  accountId?: string | null
  siteId?: string | null
  feature: UsageFeature
  /** What `refId` is the id of. 'reading': one run of a website's content reading (its `run_id`). 'brand_job': a row of `brand_ai_jobs`. */
  refKind?: 'scan' | 'article' | 'editor' | 'reading' | 'brand_job' | null
  refId?: string | null
  /** Who started it. */
  trigger?: 'customer' | 'autopilot' | 'staff' | 'system'
  /** What pays for it on the customer's side. `internal` is our own use. */
  paidWith?: 'plan' | 'credit' | 'trial' | 'internal'
}

/** Which step of the job a call is. `feature` only when the step is a different feature from the job's (a picture inside an article). */
export interface UsageTag {
  section: UsageSection
  step: string
  feature?: UsageFeature
  /** The AI assistant being tested, for its answers. */
  engine?: string
}

export interface UsageCall extends UsageTag {
  provider: 'openrouter' | 'dataforseo' | 'x'
  model: string
  costUsd: number
  tokensIn?: number
  tokensOut?: number
  ok: boolean
  error?: string | null
  ms?: number
}

/** A running job. `spent` is everything it has cost so far, failed and repeated calls included. */
export interface UsageScope extends UsageOwner { spent: number; parent: UsageScope | null }

const store = new AsyncLocalStorage<UsageScope>()

type Row = Record<string, unknown>
let buffer: Row[] = []
const writing = new Set<Promise<void>>()
const FLUSH_AT = 40

async function write(rows: Row[]) {
  try {
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await useAdminSupabase().from('ai_usage').insert(rows.slice(i, i + 500))
      if (error) throw new Error(error.message)
    }
  } catch (err) {
    // Recording must never break the job that is being paid for. The daily bill check will show the gap.
    const lost = rows.reduce((n, r) => n + Number(r.cost_usd), 0)
    console.error(`[usage] ${rows.length} calls worth $${lost.toFixed(4)} could not be recorded:`, (err as Error).message)
  }
}

function startFlush() {
  if (!buffer.length) return
  const rows = buffer
  buffer = []
  const job = write(rows).finally(() => writing.delete(job))
  writing.add(job)
}

/** Writes everything recorded so far and waits for it. Called at the end of every job. */
export async function flushUsage(): Promise<void> {
  startFlush()
  await Promise.all([...writing])
}

/** The job this code is running in, if any. */
export const currentUsage = (): UsageScope | null => store.getStore() ?? null

/** What the current job has cost so far, in USD. Zero outside a job. */
export const usageSpent = (): number => store.getStore()?.spent ?? 0

/**
 * Runs a job whose calls are recorded against `owner`. Inside another job the new one fills in what it adds (a
 * picture made while an article is written keeps the article's customer and website) and its cost counts for both.
 */
export async function withUsage<T>(owner: UsageOwner, fn: (scope: UsageScope) => Promise<T>): Promise<T> {
  const parent = store.getStore() ?? null
  const scope: UsageScope = {
    accountId: owner.accountId ?? parent?.accountId ?? null,
    siteId: owner.siteId ?? parent?.siteId ?? null,
    feature: owner.feature,
    refKind: owner.refKind ?? parent?.refKind ?? null,
    refId: owner.refId ?? parent?.refId ?? null,
    trigger: owner.trigger ?? parent?.trigger ?? 'customer',
    paidWith: owner.paidWith ?? parent?.paidWith ?? 'plan',
    spent: 0,
    parent
  }
  try {
    return await store.run(scope, () => fn(scope))
  } finally {
    if (!parent) await flushUsage()
  }
}

/** Records one paid call. Never throws. */
export async function recordUsage(call: UsageCall): Promise<void> {
  const scope = store.getStore() ?? null
  const cost = Number.isFinite(call.costUsd) && call.costUsd > 0 ? call.costUsd : 0
  for (let s = scope; s; s = s.parent) s.spent += cost
  const internal = scope?.paidWith === 'internal'
  // Every row carries every column: a batch with uneven rows would store the missing ones as empty.
  buffer.push({
    created_at: new Date().toISOString(),
    account_id: scope?.accountId ?? null,
    site_id: scope?.siteId ?? null,
    feature: call.feature ?? scope?.feature ?? 'untagged',
    section: internal ? 'internal' : call.section,
    step: call.step,
    provider: call.provider,
    model: call.model.slice(0, 120),
    engine: call.engine ?? '',
    tokens_in: Math.round(call.tokensIn ?? 0) || 0,
    tokens_out: Math.round(call.tokensOut ?? 0) || 0,
    cost_usd: Math.round(cost * 1e6) / 1e6,
    ok: call.ok,
    error: call.error ? call.error.slice(0, 300) : null,
    ref_kind: scope?.refKind ?? null,
    ref_id: scope?.refId ?? null,
    trigger: scope?.trigger ?? 'system',
    paid_with: scope?.paidWith ?? 'internal',
    ms: call.ms ?? null
  })
  // Inside a job the rows go out in batches and the job's end waits for them. Outside one, nothing would wait.
  if (!scope) await flushUsage()
  else if (buffer.length >= FLUSH_AT) startFlush()
}
