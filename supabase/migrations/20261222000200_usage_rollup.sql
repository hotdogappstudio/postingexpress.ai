-- The daily totals must never skip a day. The first version started at most 85 days back, so after a long gap in the
-- daily job (or on its very first run) older calls could be deleted without having been added up.
-- Now it starts from the last day already added up (redone, with the day before it, in case a late row arrived), or
-- from the oldest call on record when nothing has been added up yet, and only then deletes calls older than 90 days.
create or replace function public.admin_usage_rollup()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'UTC')::date;
  v_from date;
  v_rolled integer;
  v_deleted integer;
begin
  select coalesce(
    (select max(d.day) - 1 from public.ai_usage_daily d),
    (select (min(u.created_at) at time zone 'UTC')::date from public.ai_usage u),
    v_today
  ) into v_from;
  delete from public.ai_usage_daily where day >= v_from;
  insert into public.ai_usage_daily (day, account_id, feature, section, step, provider, model, engine, trigger, paid_with, ok, calls, tokens_in, tokens_out, cost_usd)
  select (u.created_at at time zone 'UTC')::date, u.account_id, u.feature, u.section, u.step, u.provider, u.model, u.engine, u.trigger, u.paid_with, u.ok,
    count(*)::integer, sum(u.tokens_in), sum(u.tokens_out), sum(u.cost_usd)
  from public.ai_usage u
  where u.created_at >= (v_from::timestamp at time zone 'UTC') and u.created_at < (v_today::timestamp at time zone 'UTC')
  group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11;
  get diagnostics v_rolled = row_count;
  delete from public.ai_usage where created_at < ((v_today - 90)::timestamp at time zone 'UTC');
  get diagnostics v_deleted = row_count;
  delete from public.rate_counters where reset_at < now() - interval '1 day';
  return jsonb_build_object('from', v_from, 'rows', v_rolled, 'deleted', v_deleted);
end $$;
revoke all on function public.admin_usage_rollup() from public, anon, authenticated;
