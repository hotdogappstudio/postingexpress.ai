import { z } from 'zod'
import { SURVEY_PLACES } from '../../../shared/utils/planSurvey'
import { markPlanSurveyUsed, savePlanSurvey } from '../../services/planSurvey.service'

const body = z.object({
  /** The survey this run was kept as before (the visitor went back and changed an answer), or the one that was used. */
  id: z.string().uuid().optional(),
  /** The answer to each question, by the question's id. Checked against the questions in the service. */
  answers: z.record(z.string().max(40), z.string().max(40)).optional(),
  place: z.enum(SURVEY_PLACES).optional(),
  /** "Use these plans" was pressed. */
  used: z.literal(true).optional()
})

// The plan survey ("Help me choose my plan", app/components/PlanSurvey.vue) says here that a visitor finished it, and later
// whether they pressed "Use these plans". Public, because most of those visitors have no account yet. What is kept:
// the answers, what they led to, the language, the country and the kind of device (server/services/planSurvey.service.ts).
// The answer is the survey's id, or null when it was not kept. It never fails the visitor: the suggestion on their
// screen was worked out in the browser.
export default defineEventHandler(async (event): Promise<{ id: string | null }> => {
  rateLimit(event, 'plan-survey', 30, 10 * 60_000)
  const input = await validateBody(event, body)
  if (input.used && input.id && !input.answers) {
    await markPlanSurveyUsed(event, input.id)
    return { id: input.id }
  }
  if (!input.answers || !input.place) return { id: null }
  return { id: await savePlanSurvey(event, { id: input.id, answers: input.answers, place: input.place }) }
})
