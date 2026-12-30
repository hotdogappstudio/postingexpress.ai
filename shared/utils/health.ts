/**
 * System health: what can go wrong in a scan, how staff read it, and when it becomes an open issue with a number in
 * the admin menu. The server writes one row per problem into `health_events` (see server/services/health.service.ts);
 * the admin page at /admin/health shows them.
 *
 * Two kinds of problem:
 * - `failed`: the customer saw "scan failed".
 * - `degraded`: the scan finished, but one part of the report is missing or shorter and carries a notice.
 */
export type HealthSeverity = 'failed' | 'degraded'

export const HEALTH_CAUSES = {
  site_unreachable: {
    severity: 'failed', label: 'Customer’s website could not be opened', part: 'Their website',
    meaning: 'The address did not answer, is not a public website, or blocked us. This is about their website, not our service.',
    todo: 'Nothing to fix on our side. If one customer keeps hitting it, ask them to check the address or whether their host blocks visitors.'
  },
  timeout: {
    severity: 'failed', label: 'Scan never finished (stopped after 20 minutes)', part: 'Our server',
    meaning: 'The scan stopped half-way without an error: the server ran out of time or was restarted. The customer sees "took too long".',
    todo: 'Open the scan to see which step it was on. If it is always the AI step, the scan is too big for the server’s time limit.'
  },
  crash: {
    severity: 'failed', label: 'Scan stopped on an unexpected error', part: 'Our code',
    meaning: 'Something broke that the scan does not know how to carry on from. The customer sees "We couldn’t finish scanning".',
    todo: 'Send the error text and the scan to the developer.'
  },
  pagespeed: {
    severity: 'degraded', label: 'Google speed test did not answer', part: 'Google PageSpeed',
    meaning: 'Page speed in the report is estimated from load time instead of measured by Google.',
    todo: 'A few a day are normal (Google cannot test every website). Many in a row: check the PageSpeed key and its daily quota in Google Cloud.'
  },
  keywords: {
    severity: 'degraded', label: 'Keyword data missing', part: 'DataForSEO',
    meaning: 'The report has no search volumes or rankings.',
    todo: 'Read the error: an account problem (login, credit) is fixed in DataForSEO; anything else usually passes by itself.'
  },
  backlinks: {
    severity: 'degraded', label: 'Backlink data missing', part: 'DataForSEO',
    meaning: 'The report has no backlink numbers.',
    todo: 'Read the error: an account problem (login, credit) is fixed in DataForSEO; anything else usually passes by itself.'
  },
  rival_gap: {
    severity: 'degraded', label: 'Competitor gap missing', part: 'DataForSEO',
    meaning: 'None of the competitor websites the customer named could be looked up, so the Google Search tab has no Competitor gap list.',
    todo: 'Read the error: an account problem (login, credit) is fixed in DataForSEO; "Invalid Field" means the customer typed something that is not a website address; anything else usually passes by itself.'
  },
  ai_unavailable: {
    severity: 'degraded', label: 'AI is switched off for every scan', part: 'OpenRouter account',
    meaning: 'OpenRouter refused our key or has no credit left, so no scan can ask the AI assistants or write its analysis.',
    todo: 'Top up or fix the key in OpenRouter now. Every scan is affected until then.'
  },
  ai_no_answers: {
    severity: 'degraded', label: 'No AI assistant answered', part: 'AI assistants',
    meaning: 'The scan asked its questions and got no usable answer from any assistant, so AI mentions were not measured.',
    todo: 'Read the error. If it names the helper model (it writes the questions and reads the answers), consider switching that model.'
  },
  ai_engine: {
    severity: 'degraded', label: 'One AI assistant failed most of its answers', part: 'AI assistants',
    meaning: 'At least half of the questions to this assistant’s model failed, so its numbers in the report rest on few answers.',
    todo: 'If it keeps happening for the same model, switch that assistant to another model in server/services/scan/models.ts.'
  },
  ai_cut_short: {
    severity: 'degraded', label: 'AI questions stopped early', part: 'Our limits',
    meaning: 'The scan reached its time or spending limit before every question was asked, so the AI results cover fewer answers.',
    todo: 'Now and then is fine. Often for one plan: its scan is too big for the time limit or the spending stop is too low.'
  },
  analysis: {
    severity: 'degraded', label: 'Written analysis could not be made', part: 'AI analysis model',
    meaning: 'The report shows our standard advice (or misses its Google or AI part) instead of advice written for this website.',
    todo: 'Read the error. "Cut off" means the model ran out of room; errors that name the model mean it is having a bad day.'
  },
  rag_match: {
    severity: 'degraded', label: 'Landing page passages not matched to questions', part: 'AI helper model',
    meaning: 'The "How AI reads your landing pages" part of the report shows its rule checks only: no list of questions and no suggested rewrites.',
    todo: 'Now and then is fine. Read the error: one about time or spending means the scan had none left; one that names the model means it is having a bad day.'
  }
} as const satisfies Record<string, { severity: HealthSeverity; label: string; part: string; meaning: string; todo: string }>

