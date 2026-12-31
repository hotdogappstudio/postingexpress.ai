import { getMe } from '../../services/account.service'
import { useBilling } from '../../services/billing'
import { emailOnboardingIfDue, emailTrialStarted } from '../../services/billing/fulfil'
import { openReadingFor } from '../../services/content/reading'
import { linkPlanSurvey, recordSurveyPick } from '../../services/planSurvey.service'
import { ensureSite } from '../../services/sites.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'billing.plan')
  rateLimit(event, 'billing', 10, 10 * 60_000)
  const input = await validateBody(event, startTrialSchema)
  await useBilling().startTrial(ws.accountId, input)
  // The plan survey this visitor finished before ("Help me choose my plan"): it belongs to the account now, and what the
  // account just took is written next to it, for the comparison in the admin area. Neither can stop the trial.
  if (input.modules) {
    await linkPlanSurvey(ws.accountId, input.surveyId)
    await recordSurveyPick(ws.accountId, input.modules, input.cycle)
  }
  await logActivity(event, ws, 'plan.start', `Started the ${input.modules ? pickName(input.modules) : input.plan ? PLANS[input.plan].name : ''} plan`)
  // The visitor already told us their website before signing up, so it is ready on the dashboard.
  if (input.domain) await ensureSite(event, ws.accountId, input.domain)
  // An account that took AI Content without SEO & GEO Scan never runs a full scan: its website is read instead, and
  // that first reading starts here, behind this answer, so it is under way before the dashboard is opened. It starts
  // nothing for a website that works from full scans, records its cost as every reading does (see runContentReading),
  // and never stops the trial: the dashboard and the hourly round start it too.
  if (SEO_FEATURES_LIVE && input.domain) await openReadingFor(event, ws, input.domain).catch(err => console.warn('[billing] first content reading not started:', (err as Error).message))
  const me = await getMe(event, ws.user)
  // Test-mode billing only gets here (with Stripe the trial starts on Stripe's page, and fulfil.ts sends this email).
  // An account that is on a trial now has just started it: a running plan is refused above. The email never stops the trial.
  const { account } = me
  if (account.status === 'trialing' && account.trialEnd) {
    await emailTrialStarted(ws.accountId, {
      plan: account.plan, pick: account.billingModel === 'modules' ? pickOf(account.modules) : null, cycle: account.billingCycle, trialEnd: account.trialEnd,
      cardBrand: account.card?.brand ?? null, cardLast4: account.card?.last4 || null, discount: account.discount
    }, null).catch(err => console.error('[billing] trial email failed:', (err as Error).message))
  }
  // A plan with an onboarding specialist gets his introduction, once (test-mode billing again: with Stripe, fulfil.ts
  // sends it when Stripe confirms the plan). It never stops the trial either.
  await emailOnboardingIfDue(ws.accountId).catch(err => console.error('[billing] onboarding email failed:', (err as Error).message))
  return me
})
