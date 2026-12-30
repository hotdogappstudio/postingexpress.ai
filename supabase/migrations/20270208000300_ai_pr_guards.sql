-- AI PR guards: count every draft generation, take plan quotas in one database step, and remember when a sent
-- page was last checked so the weekly job does not keep re-reading the same first pages.

alter table public.pr_opportunities
  add column if not exists last_checked_at timestamptz;
create index if not exists pr_opportunities_sent_checked_idx
  on public.pr_opportunities (status, last_checked_at asc nulls first);

-- One row per Prepare outreach / Prepare again. Updating the saved draft no longer hides a second generation.
create table if not exists public.ai_pr_quota_uses (
  id              uuid primary key default gen_random_uuid(),
  account_id      uuid not null,
  kind            text not null check (kind in ('directoryKits', 'drafts')),
  opportunity_id  uuid,
  created_at      timestamptz not null default now()
);
create index if not exists ai_pr_quota_uses_account_idx
  on public.ai_pr_quota_uses (account_id, kind, created_at desc);
alter table public.ai_pr_quota_uses enable row level security;

-- Drafts already written this month still count, so a re-prepare cannot start from zero.
insert into public.ai_pr_quota_uses (account_id, kind, opportunity_id, created_at)
select s.user_id,
       case when o.action_type = 'directory_kit' then 'directoryKits' else 'drafts' end,
       o.id,
       d.created_at
from public.pr_outreach_drafts d
join public.pr_opportunities o on o.id = d.opportunity_id
join public.sites s on s.id = o.site_id
where not exists (
  select 1 from public.ai_pr_quota_uses u
  where u.opportunity_id = o.id and u.created_at = d.created_at
);

-- Takes one monthly draft or directory-kit use. False once the plan cap is used up.
-- Two requests at the same time cannot both take the last slot: the account is locked for this step.
create or replace function public.ai_pr_take_draft(
  p_account uuid,
  p_kind text,
  p_cap integer,
  p_since timestamptz,
  p_opportunity uuid
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_used integer;
begin
  if p_kind not in ('directoryKits', 'drafts') then
    raise exception 'unknown AI PR quota kind';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_account::text, 0));
  if p_cap is not null then
    select count(*) into v_used
    from public.ai_pr_quota_uses
    where account_id = p_account and kind = p_kind and created_at >= p_since;
    if v_used >= p_cap then
      return false;
    end if;
  end if;
  insert into public.ai_pr_quota_uses (account_id, kind, opportunity_id)
  values (p_account, p_kind, p_opportunity);
  return true;
end $$;

-- Opens a gap if this account is still under its monthly cap. Returns the opportunity id, or null when the cap is full.
create or replace function public.ai_pr_open_gap(
  p_account uuid,
  p_site uuid,
  p_source uuid,
  p_score integer,
  p_action text,
  p_cap integer,
  p_since timestamptz
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_used integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(coalesce(p_account, p_site)::text, 1));
  select id into v_id from public.pr_opportunities where source_id = p_source;
  if v_id is not null then
    return v_id;
  end if;
  if p_cap is not null then
    select count(*) into v_used
    from public.pr_opportunities o
    join public.sites s on s.id = o.site_id
    where s.user_id = p_account and o.created_at >= p_since;
    if v_used >= p_cap then
      return null;
    end if;
  end if;
  insert into public.pr_opportunities (site_id, source_id, priority_score, action_type, status)
  values (p_site, p_source, p_score, p_action, 'open')
  returning id into v_id;
  return v_id;
end $$;

-- Marks an opportunity as sent if the account is still under its tracked-URL cap.
create or replace function public.ai_pr_claim_tracked(
  p_account uuid,
  p_opportunity uuid,
  p_cap integer
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_site uuid;
  v_used integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_account::text, 2));
  select o.status, o.site_id into v_status, v_site
  from public.pr_opportunities o
  join public.sites s on s.id = o.site_id
  where o.id = p_opportunity and s.user_id = p_account;
  if v_status is null then
    return false;
  end if;
  if v_status in ('sent', 'listed') then
    return true;
  end if;
  if p_cap is not null then
    select count(*) into v_used
    from public.pr_opportunities o
    join public.sites s on s.id = o.site_id
    where s.user_id = p_account and o.status in ('sent', 'listed');
    if v_used >= p_cap then
      return false;
    end if;
  end if;
  update public.pr_opportunities
  set status = 'sent', updated_at = now()
  where id = p_opportunity;
  return true;
end $$;

revoke all on function public.ai_pr_take_draft(uuid, text, integer, timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.ai_pr_open_gap(uuid, uuid, uuid, integer, text, integer, timestamptz) from public, anon, authenticated;
revoke all on function public.ai_pr_claim_tracked(uuid, uuid, integer) from public, anon, authenticated;
