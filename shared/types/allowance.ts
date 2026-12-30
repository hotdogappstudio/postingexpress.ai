import type { ActionId, PlanId } from '../utils/plans'

/** One capped button: how often the account has used it in the period, and how often it may. */
export interface ActionAllowance {
  action: ActionId
  label: string
  used: number
  limit: number
  /** `limit - used`, never below zero. */
  left: number
}

/**
 * What the account has left of every button that spends AI money (see ACTION_LIMITS). One count per account: the
 * same button on another page, another website or pressed by a team member draws from it.
 */
export interface ActionUsage {
  /** The account has a running trial or a paid plan. Without one, every button is refused. */
  allowed: boolean
  /** A running free trial: the numbers are for the whole trial, not per month. */
  trial: boolean
  /** A testing account with no limits (see NUXT_UNLIMITED_EMAILS). Nothing is counted for it. */
  unlimited: boolean
  /** The plan the numbers are for. */
  plan: PlanId
  /** The month being counted ('2026-12'), or 'trial'. */
  period: string
  /** The first day of the next month ('2027-01-01'), when the monthly numbers start again. Null during a trial. */
  resetsOn: string | null
  actions: Record<ActionId, ActionAllowance>
}
