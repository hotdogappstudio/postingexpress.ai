-- "Customers by country" counted every active plan as paying, test-mode plans included, so it disagreed with the
-- "Subscribers right now" box next to it, which leaves test-mode plans out once real payments (Stripe) are on.
-- The server now says whether only real plans count, the same rule the rest of the admin area uses.
drop function public.admin_country_counts(date, date, text);

create function public.admin_country_counts(p_from date, p_to date, p_tz text default 'UTC', p_real_only boolean default false)
returns table (country text, confirmed boolean, accounts integer, paying integer, new_accounts integer)
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
  ), acc as (
    select u.created_at,
      (s.status::text = 'active' and (not p_real_only or s.provider = 'stripe')) as paying,
      case when upper(btrim(st.country)) ~ '^[A-Z]{2}$' then upper(btrim(st.country)) end as chosen,
      case when upper(btrim(i.signup_country)) ~ '^[A-Z]{2}$' then upper(btrim(i.signup_country)) end as seen
    from auth.users u
    join public.subscriptions s on s.user_id = u.id
    left join public.account_settings st on st.account_id = u.id
    left join public.account_insights i on i.account_id = u.id
  )
  select coalesce(acc.chosen, acc.seen, ''), acc.chosen is not null,
    count(*)::integer,
    (count(*) filter (where acc.paying))::integer,
    (count(*) filter (where acc.created_at >= r.a and acc.created_at < r.z))::integer
  from acc, r
  group by 1, 2
$$;
revoke all on function public.admin_country_counts(date, date, text, boolean) from public, anon, authenticated;
