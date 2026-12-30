-- The waiting line for full scans. Only so many full scans run at the same time (scanMaxRunning in nuxt.config.ts):
-- each one sends hundreds of AI questions, and too many at once get turned away by the AI companies. A scan asked for
-- while every place is taken waits here and starts as soon as one frees up (server/services/scan/queue.ts).
--
--   queued_at     when the scan joined the line. Empty for a scan that started at once. It stays after the scan starts,
--                 so the finished scan knows its owner was told "we will email you".
--   started_at    set the moment a waiting scan is given a place, so it stops counting as waiting.
--   survey        the answers of the scan form, kept for a scan that starts later.
--   requested_by  the login that pressed the button: the person the "your report is ready" email goes to.
--
-- A scan is waiting while: status = 'queued' and queued_at is not null and started_at is null.
-- A scan holds a place while it is a full scan (not 'lite'), queued or running, not waiting, and younger than
-- 20 minutes (older ones are stuck and are stopped by the safety net, see releaseStuckScans).

alter table public.scans
  add column queued_at    timestamptz,
  add column survey       jsonb,
  add column requested_by uuid references auth.users on delete set null;

create index scans_waiting_idx on public.scans (queued_at, created_at)
  where status = 'queued' and queued_at is not null and started_at is null;
create index scans_busy_idx on public.scans (created_at)
  where status in ('queued', 'running') and level <> 'lite';

-- Called right after a full scan is saved. 0: it may start now. A number above 0: its place in the line (it now
-- waits). It also waits when others are already waiting, so nobody jumps the line. One at a time (the lock), so two
-- scans can never both take the last place.
create function public.scan_take_place(p_scan uuid, p_limit integer)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  busy    integer;
  waiting integer;
begin
  perform pg_advisory_xact_lock(hashtext('public.scan_queue'));
  select count(*) into busy from public.scans s
  where s.id <> p_scan and s.level <> 'lite' and s.status in ('queued', 'running')
    and (s.queued_at is null or s.started_at is not null)
    and coalesce(s.started_at, s.created_at) > now() - interval '20 minutes';
  select count(*) into waiting from public.scans s
  where s.id <> p_scan and s.status = 'queued' and s.queued_at is not null and s.started_at is null;
  if busy < p_limit and waiting = 0 then return 0; end if;
  update public.scans set queued_at = now() where id = p_scan;
  return waiting + 1;
end $$;
revoke all on function public.scan_take_place(uuid, integer) from public, anon, authenticated;

-- Gives the free places to the scans that waited longest and returns them, to be started by the caller.
create function public.scan_next_waiting(p_limit integer)
returns table (scan_id uuid, scan_domain text, scan_level public.scan_level, scan_survey jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  free integer;
begin
  perform pg_advisory_xact_lock(hashtext('public.scan_queue'));
  select p_limit - count(*) into free from public.scans s
  where s.level <> 'lite' and s.status in ('queued', 'running')
    and (s.queued_at is null or s.started_at is not null)
    and coalesce(s.started_at, s.created_at) > now() - interval '20 minutes';
  if free <= 0 then return; end if;
  return query
  update public.scans s set started_at = now()
  from (
    select w.id from public.scans w
    where w.status = 'queued' and w.queued_at is not null and w.started_at is null
    order by w.queued_at, w.created_at
    limit free
  ) pick
  where s.id = pick.id
  returning s.id, s.domain, s.level, s.survey;
end $$;
revoke all on function public.scan_next_waiting(integer) from public, anon, authenticated;
