-- Progress reports by email, and the monthly check-up that takes the place of the weekly one.
--
-- Three emails (see shared/utils/progressReport.ts):
--   - a daily and a weekly report of the article work done on the account, sent at 8:00 in the account's own time
--     zone and only when something was done;
--   - a monthly check-up: one quick refresh per website that we pay for, then an email with the result and what to fix.

-- ---------- The account's morning ----------
-- report_checked_at: when the account's morning report was last looked at (whether or not an email went out), so
-- no morning is handled twice and the next daily report starts where this one ended.
-- timezone_chosen: false while the time zone is still the 'UTC' every account starts with. The dashboard then fills
-- in the owner's own time zone once (server/api/settings/timezone.post.ts). A time zone that was picked is never
-- changed by that.
alter table public.account_settings
  add column report_checked_at timestamptz,
  add column timezone_chosen   boolean not null default false;

update public.account_settings set timezone_chosen = true where timezone <> 'UTC';

-- The reports are looked up from this table, so every account gets its row (until now a row was only made when
-- somebody saved their settings).
insert into public.account_settings (account_id)
select distinct m.account_id from public.account_members m
on conflict (account_id) do nothing;

-- ---------- Each person's own switches ----------
-- Which of the three reports this person gets. They belong to the seat, not the account: one person on a team can
-- keep the emails while another turns them off. Everyone starts with all three on.
alter table public.account_members
  add column reports jsonb not null default '{"daily":true,"weekly":true,"monthly":true}';

-- The account-wide "Weekly progress report by email" tick box is gone: the owner's weekly switch starts with what
-- that box was set to.
update public.account_members m
set reports = jsonb_set(m.reports, '{weekly}', 'false'::jsonb)
from public.account_settings s
where s.account_id = m.account_id and m.role = 'owner' and s.notifications ->> 'weeklyReport' = 'false';

-- ---------- Articles: when the text was written ----------
-- The reports say "an article was written" from this. (updated_at changes with every edit, so it cannot tell.)
alter table public.articles add column written_at timestamptz;

-- ---------- Scans we pay for ----------
-- The monthly check-up is a quick refresh at our own cost: it is not counted in the customer's allowance (only
-- 'plan' scans are, see server/services/scan/quota.ts) and its calls are recorded as 'internal', like our other own
-- costs. The columns sites.autopilot_checked_at, autopilot_scan_id and autopilot_emailed_scan_id, which were the
-- weekly check-up's, are now the monthly one's.
alter table public.scans drop constraint scans_paid_with_check;
alter table public.scans add constraint scans_paid_with_check check (paid_with in ('plan', 'credit', 'internal'));
