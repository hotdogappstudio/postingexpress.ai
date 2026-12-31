-- Who may open the tables at all.
--
-- The migrations before this one were written for a Supabase project that gave its API roles access to every new
-- table by itself. This project does not: its tables were made without any access, so the website's own server was
-- refused too ("permission denied for table ..."). From here on access is written down, never assumed.
--
--   service_role   the website's server (NUXT_SUPABASE_SERVICE_KEY). It checks who is asking before it reads or writes.
--   authenticated  a logged-in customer's own session (useServerSupabase in server/utils/supabase.ts). Row Level
--                  Security decides which rows; the list below decides which tables.
--   anon           a visitor who is not logged in: nothing.

grant usage on schema public to service_role, authenticated;

-- ---------- The server ----------
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
-- And everything later migrations add.
alter default privileges in schema public grant all on tables    to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;

-- ---------- Visitors and logged-in customers ----------
-- Start from nothing: TRUNCATE, for one, is not held back by Row Level Security.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- Only the tables that have a policy for the customer's own rows. A new table a customer's session reads needs a
-- line like this in its own migration.
grant select on
  public.profiles, public.subscriptions, public.account_members, public.account_settings,
  public.sites, public.site_fix_status, public.site_code_consent,
  public.scans, public.scan_pages, public.ai_mentions,
  public.articles, public.billing_events, public.credit_balances
to authenticated;
-- The one thing a customer's session writes: their own name (updateAccount in server/services/account.service.ts).
grant update (full_name) on public.profiles to authenticated;
-- The policies of those tables ask this function.
grant execute on function public.is_account_member(uuid) to authenticated;
