-- When the customer was emailed that their scan was given back (see server/services/scan/givenBack.ts), so that
-- email goes out once for each time a scan is given back.
alter table public.scans add column given_back_emailed_at timestamptz;
