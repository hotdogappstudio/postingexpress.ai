-- The free trial now writes 3 AI articles (each with 1 picture) instead of 1 (see TRIAL_ARTICLES).
-- They are counted on the subscription, like the trial's topic ideas, so deleting a trial article never gives it back.
-- `trial_article_at` stays: it is when the trial's first article was taken.

alter table public.subscriptions
  add column trial_articles_used integer not null default 0 check (trial_articles_used >= 0);

-- A trial that has already written its one article has used 1 of the 3.
update public.subscriptions set trial_articles_used = 1 where trial_article_at is not null;

-- Takes one of the trial's articles. False once `p_max` have been taken (atomic: two quick requests cannot both
-- win the last one).
create function public.use_trial_article(p_user uuid, p_max integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.subscriptions
  set trial_articles_used = trial_articles_used + 1, trial_article_at = coalesce(trial_article_at, now())
  where user_id = p_user and trial_articles_used < p_max;
  return found;
end $$;

-- Gives a trial article back when it could not be created (nothing was written for it).
create or replace function public.release_trial_article(p_user uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.subscriptions
  set trial_article_at = case when trial_articles_used <= 1 then null else trial_article_at end,
      trial_articles_used = greatest(0, trial_articles_used - 1)
  where user_id = p_user;
$$;

-- The old way of taking the trial's one article. The website no longer calls it; it is kept, and counts in the new
-- number, so the version of the website that is live while this migration is applied keeps working.
create or replace function public.claim_trial_article(p_user uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.subscriptions
  set trial_article_at = now(), trial_articles_used = trial_articles_used + 1
  where user_id = p_user and trial_article_at is null;
  return found;
end $$;

revoke all on function public.use_trial_article(uuid, integer) from public, anon, authenticated;
