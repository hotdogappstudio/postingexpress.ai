-- Two emails about a plan, each sent once.
--
-- onboarding_email_at: when the onboarding specialist's introduction went out to an account on Accelerate, the plan
-- that comes with a dedicated onboarding specialist (emailOnboardingIfDue in server/services/billing/fulfil.ts).
-- Empty until then. An account gets it once in its life.
--
-- trial_reminded_for: the end of the free trial that the reminder "your free trial ends in 2 days" was sent for
-- (server/services/trialReminder.service.ts; the Cancellation policy promises that reminder). A trial that staff
-- make longer ends on another day, so it is reminded once more before its new end.
alter table public.subscriptions add column onboarding_email_at timestamptz;
alter table public.subscriptions add column trial_reminded_for timestamptz;

-- Accounts that are on Accelerate today joined before the introduction existed. Only accounts that join from now on
-- get it, so no customer receives an email nobody has read on the live website yet.
update public.subscriptions set onboarding_email_at = now()
where plan = 'agency' and status in ('trialing', 'active', 'past_due');
