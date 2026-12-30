-- A scan whose report was spoiled by a fault of ours can be given back to the customer. From the moment this is
-- set the scan no longer uses up the account's scan allowance, the same website may be scanned again at once (a full
-- scan is otherwise not repeated within a day), and the dashboard tells the customer until they run it again
-- (see server/services/scan/quota.ts). The report itself stays as it is. Set by scripts/give-scan-back.mjs.
alter table public.scans add column given_back_at timestamptz;
