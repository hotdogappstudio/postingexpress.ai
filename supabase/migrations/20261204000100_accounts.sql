-- Accounts: profiles, subscriptions (plan), sites.

create type public.plan_tier  as enum ('starter', 'growth', 'agency');
create type public.sub_status as enum ('trialing', 'active', 'past_due', 'canceled');

create table public.profiles (
  id         uuid primary key references auth.users on delete cascade,
  full_name  text,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  user_id            uuid primary key references auth.users on delete cascade,
  plan               public.plan_tier  not null default 'starter',
  status             public.sub_status not null default 'trialing',
  billing_cycle      text not null default 'monthly' check (billing_cycle in ('monthly', 'yearly')),
  current_period_end timestamptz not null default now() + interval '7 days',
  updated_at         timestamptz not null default now()
);

create table public.sites (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  domain     text not null check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  created_at timestamptz not null default now(),
  unique (user_id, domain)
);
create index sites_user_id_idx on public.sites (user_id);

alter table public.profiles      enable row level security;
alter table public.subscriptions enable row level security;
alter table public.sites         enable row level security;

create policy "read own profile"   on public.profiles for select using ((select auth.uid()) = id);
create policy "update own profile" on public.profiles for update using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
-- Users can read their plan but never change it; only the service role (billing webhook) writes here.
create policy "read own plan"      on public.subscriptions for select using ((select auth.uid()) = user_id);
create policy "manage own sites"   on public.sites for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name) values (new.id, new.raw_user_meta_data ->> 'full_name');
  insert into public.subscriptions (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill users created before this migration ran.
insert into public.profiles (id, full_name)
select id, raw_user_meta_data ->> 'full_name' from auth.users
on conflict (id) do nothing;

insert into public.subscriptions (user_id)
select id from auth.users
on conflict (user_id) do nothing;