export type HealthCause = keyof typeof HEALTH_CAUSES
export const HEALTH_CAUSE_IDS = Object.keys(HEALTH_CAUSES) as [HealthCause, ...HealthCause[]]
export const isHealthCause = (v: unknown): v is HealthCause => typeof v === 'string' && Object.hasOwn(HEALTH_CAUSES, v)
export const healthLabel = (cause: string) => (isHealthCause(cause) ? HEALTH_CAUSES[cause].label : cause)

/**
 * When a problem becomes an open issue (and a number in the menu):
 * - `now`: the first time it happens. Our own failures, and account problems that hit every scan until someone acts.
 * - `repeat`: once it has happened in HEALTH_REPEAT scans within HEALTH_WINDOW_HOURS. One slow answer is not news.
 * - `none`: never. It is kept in the log only: the customer's own website, or a data source we chose not to buy.
 */
export type HealthAlert = 'now' | 'repeat' | 'none'
export const HEALTH_REPEAT = 3
export const HEALTH_WINDOW_HOURS = 24

/** A data source we knowingly do not have. It is not news each time a scan says so. */
const SETUP_GAP = /needs the DataForSEO Backlinks plan/i
/** The provider's account needs a person: every scan is affected until someone logs in there. */
const ACCOUNT_PROBLEM = /not connected|rejected|no credit|verif|quota|api key|\b40[123]\b|\b429\b/i

export function healthAlert(cause: HealthCause, error: string | null | undefined = ''): HealthAlert {
  const text = error ?? ''
  if (cause === 'site_unreachable') return 'none'
  if (cause === 'timeout' || cause === 'crash' || cause === 'ai_unavailable') return 'now'
  if (cause === 'keywords' || cause === 'backlinks' || cause === 'rival_gap' || cause === 'pagespeed') {
    if (SETUP_GAP.test(text)) return 'none'
    if (ACCOUNT_PROBLEM.test(text)) return 'now'
  }
  return 'repeat'
}

/** The scan's own messages about the customer's website. They are shown to the customer as they are. */
export const isSiteProblem = (message: string) => /couldn't open|not a public website|Only normal web/.test(message)
/** Why a scan ended as "failed", from the error that stopped it. */
export const scanFailureCause = (message: string): HealthCause => (isSiteProblem(message) ? 'site_unreachable' : 'crash')

/** An assistant counts as failing in one scan when it was asked enough to judge and at least half of it went wrong. */
export const engineFailing = (asked: number, failed: number) => asked >= 4 && failed * 2 >= asked

/** The longest error text that is kept. */
export const HEALTH_ERROR_MAX = 600
/** The longest note staff can leave when they mark an issue as solved. */
export const HEALTH_NOTE_MAX = 500

/** How often the number in the admin menu is read again, in milliseconds. */
export const HEALTH_BUBBLE_EVERY_MS = 2 * 60_000
/** The periods the health page reports on, in hours. */
export const HEALTH_PERIODS = [{ hours: 24, label: 'Last 24 hours' }, { hours: 168, label: 'Last 7 days' }] as const
