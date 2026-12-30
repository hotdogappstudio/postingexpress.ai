import { planSurveyBoard } from '../../../services/planSurvey.service'

/**
 * Subscriptions → Plan survey: the surveys customers finished ("Help me choose my plan"), what each suggested, and what
 * those who started a plan took. `?version=` picks an older set of questions; `?test=1` shows the surveys finished
 * on a developer's computer instead of the real ones.
 */
export default defineEventHandler(async (event): Promise<AdminSurveyBoard> => {
  await requireStaff(event, 'subscriptions.view')
  const query = getQuery(event)
  return planSurveyBoard({ version: typeof query.version === 'string' ? query.version.slice(0, 40) : undefined, tests: query.test === '1' })
})
