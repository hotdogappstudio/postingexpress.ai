-- Fixes from the fix pack that someone on the account ticked as done.
-- The fix pack itself is rebuilt from the latest scan, so only the ticks are stored. `user_id` is the account id.
create table public.site_fix_status (
  user_id  uuid not null references auth.users on delete cascade,
  domain   text not null check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  fix_key  text not null check (char_length(fix_key) between 1 and 300),
  done_by  uuid references auth.users on delete set null,
  done_at  timestamptz not null default now(),
  primary key (user_id, domain, fix_key)
);

-- Owners and team members can read the ticks; nobody but the server (service role) can write.
alter table public.site_fix_status enable row level security;
create policy "read own fix status"     on public.site_fix_status for select using ((select auth.uid()) = user_id);
create policy "members read fix status" on public.site_fix_status for select using (public.is_account_member(user_id));
