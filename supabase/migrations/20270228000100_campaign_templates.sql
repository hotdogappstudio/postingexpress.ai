-- A campaign kept as a template, and a new campaign started from it. A template is a copy: what happens to the campaign
-- afterwards does not change it. It never holds the offer, an OK or a planned day: those belong to one time only.

create table public.campaign_templates (
  id           uuid primary key default gen_random_uuid(),
  brand_id     uuid not null,
  workspace_id uuid not null,
  title        text not null check (char_length(btrim(title)) between 1 and 120),
  -- Written and read by the two functions below. Pictures are ids: one that was deleted since is left out.
  content      jsonb not null check (jsonb_typeof(content) = 'object'),
  created_by   uuid,
  created_at   timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands (id, workspace_id) on delete cascade
);
create index campaign_templates_workspace_idx on public.campaign_templates (workspace_id, created_at desc);

alter table public.campaign_templates enable row level security;
create policy "members read campaign templates" on public.campaign_templates for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));
grant select on public.campaign_templates to authenticated;

-- The markets and networks a campaign from a template starts with: `{ markets: [{ country, language }], networks: [] }`.
alter table public.campaigns add column write_for jsonb check (jsonb_typeof(write_for) = 'object');

create function public.save_campaign_template(p_workspace uuid, p_campaign uuid, p_title text, p_limit integer, p_by uuid)
returns uuid
language plpgsql set search_path = '' as $$
declare
  c public.campaigns;
  v_id uuid;
begin
  -- One at a time for each account, so that two at the same moment cannot go past the limit.
  perform 1 from public.workspaces w where w.id = p_workspace for update;
  select * into c from public.campaigns x where x.id = p_campaign and x.workspace_id = p_workspace;
  if not found then raise exception 'no_campaign'; end if;
  if (select count(*) from public.campaign_templates t where t.workspace_id = p_workspace) >= p_limit then raise exception 'templates_full'; end if;
  insert into public.campaign_templates (brand_id, workspace_id, title, created_by, content) values (c.brand_id, c.workspace_id, p_title, p_by, jsonb_build_object(
    'brief', c.brief, 'link', c.link, 'confirmed', c.confirmed, 'product', c.product, 'picture', c.picture_id, 'shows', c.picture_shows,
    'idea', case when c.idea is not null then c.ideas -> c.idea end,
    'photos', coalesce((select jsonb_agg(f.picture_id order by f.position) from public.campaign_photos f where f.campaign_id = c.id), '[]'),
    'networkPictures', coalesce((select jsonb_object_agg(n.network, n.picture_id) from public.campaign_network_pictures n where n.campaign_id = c.id), '{}'),
    'posts', coalesce((select jsonb_agg(jsonb_build_object('country', p.country, 'language', p.language, 'network', p.network, 'text', p.text, 'promotes', p.promotes) order by p.created_at, p.id) from public.brand_posts p where p.campaign_id = c.id), '[]')
  )) returning id into v_id;
  return v_id;
end $$;

-- `p_posts`: the posts are copied too, each with `p_doubt`, so that a person looks at it before it gets its OK.
create function public.use_campaign_template(p_workspace uuid, p_template uuid, p_title text, p_brief text, p_link text, p_posts boolean, p_doubt text, p_by uuid)
returns uuid
language plpgsql set search_path = '' as $$
declare
  t public.campaign_templates;
  v jsonb;
  v_idea jsonb;
  v_picture uuid;
  v_id uuid;
begin
  select * into t from public.campaign_templates x where x.id = p_template and x.workspace_id = p_workspace for share;
  if not found then raise exception 'no_template'; end if;
  v := t.content;
  v_idea := nullif(v -> 'idea', 'null'::jsonb);
  select b.id into v_picture from public.brand_pictures b where b.id = (v ->> 'picture')::uuid and b.brand_id = t.brand_id;
  insert into public.campaigns (brand_id, workspace_id, title, brief, link, confirmed, product, picture_id, picture_shows, ideas, idea, write_for, created_by)
  values (
    t.brand_id, t.workspace_id, p_title, p_brief, p_link, v ->> 'confirmed', nullif(v -> 'product', 'null'::jsonb), v_picture, case when v_picture is null then '' else v ->> 'shows' end,
    case when v_idea is null then '[]'::jsonb else jsonb_build_array(v_idea) end,
    -- A promotional idea waits for an offer that somebody confirms for this campaign.
    case when v_idea is null or v_idea ->> 'type' = 'promotional' then null else 0 end,
    case when jsonb_array_length(v -> 'posts') > 0 then jsonb_build_object(
      'markets', (select jsonb_agg(distinct jsonb_build_object('country', p ->> 'country', 'language', p ->> 'language')) from jsonb_array_elements(v -> 'posts') p),
      'networks', (select jsonb_agg(distinct p ->> 'network') from jsonb_array_elements(v -> 'posts') p)
    ) end,
    p_by
  ) returning id into v_id;
  insert into public.campaign_photos (campaign_id, picture_id, brand_id, workspace_id, position)
  select v_id, b.id, t.brand_id, t.workspace_id, f.place - 1
    from jsonb_array_elements_text(v -> 'photos') with ordinality as f(picture, place)
    join public.brand_pictures b on b.id = f.picture::uuid and b.brand_id = t.brand_id;
  insert into public.campaign_network_pictures (campaign_id, network, picture_id, brand_id, workspace_id)
  select v_id, n.key, b.id, t.brand_id, t.workspace_id
    from jsonb_each_text(v -> 'networkPictures') n
    join public.brand_pictures b on b.id = n.value::uuid and b.brand_id = t.brand_id;
  if p_posts then
    -- Only for the markets the brand still has.
    insert into public.brand_posts (brand_id, workspace_id, campaign_id, market_id, country, language, network, text, doubt, promotes)
    select t.brand_id, t.workspace_id, v_id, m.id, p.country, p.language, p.network, p.text, p_doubt, p.promotes
      from jsonb_to_recordset(v -> 'posts') as p(country text, language text, network text, text text, promotes boolean)
      join public.brand_markets m on m.brand_id = t.brand_id and m.country = p.country and m.language = p.language;
  end if;
  return v_id;
end $$;

revoke all on function public.save_campaign_template(uuid, uuid, text, integer, uuid) from public, anon, authenticated;
revoke all on function public.use_campaign_template(uuid, uuid, text, text, text, boolean, text, uuid) from public, anon, authenticated;
grant execute on function public.save_campaign_template(uuid, uuid, text, integer, uuid) to service_role;
grant execute on function public.use_campaign_template(uuid, uuid, text, text, text, boolean, text, uuid) to service_role;
