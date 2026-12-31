-- The owner's OK, the planned time, and "I posted it" (docs/ROADMAP.md, stage 1, steps 6 and 7).
--
-- No network is connected yet: a person posts by hand and says so. When posting by itself comes, it may only take
-- posts that have `approved_at`, and has to check them against the brand's rules once more.

alter table public.brand_posts
  add column approved_at timestamptz,
  add column approved_by uuid,
  -- The picture the OK was given for, or null when the campaign had none.
  add column approved_picture uuid,
  add column planned_at  timestamptz,
  add column posted_at   timestamptz,
  add column posted_by   uuid,
  add column posted_link text check (char_length(posted_link) <= 500 and posted_link ~ '^https?://'),
  -- Nothing goes out without an OK.
  add constraint brand_posts_posted_was_approved check (posted_at is null or approved_at is not null),
  add constraint brand_posts_link_is_of_a_posted_one check (posted_link is null or posted_at is not null);
create index brand_posts_plan_idx on public.brand_posts (workspace_id, planned_at);

-- An OK is for one text with one picture. When either changes, the post needs a new OK. This is done here and not in
-- the server's code, so that every way of changing a post is covered, also the AI writing it again. `updated_at` is
-- the version an OK is given for: a person who approves an older version than the one saved is told so.
create function public.brand_post_changed()
returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.posted_at is not null and new.posted_at is not null then
    raise exception 'post_posted';
  end if;
  new.approved_at := null;
  new.approved_by := null;
  new.updated_at := clock_timestamp();
  return new;
end $$;
create trigger brand_post_changed before update on public.brand_posts
  for each row when (new.text is distinct from old.text) execute function public.brand_post_changed();

create function public.campaign_picture_changed()
returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.brand_posts p set approved_at = null, approved_by = null, updated_at = clock_timestamp()
   where p.campaign_id = new.id and p.posted_at is null;
  return null;
end $$;
create trigger campaign_picture_changed after update on public.campaigns
  for each row when (new.picture_id is distinct from old.picture_id) execute function public.campaign_picture_changed();

revoke all on function public.brand_post_changed() from public, anon, authenticated;
revoke all on function public.campaign_picture_changed() from public, anon, authenticated;

-- The new power "Approve posts": admins and managers have it, an editor writes and somebody else approves.
update public.account_members set permissions = array_append(permissions, 'posts.approve')
 where role in ('admin', 'manager') and not ('posts.approve' = any (permissions));
