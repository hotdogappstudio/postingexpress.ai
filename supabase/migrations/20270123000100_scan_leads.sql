-- Free-check abandon leads: email captured on /scan with a 24-hour 25% offer (code SCAN25).
-- Server-only (service key). RLS on with no policies, same pattern as newsletter_subscribers.

-- The shared discount code for this offer. Staff can also create it in /admin/discounts; this insert is a no-op when it
-- already exists. The code itself does not expire; each lead row has offer_expires_at (24 hours from claim).
insert into public.discount_codes (name, code, kind, percent_off, amount_off_cents, duration, duration_months, expires_at, active, created_by)
select 'Scan lead 25% off first payment', 'SCAN25', 'percent', 25, null, 'once', null, null, true, 'migration'
where not exists (select 1 from public.discount_codes where code = 'SCAN25');

create table public.scan_leads (
  id               uuid primary key default gen_random_uuid(),
  email            text not null,
  domain           text not null default '',
  offer_code       text not null default 'SCAN25',
  offer_expires_at timestamptz not null,
  ui_language      text not null default 'en',
  created_at       timestamptz not null default now(),
  -- Set when the mid-offer reminder email went out, so each lead gets at most one.
  reminded_at      timestamptz
);

create unique index scan_leads_email_idx on public.scan_leads (lower(email));
create index scan_leads_remind_idx on public.scan_leads (offer_expires_at) where reminded_at is null;

alter table public.scan_leads enable row level security;

-- Hands out leads due a mid-offer reminder: claimed at least 12 hours ago, offer still valid, not yet reminded.
-- Marks them in the same step so two overlapping runs cannot send twice.
create function public.claim_scan_lead_reminders(
  p_min_hours integer,
  p_limit integer,
  p_dry boolean default false
) returns table (id uuid, email text, domain text, offer_code text, offer_expires_at timestamptz, ui_language text)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with due as (
    select l.id
    from public.scan_leads l
    where l.reminded_at is null
      and l.offer_expires_at > now()
      and l.created_at <= now() - make_interval(hours => p_min_hours)
    order by l.created_at
    limit greatest(p_limit, 0)
    for update skip locked
  ),
  marked as (
    update public.scan_leads t
    set reminded_at = case when p_dry then t.reminded_at else now() end
    from due
    where t.id = due.id
    returning t.id, t.email, t.domain, t.offer_code, t.offer_expires_at, t.ui_language
  )
  select m.id, m.email, m.domain, m.offer_code, m.offer_expires_at, m.ui_language from marked m;
end;
$$;

revoke all on function public.claim_scan_lead_reminders(integer, integer, boolean) from public, anon, authenticated;
