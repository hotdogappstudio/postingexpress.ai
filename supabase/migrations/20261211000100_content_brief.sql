-- What the AI writer knows about each website before it picks topics:
-- `profile`: what the business sells, read by AI from the website (pages and product catalogue).
-- `brief`:   what the owner wants written: core product, focus for the next 30 days, customers, things to avoid.
-- RLS is on with no policies: the browser reads and writes this through the server only.
create table public.site_content_profiles (
  site_id          uuid primary key references public.sites on delete cascade,
  user_id          uuid not null references auth.users on delete cascade,
  profile          jsonb,
  profiled_at      timestamptz,
  brief            jsonb,
  brief_updated_at timestamptz,
  updated_at       timestamptz not null default now()
);
alter table public.site_content_profiles enable row level security;

-- Why the planner picked each topic, shown to the owner.
alter table public.articles add column reason text;
