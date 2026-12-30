-- Billing state (simulated now, Stripe later) and website scans.

-- ---------- Billing ----------
alter table public.subscriptions
  alter column status set default 'free',
  add column provider                 text not null default 'simulated' check (provider in ('simulated', 'stripe')),
  add column provider_customer_id     text,
  add column provider_subscription_id text,
  add column card_brand               text,
  add column card_last4               text check (card_last4 ~ '^[0-9]{4}$'),
  -- Simulated provider only: false makes the next charge fail.
  add column sim_card_ok              boolean not null default true,
  add column cancel_at_period_end     boolean not null default false,
  add column trial_end                timestamptz,
  add column grace_until              timestamptz;

-- Sign-ups so far got a trial without a card; they become free accounts.
update public.subscriptions set status = 'free' where status = 'trialing' and card_last4 is null;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name) values (new.id, new.raw_user_meta_data ->> 'full_name');
  insert into public.subscriptions (user_id, status) values (new.id, 'free');
  return new;
end $$;

create table public.billing_events (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users on delete cascade,
  type         text not null check (type in ('trial_started', 'subscribed', 'renewed', 'payment_failed', 'card_updated', 'canceled', 'expired')),
  plan         public.plan_tier,
  amount_cents integer not null default 0,
  card_last4   text,
  created_at   timestamptz not null default now()
);
create index billing_events_user_idx on public.billing_events (user_id, created_at desc);
alter table public.billing_events enable row level security;
create policy "read own billing events" on public.billing_events for select using ((select auth.uid()) = user_id);

create function public.plan_price_cents(p public.plan_tier, cycle text) returns integer
language sql immutable set search_path = '' as $$
  select case p
    when 'starter' then case cycle when 'yearly' then 46800 else 4900 end
    when 'growth'  then case cycle when 'yearly' then 94800 else 9900 end
    else                case cycle when 'yearly' then 238800 else 24900 end
  end
$$;

-- Simulated auto-renewal, run hourly by the server (and by scripts/billing-sim.mjs).
-- Due and card OK: renew the same day. Due and card declined: past_due with 3 days of grace.
-- Grace over: canceled. Returns the number of subscriptions changed.
create function public.process_billing_renewals() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  changed integer := 0;
begin
  for r in
    select * from public.subscriptions
    where provider = 'simulated' and status in ('trialing', 'active') and current_period_end <= now()
    for update
  loop
    if r.cancel_at_period_end then
      update public.subscriptions set status = 'canceled', updated_at = now() where user_id = r.user_id;
      insert into public.billing_events (user_id, type, plan) values (r.user_id, 'canceled', r.plan);
    elsif r.sim_card_ok then
      update public.subscriptions
        set status = 'active', grace_until = null, updated_at = now(),
            current_period_end = r.current_period_end + case r.billing_cycle when 'yearly' then interval '1 year' else interval '1 month' end
        where user_id = r.user_id;
      insert into public.billing_events (user_id, type, plan, amount_cents, card_last4)
        values (r.user_id, 'renewed', r.plan, public.plan_price_cents(r.plan, r.billing_cycle), r.card_last4);
    else
      update public.subscriptions set status = 'past_due', grace_until = now() + interval '3 days', updated_at = now()
        where user_id = r.user_id;
      insert into public.billing_events (user_id, type, plan, amount_cents, card_last4)
        values (r.user_id, 'payment_failed', r.plan, public.plan_price_cents(r.plan, r.billing_cycle), r.card_last4);
    end if;
    changed := changed + 1;
  end loop;

  for r in
    select * from public.subscriptions
    where provider = 'simulated' and status = 'past_due' and grace_until <= now()
    for update
  loop
    update public.subscriptions set status = 'canceled', updated_at = now() where user_id = r.user_id;
    insert into public.billing_events (user_id, type, plan) values (r.user_id, 'expired', r.plan);
    changed := changed + 1;
  end loop;

  return changed;
end $$;
revoke all on function public.process_billing_renewals() from public, anon, authenticated;

-- ---------- Scans ----------
create type public.scan_level  as enum ('free', 'full');
create type public.scan_status as enum ('queued', 'running', 'done', 'failed');

create table public.scans (
  id               uuid primary key default gen_random_uuid(),
  -- Empty while a visitor's free scan waits to be claimed after sign-up.
  user_id          uuid references auth.users on delete cascade,
  site_id          uuid references public.sites on delete set null,
  domain           text not null check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  level            public.scan_level  not null,
  status           public.scan_status not null default 'queued',
  progress         smallint not null default 0 check (progress between 0 and 100),
  stage            text,
  live             jsonb,
  scores           jsonb,
  report           jsonb,
  cost_usd         numeric(10, 4) not null default 0,
  error            text,
  claim_token_hash text,
  created_at       timestamptz not null default now(),
  started_at       timestamptz,
  finished_at      timestamptz
);
create index scans_user_idx   on public.scans (user_id, created_at desc);
create index scans_domain_idx on public.scans (domain, level, created_at desc);
create index scans_claim_idx  on public.scans (claim_token_hash) where claim_token_hash is not null;

create table public.scan_pages (
  id          bigint generated always as identity primary key,
  scan_id     uuid not null references public.scans on delete cascade,
  url         text not null,
  status_code smallint,
  depth       smallint,
  data        jsonb not null
);
create index scan_pages_scan_idx on public.scan_pages (scan_id);

create table public.ai_mentions (
  id         bigint generated always as identity primary key,
  scan_id    uuid not null references public.scans on delete cascade,
  engine     text not null,
  question   text not null,
  run        smallint not null,
  mentioned  boolean not null,
  cited      boolean not null default false,
  position   smallint,
  sentiment  text check (sentiment in ('positive', 'neutral', 'negative')),
  cited_urls text[] not null default '{}',
  competitors text[] not null default '{}',
  answer     text
);
create index ai_mentions_scan_idx on public.ai_mentions (scan_id);

-- Owners can read their own scans; nobody but the server (service role) can write.
alter table public.scans       enable row level security;
alter table public.scan_pages  enable row level security;
alter table public.ai_mentions enable row level security;

create policy "read own scans" on public.scans for select using ((select auth.uid()) = user_id);
create policy "read own scan pages" on public.scan_pages for select
  using (exists (select 1 from public.scans s where s.id = scan_id and s.user_id = (select auth.uid())));
create policy "read own ai mentions" on public.ai_mentions for select
  using (exists (select 1 from public.scans s where s.id = scan_id and s.user_id = (select auth.uid())));
