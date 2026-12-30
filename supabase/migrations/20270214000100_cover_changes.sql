-- Websites are counted per plan (see shared/utils/planCover.ts). When SEO & GEO Scan or AI Content works on fewer
-- websites than the account has, the customer chooses which ones on the Plan & billing page (the marks
-- `sites.scan_covered` and `sites.content_covered`, from the migration of 9 February 2027).
--
-- Taking a covered website off a plan is allowed once in each allowance month for each plan, so a small plan cannot
-- be moved from website to website to do the work of a bigger one. This file adds where that is remembered. Putting
-- a website on a plan that has room is never limited, and neither are the people of the team.
--
-- Adds columns: no column is changed or removed, no row is rewritten, and no table, function or policy is touched.
-- Both columns are empty on every row until a customer takes a website off a plan, and empty means "not done yet":
-- nothing changes for any account, and an account on one of the plans sold before the modules never gets a value.
-- Customers cannot write the `subscriptions` table (they can only read their own row): only the server writes
-- these, with its own access.
--
-- The server reads and writes them only once COVER_IN_DATABASE in server/utils/standing.ts is set to true, in the
-- change that applies this file. Until then taking a website off a plan is not limited.

--   scan_sites_changed_at     when a covered website was last taken off SEO & GEO Scan
--   content_sites_changed_at  when a covered website was last taken off AI Content (Social Publish works on the
--                             websites of AI Content, so it has no date of its own)
-- A website can be taken off the plan again from the first day of the next calendar month (UTC), the month the
-- account's articles and its other monthly allowances are counted in (see coverOpensOn in planCover.ts).
alter table public.subscriptions
  add column scan_sites_changed_at timestamptz,
  add column content_sites_changed_at timestamptz;
