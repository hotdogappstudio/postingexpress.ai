import type { z } from 'zod'
import type { ModulePick } from '../../../shared/utils/modules'
import { simulatedBilling } from './simulated'
import { stripeBilling } from './stripe'

// Billing belongs to the account, so every call takes the account id (the owner's user id), not the person asking.
export interface BillingProvider {
  startTrial(accountId: string, input: z.output<typeof startTrialSchema>): Promise<void>
  updateCard(accountId: string, card: z.output<typeof cardSchema>): Promise<void>
  setCancel(accountId: string, cancel: boolean): Promise<void>
  /** Ends a running trial now and charges the first payment. */
  subscribeNow(accountId: string): Promise<void>
  /**
   * Moves a running plan to another plan or billing cycle. A smaller plan on the same cycle waits for the renewal
   * (see planChangeWaits); asking for the plan the account is on drops a change that was waiting. See each provider
   * for when the new price is charged. Returns what was done.
   */
  changePlan(accountId: string, plan: PlanId, cycle: BillingCycle): Promise<PlanChange>
  /**
   * Changes the modules an account holds, or their billing cycle, for an account that is sold in modules. What is
   * added or moved up a size starts at once; what is removed or set a size smaller waits for the renewal; asking for
   * what the account holds drops a change that was waiting. Returns what was done: 'now' as soon as anything started
   * at once.
   */
  changeModules(accountId: string, pick: ModulePick, cycle: BillingCycle): Promise<PlanChange>
  /**
   * One-off payment for extra credits, charged to the card on file. Needs an active paid plan. Returns the new balance
   * and the price paid in USD (the price of an extra full scan follows the account's plan, see creditPacks).
   * With real payments the credits must only be added once the payment has succeeded (from the provider's webhook,
   * with an idempotency key), and taken back if it is refunded.
   */
  buyCredits(accountId: string, kind: CreditKind, qty: number): Promise<{ balance: number; price: number }>
  /** Charges plans that are due and expires lapsed ones. Returns how many changed. */
  processRenewals(): Promise<number>
}

/** Everything else reads our own `subscriptions` row, so switching provider changes nothing else. */
export function useBilling(): BillingProvider {
  if (useRuntimeConfig().billingProvider === 'stripe') return stripeBilling
  // The simulated provider accepts any card number, so on the live website it would hand out paid plans for free.
  if (process.env.VERCEL_ENV === 'production') {
    console.error('[billing] NUXT_BILLING_PROVIDER is not "stripe" on the live website: payments are refused')
    throw createError({ statusCode: 503, message: 'Payments are not available right now. Please try again later.' })
  }
  return simulatedBilling
}
