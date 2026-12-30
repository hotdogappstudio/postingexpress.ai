-- How the plan's monthly articles are shared between an account's websites. Before this, "Plan my month" gave all
-- that was left of the month to the website it was pressed on, so the other websites found nothing.
-- Each website now keeps its own number and schedule, which "Plan my month" and Autopilot both follow
-- (see shared/utils/articleShare.ts). The server checks that the numbers of an account's websites fit its plan.
alter table public.sites
  -- Articles a month the owner chose for this website. Empty: not chosen, so it gets an equal part of what the
  -- other websites have not taken.
  add column articles_per_month integer check (articles_per_month >= 0),
  -- The days its articles go on: {"type":"weekdays","days":[1,3,5]} (1 = Monday), {"type":"interval","every":7}
  -- or {"type":"daily"}. Empty: spread evenly over what is left of the month, as before.
  add column article_schedule jsonb;
