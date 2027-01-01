-- A picture of its own for one network of a campaign. A network without one uses the campaign's picture
-- (`pictureFor` in shared/utils/campaigns.ts).

create table public.campaign_network_pictures (
  campaign_id  uuid not null,
  network      text not null check (network in ('instagram', 'facebook', 'threads', 'x')),
  picture_id   uuid not null,
  brand_id     uuid not null,
  workspace_id uuid not null,
  primary key (campaign_id, network),
  foreign key (brand_id, workspace_id) references public.brands (id, workspace_id) on delete cascade,
  foreign key (campaign_id, brand_id) references public.campaigns (id, brand_id) on delete cascade,
  foreign key (picture_id, brand_id) references public.brand_pictures (id, brand_id) on delete cascade
);
create index campaign_network_pictures_picture_idx on public.campaign_network_pictures (picture_id);

alter table public.campaign_network_pictures enable row level security;
create policy "members read network pictures" on public.campaign_network_pictures for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));
grant select on public.campaign_network_pictures to authenticated;

-- An OK is for one text with one picture (20270224000100_post_plan.sql). Another picture for one network takes away
-- the OK of that network's posts only, and another picture of the campaign leaves the networks with their own alone.
create function public.network_picture_changed()
returns trigger
language plpgsql set search_path = '' as $$
declare
  r public.campaign_network_pictures;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  update public.brand_posts p set approved_at = null, approved_by = null, updated_at = clock_timestamp()
   where p.campaign_id = r.campaign_id and p.network = r.network and p.posted_at is null;
  return null;
end $$;
create trigger network_picture_added after insert or delete on public.campaign_network_pictures
  for each row execute function public.network_picture_changed();
create trigger network_picture_changed after update on public.campaign_network_pictures
  for each row when (new.picture_id is distinct from old.picture_id) execute function public.network_picture_changed();
revoke all on function public.network_picture_changed() from public, anon, authenticated;

create or replace function public.campaign_picture_changed()
returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.brand_posts p set approved_at = null, approved_by = null, updated_at = clock_timestamp()
   where p.campaign_id = new.id and p.posted_at is null
     and not exists (select 1 from public.campaign_network_pictures n where n.campaign_id = p.campaign_id and n.network = p.network);
  return null;
end $$;
