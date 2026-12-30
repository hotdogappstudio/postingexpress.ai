-- Scans are paid-only now: 'trial' (5 of 20 AI questions) and 'lite' (quick refresh, no AI questions).
-- 'free' stays in the enum (Postgres can't drop enum values) but is no longer used.
alter type public.scan_level add value if not exists 'trial';
alter type public.scan_level add value if not exists 'lite';

-- Visitor scans no longer exist; remove any left over from the earlier free-scan flow.
delete from public.scans where level = 'free' or user_id is null;
