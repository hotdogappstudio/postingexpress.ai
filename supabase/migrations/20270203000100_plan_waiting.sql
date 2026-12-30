-- A move to a smaller plan waits for the renewal. The customer has paid for the bigger plan until the period ends, so
-- they keep it, and the smaller plan and its price start on the renewal day. Nothing is refunded.
--   pending_plan  the smaller plan that is waiting (empty: nothing is waiting)
--   pending_from  the day it starts: the end of the period it was asked in
-- `plan` stays the plan the account really has, so everything that reads it (limits, allowances, reports) needs no change.
-- How it is decided and applied: planChangeWaits and waitingPlanHolds in shared/utils/plans.ts.
alter table public.subscriptions
  add column pending_plan public.plan_tier,
  add column pending_from timestamptz;
