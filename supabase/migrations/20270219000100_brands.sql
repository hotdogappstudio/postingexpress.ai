-- Workspaces and brands (docs/ROADMAP.md, milestone 1).
--
-- An account (the person who signed up first, and the team in `account_members`) has a workspace, and a workspace
-- holds brands: the businesses, shops or product lines it makes posts for. What a brand knows about itself, its
-- markets, campaigns and posts will hang from `brands.id`.
--
-- Who is in a workspace is not kept twice: it is the account's team (public.is_account_member).

-- ---------- Workspaces ----------
create table public.workspaces (
  id         uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users on delete cascade,
  name       text not null default 'My workspace' check (char_length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);
-- One workspace per account for now (decided on 31 December 2026). Drop this index to allow several.
create unique index workspaces_one_per_account_idx on public.workspaces (account_id);
alter table public.workspaces enable row level security;
create policy "members read workspaces" on public.workspaces for select using (public.is_account_member(account_id));

-- Every new account gets its workspace the moment its owner's seat is made (see handle_new_user).
create function public.create_first_workspace() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.workspaces (account_id) values (new.account_id) on conflict (account_id) do nothing;
  return new;
end $$;
revoke all on function public.create_first_workspace() from public, anon, authenticated;
create trigger account_owner_gets_workspace
  after insert on public.account_members
  for each row when (new.role = 'owner') execute function public.create_first_workspace();

-- Accounts made before this migration.
insert into public.workspaces (account_id)
select distinct account_id from public.account_members where role = 'owner'
on conflict (account_id) do nothing;

-- ---------- Brands ----------
--   website      the bare name ("yourshop.com"), or null: a business that only sells on social media has none
--   archived_at  set: the brand is put away. Nothing of it is deleted, and it does not count for the plan
create table public.brands (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  website      text check (char_length(website) <= 253 and website ~ '^[^\s/@]+\.[^\s/@]+$'),
  description  text not null default '' check (char_length(description) <= 600),
  archived_at  timestamptz,
  created_by   uuid references auth.users on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- So a later table can point at (brand_id, workspace_id) and never mix two workspaces.
  unique (id, workspace_id)
);
create index brands_workspace_idx on public.brands (workspace_id, created_at);
-- Two brands in use cannot share a name. An archived one does not hold on to its name.
create unique index brands_name_idx on public.brands (workspace_id, lower(btrim(name))) where archived_at is null;
alter table public.brands enable row level security;
create policy "members read brands" on public.brands for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));

-- A customer's own session may read both. Every change goes through the server, after a permission check.
grant select on public.workspaces, public.brands to authenticated;

-- ---------- Adding and restoring, within the plan ----------
-- The workspace is locked while its brands are counted, so two requests at the same moment cannot both take the last
-- place. 'brand_limit' is the error the server turns into words (server/services/brands.service.ts).
create function public.add_brand(p_workspace uuid, p_name text, p_website text, p_description text, p_by uuid, p_limit integer)
returns setof public.brands
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.workspaces w where w.id = p_workspace for update;
  if not found then raise exception 'no_workspace'; end if;
  if (select count(*) from public.brands b where b.workspace_id = p_workspace and b.archived_at is null) >= p_limit then
    raise exception 'brand_limit';
  end if;
  return query
    insert into public.brands (workspace_id, name, website, description, created_by)
    values (p_workspace, p_name, p_website, p_description, p_by)
    returning *;
end $$;

-- Gives no row when the workspace has no such brand. A brand that is not archived comes back as it is.
create function public.restore_brand(p_workspace uuid, p_id uuid, p_limit integer)
returns setof public.brands
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.workspaces w where w.id = p_workspace for update;
  if exists (select 1 from public.brands b where b.id = p_id and b.workspace_id = p_workspace and b.archived_at is not null)
    and (select count(*) from public.brands b where b.workspace_id = p_workspace and b.archived_at is null) >= p_limit then
    raise exception 'brand_limit';
  end if;
  return query
    update public.brands b set archived_at = null, updated_at = now()
    where b.id = p_id and b.workspace_id = p_workspace
    returning b.*;
end $$;

revoke all on function public.add_brand(uuid, text, text, text, uuid, integer) from public, anon, authenticated;
revoke all on function public.restore_brand(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.add_brand(uuid, text, text, text, uuid, integer) to service_role;
grant execute on function public.restore_brand(uuid, uuid, integer) to service_role;
