-- Customers may read their websites but no longer write them directly. Every change goes through the server, which
-- checks the plan (how many websites, how many articles a month) and makes the embed code. The old rule let a logged-in
-- person write the row straight through the database's own web address and skip those checks. The server writes with
-- the service key, which this rule does not affect.
drop policy if exists "manage own sites" on public.sites;
create policy "read own sites" on public.sites for select using ((select auth.uid()) = user_id);
