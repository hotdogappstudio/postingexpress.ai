-- The product is sold in modules: SEO & GEO Scan, AI Content and Social Publish (see shared/utils/entitlements.ts).
-- An account on one of the plans sold before (Explore, Growth, Accelerate as one plan) keeps `billing_model = 'plan'`
-- and nothing below changes anything for it: every new column has a default that means "as before".
--
-- Adds columns: no column is changed or removed, and no row is rewritten with a new value. The one thing replaced is
-- the renewal of test-mode accounts at the end of this file (real payments are renewed by Stripe, not by it).

-- What a module account holds.
--   billing_model        'plan': one of the old plans. 'modules': the modules picked, each with its own size.
--   scan_size            the size of SEO & GEO Scan (empty: not held)
--   content_size         the size of AI Content (empty: not held)
--   social_held          Social Publish is held. It has no size of its own: it is always the size of AI Content.
--   monthly_price_cents  what the account pays for everything it holds, per month, in US cents, before any discount
--                        (a yearly payer: a twelfth of the yearly charge). Empty on rows from before this column; the
--                        admin statistics then work from the plan's list price, as they always did.
--   pending_modules      a change that waits for the renewal (a module removed, or a size set smaller by staff):
--                        {"scan": "growth" | null, "content": "starter" | null, "social": true | false}, what the
--                        account holds from the day in `pending_from` (the column the old plans use for the same).
-- `plan` stays filled on a module account, with the largest size it holds, for the places that only show a name.
alter table public.subscriptions
  add column billing_model text not null default 'plan' check (billing_model in ('plan', 'modules')),
  add column scan_size public.plan_tier,
  add column content_size public.plan_tier,
  add column social_held boolean not null default false,
  add column monthly_price_cents integer check (monthly_price_cents >= 0),
  add column pending_modules jsonb,
  add constraint subscriptions_social_needs_content check (not social_held or content_size is not null);

-- Which modules work on a website. A module works on as many websites as its size allows; when the account has more
-- websites than that, the customer picks which ones. Both are on for every website until then.
-- The server never trusts these marks alone: it counts them against the size (see coveredSites in
-- shared/utils/entitlements.ts), so a mark set from outside cannot cover more websites than were paid for.
--   scan_routine     the customer's own routine of quick refreshes for this website, on top of the free monthly
--                    check-up: 'off', 'twice_monthly', 'every_10_days' or 'weekly'. Its runs use the account's own
--                    quick refreshes.
--   scan_routine_at  when the routine last ran for this website
alter table public.sites
  add column scan_covered boolean not null default true,
  add column content_covered boolean not null default true,
  add column scan_routine text not null default 'off' check (scan_routine in ('off', 'twice_monthly', 'every_10_days', 'weekly')),
  add column scan_routine_at timestamptz;

-- Which modules a person on the team may use. A module has as many seats as its size allows; the owner always has
-- one in each. All on until the owner unticks one, and counted by the server like the websites above.
alter table public.account_members
  add column use_scan boolean not null default true,
  add column use_content boolean not null default true,
  add column use_social boolean not null default true;

-- ---------- Test-mode renewals ----------
-- Only accounts of the simulated provider (test accounts) are renewed here. The same function as before (the
-- migration of 28 January 2027), with one change: what a module account is charged.
create or replace function public.process_billing_renewals() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  changed integer := 0;
  v_price integer;
  v_due integer;
  v_next timestamptz;
  v_code text;
  v_duration text;
  v_keep boolean;
begin
  for r in
    select * from public.subscriptions
    where provider = 'simulated' and status in ('trialing', 'active') and current_period_end <= now()
    for update
  loop
    if r.cancel_at_period_end then
      update public.subscriptions set status = 'canceled', updated_at = now() where user_id = r.user_id;
      insert into public.billing_events (user_id, type, plan, billing_cycle) values (r.user_id, 'canceled', r.plan, r.billing_cycle);
    else
      -- An account that is sold in modules pays the sum of its modules (monthly_price_cents is per month: a yearly
      -- payer is charged twelve of them at once). One of the plans from before the modules pays the plan's price.
      v_price := case when r.billing_model = 'modules' and r.monthly_price_cents is not null
        then r.monthly_price_cents * case r.billing_cycle when 'yearly' then 12 else 1 end
        else public.plan_price_cents(r.plan, r.billing_cycle) end;
      v_due := public.discounted_cents(v_price, r.discount_code_id, r.discount_ends_at, r.current_period_end, r.billing_cycle);
      if r.sim_card_ok then
        v_next := r.current_period_end + case r.billing_cycle when 'yearly' then interval '1 year' else interval '1 month' end;
        -- Both stay empty when the plan has no code.
        select c.code, c.duration into v_code, v_duration from public.discount_codes c where c.id = r.discount_code_id;
        v_keep := coalesce(v_duration <> 'once' and (r.discount_ends_at is null or v_next < r.discount_ends_at), false);
        update public.subscriptions
          set status = 'active', grace_until = null, updated_at = now(), current_period_end = v_next,
              discount_code_id = case when v_keep then discount_code_id end,
              discount_ends_at = case when v_keep then discount_ends_at end
          where user_id = r.user_id;
        insert into public.billing_events (user_id, type, plan, billing_cycle, amount_cents, card_last4, detail)
          values (r.user_id, 'renewed', r.plan, r.billing_cycle, v_due, r.card_last4,
            case when v_due < v_price then 'Code ' || v_code || ' (-$' || to_char((v_price - v_due) / 100.0, 'FM999999990.00') || ')' end);
      else
        update public.subscriptions set status = 'past_due', grace_until = now() + interval '3 days', updated_at = now()
          where user_id = r.user_id;
        insert into public.billing_events (user_id, type, plan, billing_cycle, amount_cents, card_last4)
          values (r.user_id, 'payment_failed', r.plan, r.billing_cycle, v_due, r.card_last4);
      end if;
    end if;
    changed := changed + 1;
  end loop;

  for r in
    select * from public.subscriptions
    where provider = 'simulated' and status = 'past_due' and grace_until <= now()
    for update
  loop
    update public.subscriptions set status = 'canceled', updated_at = now() where user_id = r.user_id;
    insert into public.billing_events (user_id, type, plan, billing_cycle) values (r.user_id, 'expired', r.plan, r.billing_cycle);
    changed := changed + 1;
  end loop;

  return changed;
end $$;
revoke all on function public.process_billing_renewals() from public, anon, authenticated;
