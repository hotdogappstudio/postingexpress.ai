import type { H3Event } from 'h3'
import { ACTION_MODULE, actionSize, type Entitlements } from '../../shared/utils/entitlements'
import { moduleNotHeldMessage } from '../../shared/utils/moduleTabs'
import type { SubscriptionRow } from '../utils/access'
import { STANDING_COLUMNS, standingOf } from '../utils/standing'

/**
 * The monthly allowances of the buttons that spend AI money (see ACTION_LIMITS in shared/utils/plans.ts).
 *
 * One count per account, button and calendar month (UTC), kept in `action_uses` and changed only through the
 * `take_action` and `release_action` database functions, so two quick presses, two team members or two servers can
 * never both take the last one. A free trial has one count for the whole trial. Read fresh from the subscription
 * with the service client, so the browser cannot talk around it and it also holds for background jobs (Autopilot).
 *
 * Fails closed: when the subscription or the count cannot be read, the press is refused. Nothing that costs money
 * runs unchecked. The hourly limits in front of each route (`accountLimit`) stay as they are; they bound tries that
 * fail and are given back here.
 */

/** A use that was taken. `period` is where it was counted, to give it back; null when nothing was counted (a testing account). */
export interface ActionTaken { ok: true; period: string | null }
/** A use that was refused, with the message for the person. `no-plan`: neither a trial nor a paid plan. */
export interface ActionRefused { ok: false; reason: 'no-plan' | 'used-up'; statusCode: 402 | 429; message: string; limit: number }

/** `sizes` are the modules the account holds: each button is counted with the size of its own module (see ACTION_MODULE). */
interface ButtonStanding { sizes: Entitlements; paid: boolean; trial: boolean; unlimited: boolean; trialIdeasUsed: number }

const busy = () => createError({ statusCode: 503, message: 'Please try again in a minute.' })

/** Where the account stands right now: the sizes it holds, and whether it is paying or on a running trial. */
async function standing(accountId: string): Promise<ButtonStanding> {
  const { data, error } = await useAdminSupabase().from('subscriptions')
    .select(`${STANDING_COLUMNS}, trial_ideas_used`).eq('user_id', accountId).maybeSingle()
  if (error) {
    console.error('[allowance] subscription', error.message)
    throw busy()
  }
  const s = standingOf(data as SubscriptionRow | null)
  return {
    sizes: s,
    paid: s.paid,
    trial: s.trial,
    // A testing account's limits are lifted once it has a plan, like its scans (see scanUsage). Its trial is a normal trial.
    unlimited: s.paid && await isUnlimitedAccount(accountId),
    trialIdeasUsed: Number(data?.trial_ideas_used ?? 0)
  }
}

/** Whether the account may press `action` at all: a running trial or paid plan, and the module the button belongs to. */
const mayUse = (s: ButtonStanding, action: ActionId) => (s.paid || s.trial) && actionSize(action, s.sizes) !== null

/**
 * What a person who may not press `action` is told. An account with a running trial or plan that does not hold the
 * button's module is told which module that is (the sentence of its lock card, see shared/utils/moduleTabs.ts);
 * an account with neither a trial nor a plan is told to choose a plan, as before.
 */
function notAllowedMessage(s: ButtonStanding, action: ActionId, say?: Say): string {
  const module = ACTION_MODULE[action]
  return (s.paid || s.trial) && module !== 'account' && s.sizes[module] === null
    ? moduleNotHeldMessage(module, say)
    : actionNoPlanMessage(action, say)
}

/**
 * For the one use of a button that is not counted (the first reading of a new website): the account still needs a
 * running trial or a paid plan. Stops the request with 402 otherwise.
 */
export async function requirePlanFor(accountId: string, action: ActionId, event?: H3Event): Promise<void> {
  const s = await standing(accountId)
  if (!mayUse(s, action)) throw createError({ statusCode: 402, message: notAllowedMessage(s, action, actionWords(event).say) })
}

/**
 * The words a refusal is written in: the language of the person who made the request, and the way that language
 * writes a date. With no request (Autopilot, which works by itself) there is nobody to read it, so it is English.
 */
export function actionWords(event?: H3Event): { say?: Say; dateTag?: string } {
  if (!event) return {}
  const language = requestUiLanguage(event)
  return { say: sayFor(event), dateTag: language === UI_LANGUAGE_DEFAULT ? ACTION_RESET_DATE_TAG : uiLanguageTag(language) }
}

