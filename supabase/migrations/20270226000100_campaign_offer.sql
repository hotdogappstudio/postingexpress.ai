-- Four kinds of campaign: introduction, educational, lifestyle and promotional (docs/ROADMAP.md, stage 1, step 5). The
-- kind of an idea stands in `campaigns.ideas`. A promotional post needs an offer that a person who may approve posts
-- has confirmed: the AI never makes one up.

alter table public.campaigns
  add column offer text not null default '' check (char_length(offer) <= 300),
  -- Its last day, in the country of each post. Null: no last day.
  add column offer_ends date,
  add column offer_confirmed_at timestamptz,
  add column offer_confirmed_by uuid,
  add constraint campaigns_offer_is_confirmed check ((offer = '') = (offer_confirmed_at is null)),
  add constraint campaigns_last_day_is_of_an_offer check (offer_ends is null or offer <> '');

-- Written from a promotional idea: it stands and falls with the offer.
alter table public.brand_posts add column promotes boolean not null default false;

-- An OK for a promotional post was given for one offer. Another offer, another last day, or none: a new OK.
create function public.campaign_offer_changed()
returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.brand_posts p set approved_at = null, approved_by = null, updated_at = clock_timestamp()
   where p.campaign_id = new.id and p.promotes and p.posted_at is null;
  return null;
end $$;
create trigger campaign_offer_changed after update on public.campaigns
  for each row when (new.offer is distinct from old.offer or new.offer_ends is distinct from old.offer_ends) execute function public.campaign_offer_changed();
revoke all on function public.campaign_offer_changed() from public, anon, authenticated;

-- The same two functions as in 20270223000100_campaigns.sql. New: whether the job was for a promotional idea
-- (`promotes` in what the job is about) is kept with each post it writes.
create or replace function public.finish_campaign_posts(p_job uuid, p_campaign uuid, p_posts jsonb, p_missed jsonb)
returns boolean
language plpgsql set search_path = '' as $$
declare
  j public.brand_ai_jobs;
begin
  select * into j from public.close_brand_ai_job(p_job, 'posts', greatest(1, jsonb_array_length(p_posts)), jsonb_build_object('missed', p_missed));
  if j.id is null then return false; end if;
  insert into public.brand_posts (brand_id, workspace_id, campaign_id, market_id, country, language, network, text, doubt, promotes)
  select j.brand_id, j.workspace_id, p_campaign, m.id, p.country, p.language, p.network, p.text, coalesce(p.doubt, ''), coalesce((j.result->>'promotes')::boolean, false)
    from jsonb_to_recordset(p_posts) as p(country text, language text, network text, text text, doubt text)
    left join public.brand_markets m on m.brand_id = j.brand_id and m.country = p.country and m.language = p.language
  on conflict (campaign_id, country, language, network) do nothing;
  return true;
end $$;

create or replace function public.finish_post_rewrite(p_job uuid, p_post uuid, p_was text, p_text text, p_doubt text)
returns boolean
language plpgsql set search_path = '' as $$
declare
  j public.brand_ai_jobs;
begin
  select * into j from public.close_brand_ai_job(p_job, 'posts', null, null);
  if j.id is null then return false; end if;
  update public.brand_posts p set text = p_text, doubt = p_doubt, promotes = coalesce((j.result->>'promotes')::boolean, false), updated_at = now()
   where p.id = p_post and p.brand_id = j.brand_id and p.text = p_was;
  return found;
end $$;
