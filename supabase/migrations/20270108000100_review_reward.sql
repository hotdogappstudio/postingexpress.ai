-- A thank-you credit for a customer review: one extra full scan, once per account.
--
-- It is added to the account's wallet of extra credits (see the `credits` migration) when staff approve a review of
-- that account for the first time. "Once" is kept here, in the database, so no path through the code can give a
-- second one: approving the same review again, a review that was changed and approved again, a review that was
-- deleted and written again, or a second review by a team member of the same account all add nothing.
--
-- It is its own kind of line in the record ('reward'), so a gift is never counted as a purchase in the reports.

alter table public.credit_ledger drop constraint credit_ledger_reason_check;
alter table public.credit_ledger add constraint credit_ledger_reason_check
  check (reason in ('purchase', 'spend', 'refund', 'reversal', 'adjustment', 'reward'));

-- One reward per account for each thing it is for (`ref`, for example 'review'), for good.
create unique index credit_ledger_reward_once_idx on public.credit_ledger (user_id, ref) where reason = 'reward';

-- Adds one credit as a reward for `p_ref`. Returns the new balance, or -2 (and changes nothing) when this account
-- already got the reward for `p_ref`. The most an account may hold (see CREDITS in plans.ts) is a limit on buying,
-- not on a gift, so it is not looked at here.
create function public.grant_reward_credit(p_user uuid, p_kind text, p_ref text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_balance integer;
begin
  if p_ref is null or p_ref = '' then raise exception 'a reward needs to say what it is for'; end if;
  insert into public.credit_balances (user_id, kind) values (p_user, p_kind) on conflict do nothing;
  -- The wallet row is locked first, so two approvals at the same moment cannot both get past the check below.
  select balance into v_balance from public.credit_balances where user_id = p_user and kind = p_kind for update;
  if exists (select 1 from public.credit_ledger where user_id = p_user and reason = 'reward' and ref = p_ref) then return -2; end if;
  update public.credit_balances set balance = balance + 1, updated_at = now() where user_id = p_user and kind = p_kind;
  insert into public.credit_ledger (user_id, kind, delta, reason, ref) values (p_user, p_kind, 1, 'reward', p_ref);
  return v_balance + 1;
end $$;
revoke all on function public.grant_reward_credit(uuid, text, text) from public, anon, authenticated;
