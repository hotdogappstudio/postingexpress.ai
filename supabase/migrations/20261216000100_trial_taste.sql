-- The free trial's taste of the content writer: 1 AI article (with 1 picture) and a few topic-idea requests.
-- Both are tracked on the subscription, not on the article, so deleting the trial article never gives it back.
-- The account keeps nothing it can reset: the counters only move forward, through the two functions below.

alter table public.subscriptions
  add column trial_article_at timestamptz,
  add column trial_ideas_used integer not null default 0 check (trial_ideas_used >= 0);

-- An article written during the trial is paid for by neither the plan's monthly articles nor an extra credit.
-- It is never counted against a month's allowance (see countMonth, which only counts 'plan').
alter table public.articles drop constraint articles_paid_with_check;
alter table public.articles add constraint articles_paid_with_check check (paid_with in ('plan', 'credit', 'trial'));

-- Takes the trial's one article. True the first time, false ever after (atomic: two quick requests cannot both win).
create function public.claim_trial_article(p_user uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.subscriptions set trial_article_at = now() where user_id = p_user and trial_article_at is null;
  return found;
end $$;

-- Gives the trial article back when it could not be created (nothing was written for it).
create function public.release_trial_article(p_user uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.subscriptions set trial_article_at = null where user_id = p_user;
$$;

-- Takes one of the trial's topic-idea requests. False once `p_max` have been used.
create function public.use_trial_idea(p_user uuid, p_max integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.subscriptions set trial_ideas_used = trial_ideas_used + 1 where user_id = p_user and trial_ideas_used < p_max;
  return found;
end $$;

-- Gives the request back when the AI could not answer, so a failure does not cost the person one of their few tries.
create function public.release_trial_idea(p_user uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.subscriptions set trial_ideas_used = greatest(0, trial_ideas_used - 1) where user_id = p_user;
$$;

revoke all on function public.release_trial_idea(uuid) from public, anon, authenticated;
revoke all on function public.claim_trial_article(uuid) from public, anon, authenticated;
revoke all on function public.release_trial_article(uuid) from public, anon, authenticated;
revoke all on function public.use_trial_idea(uuid, integer) from public, anon, authenticated;
