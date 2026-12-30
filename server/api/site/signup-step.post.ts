import { z } from 'zod'
import { countSignupStep, rememberSignupSite } from '../../services/signup.service'

const body = z.object({
  step: z.enum(SIGNUP_STEPS),
  /** The website being checked. Only used on the plan step, for a logged-in person (see below). */
  domain: z.string().max(300).transform(cleanDomain).optional()
})

// The free check (/scan) says here which step a visitor reached: see shared/utils/signupSteps.ts. Public, because
// most of those visitors have no account yet. Only a count is kept (per hour, country and kind of device).
// On the plan step the person is logged in: the website they were checking is remembered for their account, so the
// one reminder email can lead back to it if they stop here (server/services/signup.service.ts).
export default defineEventHandler(async (event) => {
  rateLimit(event, 'signup-step', 60, 10 * 60_000)
  const { step, domain } = await validateBody(event, body)
  countSignupStep(event, step)
  if (step === 'plan' && domain) {
    const user = await getCurrentUser(event)
    if (user) await rememberSignupSite(event, user.id, domain)
  }
  return { ok: true }
})
