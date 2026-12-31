-- A campaign that starts with photos of a product (docs/ROADMAP.md, stage 1, step 5): up to five photos, and a report
-- on what can be seen in them beside what the brand's own facts say.
--
-- What is seen is never used as a fact. What the owner confirms about the product, in their own words, is
-- (`campaigns.confirmed`), like the brief.

alter table public.campaigns drop constraint campaigns_brief_check;
alter table public.campaigns
  -- Blank: the campaign was started from photos alone.
  add constraint campaigns_brief_check check (char_length(brief) <= 1500),
  add column confirmed text not null default '' check (char_length(confirmed) <= 1000),
  -- The report (`ProductReport` in shared/utils/campaigns.ts). Null: not made.
  add column product jsonb check (jsonb_typeof(product) = 'object'),
  -- The title is only a stand-in: the report gives the campaign its name, unless a person did so first.
  add column title_waits boolean not null default false;

create table public.campaign_photos (
  campaign_id  uuid not null,
  picture_id   uuid not null,
  brand_id     uuid not null,
  workspace_id uuid not null,
  -- Five places, each taken once: that is what keeps it to five photos.
  position     integer not null check (position between 0 and 4),
  primary key (campaign_id, picture_id),
  unique (campaign_id, position),
  foreign key (brand_id, workspace_id) references public.brands (id, workspace_id) on delete cascade,
  foreign key (campaign_id, brand_id) references public.campaigns (id, brand_id) on delete cascade,
  foreign key (picture_id, brand_id) references public.brand_pictures (id, brand_id) on delete cascade
);
create index campaign_photos_picture_idx on public.campaign_photos (picture_id);

alter table public.campaign_photos enable row level security;
create policy "members read campaign photos" on public.campaign_photos for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));
grant select on public.campaign_photos to authenticated;

-- Puts a picture of the brand with the campaign's photos, at the first free place. The first one is also the picture
-- of its posts, unless there is one. 'no_campaign' and 'photos_full' are turned into words by the server.
create function public.add_campaign_photo(p_workspace uuid, p_campaign uuid, p_picture uuid)
returns void
language plpgsql set search_path = '' as $$
declare
  c public.campaigns;
  v_place integer;
begin
  select * into c from public.campaigns x where x.id = p_campaign and x.workspace_id = p_workspace for update;
  if not found then raise exception 'no_campaign'; end if;
  select min(n) into v_place from generate_series(0, 4) n
   where not exists (select 1 from public.campaign_photos f where f.campaign_id = c.id and f.position = n);
  if v_place is null then raise exception 'photos_full'; end if;
  insert into public.campaign_photos (campaign_id, picture_id, brand_id, workspace_id, position) values (c.id, p_picture, c.brand_id, c.workspace_id, v_place);
  update public.campaigns x set picture_id = p_picture, updated_at = now() where x.id = c.id and x.picture_id is null;
end $$;

-- ---------- The report ----------
alter table public.brand_ai_jobs drop constraint brand_ai_jobs_kind_check;
alter table public.brand_ai_jobs add constraint brand_ai_jobs_kind_check check (kind in ('website', 'ideas', 'posts', 'picture', 'product'));

create function public.finish_campaign_product(p_job uuid, p_campaign uuid, p_product jsonb, p_title text)
returns boolean
language plpgsql set search_path = '' as $$
declare
  j public.brand_ai_jobs;
begin
  select * into j from public.close_brand_ai_job(p_job, 'product', null, null);
  if j.id is null then return false; end if;
  update public.campaigns c set product = p_product, updated_at = now(),
         title = case when c.title_waits and btrim(p_title) <> '' then p_title else c.title end,
         title_waits = c.title_waits and btrim(p_title) = ''
   where c.id = p_campaign and c.brand_id = j.brand_id;
  return found;
end $$;

revoke all on function public.add_campaign_photo(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.finish_campaign_product(uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.add_campaign_photo(uuid, uuid, uuid) to service_role;
grant execute on function public.finish_campaign_product(uuid, uuid, jsonb, text) to service_role;
