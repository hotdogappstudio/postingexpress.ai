-- The early announcement of the new plans. Decided by the owner on 30 December 2026: before the separate plans
-- (SEO & GEO Scan, AI Content) start on 1 January 2027, everybody is told once what happens on that day. A customer
-- on one of the plans sold before gets "Coming on ...: SEO & GEO Scan and AI Content as separate plans, at lower
-- prices" with the paragraph that fits them; everybody else with a login gets the same news without that paragraph.
-- Who gets which is decided in server/services/planNotice.service.ts (runPlanAnnouncements), when in
-- shared/utils/planSwitch.ts (planMailDue).
--
-- Adds one column: no column is changed or removed, no row is rewritten, and no table, function or policy is touched.
-- The column is empty on every row, and empty means "not announced yet": nothing changes for any account. Customers
-- cannot write the `subscriptions` table (they can only read their own row): only the server writes it, with its
-- own access.
--
-- The server reads and writes it only once SWITCH_ANNOUNCEMENT_IN_DATABASE in server/utils/standing.ts is set to
-- true, in the change that applies this file. Until then no announcement is sent.

--   switch_announced_at  when the early announcement went out to the owner of this account. It is written in the
--                        same step that takes the account for the announcement, so two runs at the same time cannot
--                        both send, and nobody is sent it a second time.
alter table public.subscriptions add column switch_announced_at timestamptz;
