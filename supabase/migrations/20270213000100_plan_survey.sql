-- The plan survey ("Help me choose"): a few questions on the price cards and in the sign-up box that end in a
-- suggestion of plans and sizes (SEO & GEO Scan, AI Content, or both). Every finished survey is kept here, and
-- later what that customer really took, so the admin area can say whether the survey helps: a customer who takes
-- something else than what was suggested decided by themselves. The questions and the rules are in
-- shared/utils/planSurvey.ts, the code in server/services/planSurvey.service.ts.
--
-- Only adds one table. Nothing that exists is changed, and no row is rewritten.

-- One row for every finished survey. No name, no email address and no IP address: a survey belongs to nobody until
-- the person who finished it starts a plan, and then only to the account.
-- Server-only: Row Level Security on with no policies, so only the server (service key) reads or writes.
--
--   version            which set of questions was asked (SURVEY_VERSION): numbers are only compared within one version
--   answers            the answer to each question that was asked: {"goal": "both", "sites": "starter", ...}
--   suggested_scan     the size suggested for SEO & GEO Scan: 'starter' (Explore), 'growth', 'agency' (Accelerate),
--                      or empty when that plan was not suggested
--   suggested_content  the same for AI Content
--   used               the visitor pressed "Use these plans" (the other button is "I will choose myself")
--   place              where the survey was opened: 'cards' (the price cards) or 'signup' (the sign-up box)
--   language           the language the website was shown in ('en', 'jp', ...)
--   country            the visitor's country, two letters, or empty when unknown
--   device             'desktop', 'mobile' or 'tablet'
--   test               finished on a developer's computer: left out of the numbers
--   account_id         the account that went on to start a plan from the same browser, written when it starts the
--                      payment (linked_at). Empty for a visitor who never started one.
--   picked_scan, picked_content, picked_cycle
--                      what that account really took when its trial or plan started (picked_at): the sizes, and
--                      'monthly' or 'yearly'. Written once, never changed afterwards.
create table public.plan_surveys (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  version           text not null,
  answers           jsonb not null,
  suggested_scan    text check (suggested_scan in ('starter', 'growth', 'agency')),
  suggested_content text check (suggested_content in ('starter', 'growth', 'agency')),
  used              boolean not null default false,
  place             text not null check (place in ('cards', 'signup')),
  language          text not null default 'en',
  country           text not null default '',
  device            text not null default 'desktop',
  test              boolean not null default false,
  account_id        uuid references auth.users on delete set null,
  linked_at         timestamptz,
  picked_scan       text check (picked_scan in ('starter', 'growth', 'agency')),
  picked_content    text check (picked_content in ('starter', 'growth', 'agency')),
  picked_cycle      text check (picked_cycle in ('monthly', 'yearly')),
  picked_at         timestamptz,
  -- A survey always suggests something.
  check (suggested_scan is not null or suggested_content is not null)
);
create index plan_surveys_created_idx on public.plan_surveys (created_at desc);
create index plan_surveys_account_idx on public.plan_surveys (account_id) where account_id is not null;
alter table public.plan_surveys enable row level security;
