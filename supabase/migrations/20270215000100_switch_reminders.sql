-- The follow-up emails of the switch offer. A customer on one of the plans sold before the modules gets the notice
-- about the new plans once ("[Action required] Important notice: new module plans start on ..."), and then has 30
-- days to switch. Decided by the owner on 29 December 2026: a customer who has not switched is written to again every
-- 7 days, and one very last time on the last day. The rules are in shared/utils/planSwitch.ts (switchReminderDue),
-- the sender in server/services/planNotice.service.ts (runSwitchReminders).
--
-- Adds one column: no column is changed or removed, no row is rewritten, and no table, function or policy is touched.
-- The column is empty on every row, and empty means "no follow-up yet": nothing changes for any account. Customers
-- cannot write the `subscriptions` table (they can only read their own row): only the server writes it, with its
-- own access.
--
-- The server reads and writes it only once SWITCH_REMINDERS_IN_DATABASE in server/utils/standing.ts is set to true,
-- in the change that applies this file. Until then no follow-up is sent.

--   switch_reminded_at  when the newest follow-up went out to this account. It is written in the same step that
--                       takes the account for a follow-up, so two runs at the same time cannot both send, and it
--                       says which follow-ups the account has already had: none is sent a second time.
alter table public.subscriptions add column switch_reminded_at timestamptz;
