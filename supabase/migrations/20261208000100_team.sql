-- Teams: several logins share one account.
-- The account id is the id of the person who signed up first (the super admin), so every table that already
-- has a `user_id` keeps working unchanged: for a team member the server reads and writes that owner's rows.

-- ---------- Members ----------
create table public.account_members (
  id                uuid primary key default gen_random_uuid(),
  account_id        uuid not null references auth.users on delete cascade,
  -- Empty until the invite is accepted.
  user_id           uuid references auth.users on delete cascade,
  email             text not null,
  name              text,
  role              text not null check (role in ('owner', 'admin', 'manager', 'editor', 'viewer', 'custom')),
  permissions       text[] not null default '{}',
  status            text not null default 'invited' check (status in ('invited', 'active', 'disabled')),
  invite_token_hash text,
  invite_expires_at timestamptz,
  invited_by        uuid references auth.users on delete set null,
  created_at        timestamptz not null default now()
);
-- One account per person, and an email can sit on only one seat in the whole system.
create unique index account_members_user_idx  on public.account_members (user_id) where user_id is not null;
create unique index account_members_email_idx on public.account_members (lower(email));
create unique index account_members_token_idx on public.account_members (invite_token_hash) where invite_token_hash is not null;
create index account_members_account_idx on public.account_members (account_id);

alter table public.account_members enable row level security;
create policy "read own seat" on public.account_members for select using ((select auth.uid()) = user_id);

-- True when the logged-in person has an active seat on the account.
create function public.is_account_member(acct uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.account_members m
    where m.account_id = acct and m.user_id = (select auth.uid()) and m.status = 'active'
  )
$$;

-- Team members can read what the account owns. Writes always go through the server, after a permission check.
create policy "members read sites"          on public.sites          for select using (public.is_account_member(user_id));
create policy "members read plan"           on public.subscriptions  for select using (public.is_account_member(user_id));
create policy "members read scans"          on public.scans          for select using (public.is_account_member(user_id));
create policy "members read billing events" on public.billing_events for select using (public.is_account_member(user_id));
create policy "members read scan pages"     on public.scan_pages     for select
  using (exists (select 1 from public.scans s where s.id = scan_id and public.is_account_member(s.user_id)));
create policy "members read ai mentions"    on public.ai_mentions    for select
  using (exists (select 1 from public.scans s where s.id = scan_id and public.is_account_member(s.user_id)));

-- ---------- Sign-up: the first person on an account is its owner ----------
-- Invited people are created with `invited_to` in their metadata. They join that account instead of getting their own.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name) values (new.id, new.raw_user_meta_data ->> 'full_name');
  if new.raw_user_meta_data ->> 'invited_to' is null then
    insert into public.subscriptions (user_id, status) values (new.id, 'free');
    insert into public.account_members (account_id, user_id, email, role, status)
      values (new.id, new.id, coalesce(new.email, ''), 'owner', 'active');
  end if;
  return new;
end $$;

-- Everyone who signed up before this migration is the owner of their own account.
insert into public.account_members (account_id, user_id, email, role, status)
select u.id, u.id, coalesce(u.email, ''), 'owner', 'active'
from auth.users u
where exists (select 1 from public.subscriptions s where s.user_id = u.id)
on conflict do nothing;

-- ---------- Account settings ----------
create table public.account_settings (
  account_id        uuid primary key references auth.users on delete cascade,
  business_name     text not null default '',
  industry          text not null default '',
  country           text not null default '',
  language          text not null default 'en',
  timezone          text not null default 'UTC',
  brand_voice       text not null default '',
  autopilot_default boolean not null default true,
  require_approval  boolean not null default false,
  report_recipients text[] not null default '{}',
  notifications     jsonb not null default '{"weeklyReport":true,"scanDone":true,"rankingDrops":true,"newReviews":true,"paymentAlerts":true}',
  updated_at        timestamptz not null default now()
);
alter table public.account_settings enable row level security;
create policy "members read settings" on public.account_settings for select using (public.is_account_member(account_id));

-- ---------- Activity log ----------
-- Who changed what. Only the server reads and writes it.
create table public.audit_log (
  id          bigint generated always as identity primary key,
  account_id  uuid not null references auth.users on delete cascade,
  actor_id    uuid,
  actor_email text,
  action      text not null,
  detail      text not null default '',
  created_at  timestamptz not null default now()
);
create index audit_log_account_idx on public.audit_log (account_id, created_at desc);
alter table public.audit_log enable row level security;

-- ---------- Billing: plan changes ----------
alter table public.billing_events drop constraint billing_events_type_check;
alter table public.billing_events add constraint billing_events_type_check
  check (type in ('trial_started', 'subscribed', 'renewed', 'payment_failed', 'card_updated', 'canceled', 'expired', 'plan_changed'));
