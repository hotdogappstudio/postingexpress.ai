/**
 * The plan survey a visitor finished in this browser ("Help me choose my plan", app/components/PlanSurvey.vue). The server
 * keeps each finished survey and gives back its id; the browser remembers it here, and hands it over when the same
 * visitor goes on to start a trial or a plan, so the admin area can compare what the survey suggested with what
 * was taken (shared/utils/planSurvey.ts). Nothing else is kept, and a browser that keeps nothing simply is not
 * compared.
 */
const KEY = 'postingexpress-plan-survey'
/** A survey older than this no longer says anything about a plan that is started now. */
const KEPT_DAYS = 30

export function rememberPlanSurvey(id: string) {
  if (!import.meta.client) return
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, at: Date.now() }))
  } catch { /* the browser keeps nothing (private mode) */ }
}

/** The id of the survey this browser finished last, for the request that starts a trial or a plan. */
export function planSurveyId(): string | undefined {
  if (!import.meta.client) return undefined
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { id?: unknown, at?: unknown } | null
    if (typeof kept?.id !== 'string' || typeof kept.at !== 'number') return undefined
    return Date.now() - kept.at < KEPT_DAYS * 864e5 ? kept.id : undefined
  } catch {
    return undefined
  }
}