/**
 * Takes one use of `action` for the account, or says why not. Throws only when the count cannot be read.
 * `planLimitOnly`: hold a testing account to its plan's own number too. Autopilot uses it, so an account with no
 * limits is not written thousands of articles by itself.
 * `event`: the request of the person who pressed the button, so a refusal is in their language.
 */
export async function tryTakeAction(accountId: string, action: ActionId, opts: { planLimitOnly?: boolean; event?: H3Event } = {}): Promise<ActionTaken | ActionRefused> {
  const s = await standing(accountId)
  const words = actionWords(opts.event)
  const size = actionSize(action, s.sizes)
  if (!mayUse(s, action) || !size) {
    return { ok: false, reason: 'no-plan', statusCode: 402, limit: 0, message: notAllowedMessage(s, action, words.say) }
  }
  if (s.unlimited && !opts.planLimitOnly) return { ok: true, period: null }
  const trial = !s.paid
  const limit = actionLimit(action, size, trial)
  const period = actionPeriod(trial)
  const refused: ActionRefused = { ok: false, reason: 'used-up', statusCode: 429, limit, message: actionUsedUpMessage(action, limit, period, size, words.say, words.dateTag) }
  if (limit <= 0) return refused
  // The trial's topic ideas have been counted on the subscription since before these allowances existed. Same rule, same place.
  const db = useAdminSupabase()
  const { data, error } = trial && action === 'topic_ideas'
    ? await db.rpc('use_trial_idea', { p_user: accountId, p_max: limit })
    : await db.rpc('take_action', { p_user: accountId, p_action: action, p_period: period, p_limit: limit })
  if (error) {
    console.error('[allowance] take', action, error.message)
    throw busy()
  }
  return data === true ? { ok: true, period } : refused
}

/**
 * Takes one use of `action`, or stops the request with a plain message: 402 without a plan, 429 when the allowance is used up.
 * `event`: the request of the person who pressed the button, so the message is in their language.
 */
export async function takeAction(accountId: string, action: ActionId, event?: H3Event): Promise<ActionTaken> {
  const res = await tryTakeAction(accountId, action, { event })
  if (!res.ok) throw createError({ statusCode: res.statusCode, message: res.message })
  return res
}

/**
 * Gives a use back when nothing was spent for it (the AI could not answer, or there was nothing to do).
 * `period` is the one `takeAction` returned. Never throws: failing to give back must not hide the real error.
 */
export async function giveBackAction(accountId: string, action: ActionId, period: string | null | undefined): Promise<void> {
  if (!period) return
  try {
    const db = useAdminSupabase()
    const { error } = period === TRIAL_PERIOD && action === 'topic_ideas'
      ? await db.rpc('release_trial_idea', { p_user: accountId })
      : await db.rpc('release_action', { p_user: accountId, p_action: action, p_period: period })
    if (error) throw new Error(error.message)
  } catch (err) {
    console.error('[allowance] give back', action, (err as Error).message)
  }
}

/** How often `action` was used in `period`. */
export async function actionUsed(accountId: string, action: ActionId, period: string): Promise<number> {
  const { data, error } = await useAdminSupabase().from('action_uses').select('used').eq('account_id', accountId).eq('action', action).eq('period', period).maybeSingle()
  if (error) dbError(error, 'load allowance')
  return Number(data?.used ?? 0)
}

/** What the account has used and has left of every capped button, for the "n left" next to each one. */
export async function actionUsage(accountId: string): Promise<ActionUsage> {
  const s = await standing(accountId)
  const allowed = s.paid || s.trial
  const trial = allowed && !s.paid
  const period = actionPeriod(trial)
  const { data, error } = await useAdminSupabase().from('action_uses').select('action, used').eq('account_id', accountId).eq('period', period)
  if (error) dbError(error, 'load allowances')
  const counted = new Map((data ?? []).map(r => [r.action as string, Number(r.used)]))
  if (trial) counted.set('topic_ideas', s.trialIdeasUsed)

  const actions = {} as ActionUsage['actions']
  for (const action of ACTION_IDS) {
    // A button of a module the account does not hold has nothing to give, like every button without a plan.
    const size = actionSize(action, s.sizes)
    const limit = !allowed || !size ? 0 : s.unlimited ? UNLIMITED : actionLimit(action, size, trial)
    const used = counted.get(action) ?? 0
    actions[action] = { action, label: actionLabel(action), used, limit, left: Math.max(0, limit - used) }
  }
  return { allowed, trial, unlimited: s.unlimited, plan: s.sizes.account, period, resetsOn: trial ? null : actionResetDay(period), actions }
}
