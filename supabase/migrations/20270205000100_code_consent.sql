-- Who read the warning above a report's code fixes and typed the word to see them (Level 2 of the report).
-- It is a record of the agreement, not a lock: the code is only ever shown to someone who can read the report.
-- One row per person and website, holding the last wording they agreed to. `user_id` is the account id.
create table public.site_code_consent (
  user_id   uuid not null references auth.users on delete cascade,
  domain    text not null check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  agreed_by uuid not null references auth.users on delete cascade,
  agreed_at timestamptz not null default now(),
  -- CODE_WARNING_VERSION (shared/utils/fixPack.ts): which wording of the warning was on the screen.
  wording   text not null check (char_length(wording) between 1 and 40),
  -- The language the warning was read in (shared/utils/uiLanguages.ts).
  language  text not null check (char_length(language) between 2 and 10),
  primary key (user_id, domain, agreed_by)
);

-- Owners and team members can read the agreements; nobody but the server (service role) can write.
alter table public.site_code_consent enable row level security;
create policy "read own code consent"     on public.site_code_consent for select using ((select auth.uid()) = user_id);
create policy "members read code consent" on public.site_code_consent for select using (public.is_account_member(user_id));
