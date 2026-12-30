import type { H3Event } from 'h3'
import type { ModulePick } from '../../shared/utils/modules'
import {
  SURVEY_VERSION, cleanSurveyAnswers, surveyReport, surveySuggestion, type SurveyAnswers, type SurveyFact, type SurveyPlace, type SurveyReport
} from '../../shared/utils/planSurvey'
import { SURVEY_IN_DATABASE } from '../utils/standing'
import { requestUiLanguage } from '../utils/phrases'

/**
 * The plan survey ("Help me choose my plan", shared/utils/planSurvey.ts), seen from the server. Every finished survey is
 * kept, with what it suggested; when the same visitor goes on to start a plan, the survey is tied to that account,
 * and what the account really took is written next to it. The admin area reads the two side by side: a customer
 * who takes something else than what was suggested decided by themselves, so the survey did not help them.
 *
 * What is kept about a visitor: the answers, the language, the country and the kind of device. No name, no email
 * address, no IP address. The table and its columns are explained in the `plan_survey` migration.
 *
 * One rule for everything here: the survey is a help, never a gate. Nothing in this file may stop a visitor from
 * seeing a suggestion, or a customer from starting a plan: every failure is written to the log and swallowed.
 */

const COLUMNS = 'id, created_at, version, answers, suggested_scan, suggested_content, used, place, language, country, device, account_id, picked_scan, picked_content, picked_at' as const
const table = (event?: H3Event) => useAdminSupabase(event).from('plan_surveys')
const size = (v: unknown): PlanId | null => (isPlanId(v) ? v : null)

/**
 * Keeps a finished survey and returns its id, or null when it was not kept (a robot, answers that are not complete,
 * the table not there yet, the database not answering). The suggestion is worked out here, from the answers: what a
 * browser says it suggested is never trusted.
 *
 * `id` is the survey this run was kept as before: the visitor went back on the last screen and changed an answer.
 * It is written over, as long as it belongs to no account yet, so one run stays one survey.
 */
export async function savePlanSurvey(event: H3Event, input: { id?: string; answers: unknown; place: SurveyPlace }): Promise<string | null> {
  if (!SURVEY_IN_DATABASE) return null
  try {
    const userAgent = getRequestHeader(event, 'user-agent')
    if (isRobotAgent(userAgent)) return null
    const answers = cleanSurveyAnswers(input.answers)
    const suggested = surveySuggestion(answers)
    if (!answers || !suggested) return null
    const values = { version: SURVEY_VERSION, answers, suggested_scan: suggested.scan, suggested_content: suggested.content, used: false, place: input.place }
    if (input.id) {
      const { data, error } = await table(event).update(values).eq('id', input.id).is('account_id', null).select('id')
      if (error) throw new Error(error.message)
      if (data.length) return input.id
    }
    const { data, error } = await table(event).insert({
      ...values, language: requestUiLanguage(event),
      country: cleanCountry(getRequestHeader(event, 'x-vercel-ip-country')) || '',
      device: deviceOf(userAgent),
      // Finished on a developer's local copy: kept, and left out of the numbers.
      test: import.meta.dev
    }).select('id').single()
    if (error) throw new Error(error.message)
    return data.id as string
  } catch (err) {
    console.warn('[survey] save', (err as Error).message)
    return null
  }
}

/** The visitor pressed "Use these plans" on the last screen. */
export async function markPlanSurveyUsed(event: H3Event, id: string): Promise<void> {
  if (!SURVEY_IN_DATABASE) return
  try {
    const { error } = await table(event).update({ used: true }).eq('id', id)
    if (error) throw new Error(error.message)
  } catch (err) {
    console.warn('[survey] used', (err as Error).message)
  }
}

/**
 * The visitor who finished this survey is starting a plan: from now on the survey belongs to their account. Called
 * when the payment is started (the Stripe page is opened, or the card form is sent), because that is the last
 * moment the browser can say which survey was its own.
 *
 * An account has one survey waiting for a plan at a time, its newest: an older one it never started a plan after is
 * let go again. A survey that belongs to another account already (two people, one browser) is left alone.
 */
export async function linkPlanSurvey(accountId: string, surveyId: string | undefined): Promise<void> {
  if (!SURVEY_IN_DATABASE || !surveyId) return
  try {
    const { error } = await table().update({ account_id: accountId, linked_at: new Date().toISOString() }).eq('id', surveyId).is('account_id', null)
    if (error) throw new Error(error.message)
    const { data: own, error: readError } = await table().select('id').eq('id', surveyId).eq('account_id', accountId).is('picked_at', null).maybeSingle()
    if (readError) throw new Error(readError.message)
    if (!own) return
    const { error: looseError } = await table().update({ account_id: null, linked_at: null }).eq('account_id', accountId).is('picked_at', null).neq('id', surveyId)
    if (looseError) throw new Error(looseError.message)
  } catch (err) {
    console.warn('[survey] link', accountId, (err as Error).message)
  }
}

/**
 * The account's trial or plan has started with these plans: they are written next to the survey its owner finished
 * before (see linkPlanSurvey). Written once: what a customer changes later is no longer an answer to the survey.
 * An account without a survey is the usual case, and nothing happens.
 */
export async function recordSurveyPick(accountId: string, pick: ModulePick, cycle: BillingCycle): Promise<void> {
  if (!SURVEY_IN_DATABASE) return
  try {
    const { error } = await table().update({ picked_scan: pick.scan, picked_content: pick.content, picked_cycle: cycle, picked_at: new Date().toISOString() })
      .eq('account_id', accountId).is('picked_at', null)
    if (error) throw new Error(error.message)
  } catch (err) {
    console.warn('[survey] pick', accountId, (err as Error).message)
  }
}

// ---------- The admin area ----------

/** The database hands out this many rows at a time. */
const PAGE = 1000
/** More surveys than this are not read in one go: the report then says it is about the newest ones. */
const MOST = 20_000

/**
 * What the admin area shows (Subscriptions → Plan survey): how many finished the survey, what it suggested, what
 * those who started a plan took, and how often each answer was given. `tests` shows the surveys finished on a
 * developer's computer instead of the real ones.
 */
export async function planSurveyBoard(opts: { version?: string; tests?: boolean } = {}): Promise<AdminSurveyBoard> {
  if (!SURVEY_IN_DATABASE) return { ready: false, tests: opts.tests === true, cut: false, ...surveyReport([], opts.version) }
  const facts: SurveyFact[] = []
  let cut = false
  // The database hands out 1000 rows at a time.
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await table().select(COLUMNS).eq('test', opts.tests === true)
      .order('created_at', { ascending: false }).order('id').range(from, from + PAGE - 1)
    if (error) throw new Error(`plan surveys: ${error.message}`)
    for (const row of data ?? []) {
      facts.push({
        id: row.id, at: row.created_at, version: row.version, answers: (row.answers ?? {}) as SurveyAnswers,
        suggested: { scan: size(row.suggested_scan), content: size(row.suggested_content) },
        used: row.used === true, place: row.place, language: row.language, country: row.country, device: row.device,
        linked: !!row.account_id,
        picked: row.picked_at ? { scan: size(row.picked_scan), content: size(row.picked_content) } : null
      })
    }
    if ((data ?? []).length < PAGE) break
    if (facts.length >= MOST) { cut = true; break }
  }
  const report: SurveyReport = surveyReport(facts, opts.version)
  return { ready: true, tests: opts.tests === true, cut, ...report }
}
