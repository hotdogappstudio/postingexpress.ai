-- Free-check abandon offer: 10% off first payment (code SCAN10). Replaces SCAN25 for new claims.
-- SCAN25 stays in the table (and stays active) so codes already emailed can still be redeemed until their
-- 24-hour lead window ends. New claims and the column default use SCAN10.

insert into public.discount_codes (name, code, kind, percent_off, amount_off_cents, duration, duration_months, expires_at, active, created_by)
select 'Scan lead 10% off first payment', 'SCAN10', 'percent', 10, null, 'once', null, null, true, 'migration'
where not exists (select 1 from public.discount_codes where code = 'SCAN10');

alter table public.scan_leads alter column offer_code set default 'SCAN10';
