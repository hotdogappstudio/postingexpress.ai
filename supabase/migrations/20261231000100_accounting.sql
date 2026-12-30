-- Accounting (/admin/accounting): a copy of Stripe's own records of what happened to the money after a card was
-- charged. Stripe's ledger ("balance transactions") has one line per movement: a payment with the fee Stripe kept,
-- a refund, a dispute, a payout to our bank. The server copies it here (server/services/billing/ledger.ts), so the
-- reports are fast and their totals can be checked against Stripe.
-- Amounts are in the currency's smallest unit (cents for USD), in the currency Stripe pays out in.
-- `livemode` is false for records made with a Stripe test key. Test and real records are never added together.
-- Everything here is server-only: Row Level Security is on with no policies, and the functions need the service key.

-- ---------- Payouts: transfers from Stripe to our bank ----------
create table public.stripe_payouts (
  id              text primary key,
  livemode        boolean not null,
  -- What reaches the bank.
  amount          bigint not null,
  currency        text not null,
  status          text not null,
  -- False for a payout somebody started by hand in Stripe: Stripe does not say which payments are in it.
  automatic       boolean not null default true,
  created_at      timestamptz not null,
  arrival_date    date not null,
  bank_name       text,
  bank_last4      text,
  failure_message text,
  -- Set once the ledger lines inside this payout have been copied.
  lines_synced_at timestamptz,
  synced_at       timestamptz not null default now()
);
create index stripe_payouts_created_idx on public.stripe_payouts (livemode, created_at desc);
alter table public.stripe_payouts enable row level security;

-- ---------- The ledger: every movement on our Stripe balance ----------
create table public.stripe_balance_txns (
  id                 text primary key,
  livemode           boolean not null,
  -- Our own grouping of Stripe's many types (see shared/utils/accounting.ts).
  kind               text not null check (kind in ('payment', 'refund', 'dispute', 'fee', 'payout', 'other')),
  type               text not null,
  reporting_category text,
  description        text,
  -- `amount` is before Stripe's fee, `net` is after it: net = amount - fee. Refunds and payouts are negative.
  amount             bigint not null,
  fee                bigint not null default 0,
  net                bigint not null,
  currency           text not null,
  created_at         timestamptz not null,
  available_on       timestamptz,
  source_id          text,
  charge_id          text,
  payment_intent_id  text,
  customer_id        text,
  -- The payout that carried this line to the bank. Empty until it has been paid out.
  payout_id          text,
  -- Which invoice and which account this line belongs to. No foreign key: the record outlives a deleted account.
  invoice_id         text,
  user_id            uuid,
  -- Set once the invoice and account have been looked up (also when none was found).
  linked_at          timestamptz,
  synced_at          timestamptz not null default now()
);
create index stripe_balance_txns_created_idx on public.stripe_balance_txns (livemode, created_at desc);
create index stripe_balance_txns_payout_idx  on public.stripe_balance_txns (payout_id) where payout_id is not null;
create index stripe_balance_txns_charge_idx  on public.stripe_balance_txns (charge_id) where charge_id is not null;
create index stripe_balance_txns_intent_idx  on public.stripe_balance_txns (payment_intent_id) where payment_intent_id is not null;
create index stripe_balance_txns_invoice_idx on public.stripe_balance_txns (invoice_id) where invoice_id is not null;
create index stripe_balance_txns_unlinked_idx on public.stripe_balance_txns (created_at desc) where linked_at is null;
alter table public.stripe_balance_txns enable row level security;

-- ---------- Disputes: a customer's bank asks for the money back ----------
create table public.stripe_disputes (
  id                text primary key,
  livemode          boolean not null,
  charge_id         text,
  payment_intent_id text,
  -- In the currency the customer was charged in.
  amount            bigint not null,
  currency          text not null,
  reason            text not null,
  status            text not null,
  created_at        timestamptz not null,
  -- The deadline for our answer.
  evidence_due_at   timestamptz,
  synced_at         timestamptz not null default now()
);
create index stripe_disputes_created_idx on public.stripe_disputes (livemode, created_at desc);
alter table public.stripe_disputes enable row level security;

-- ---------- How far the copy has got ----------
-- One row per list and mode ('txns:live', 'payouts:test'...). Stripe hands lists out newest first, a page at a time.
-- A pass that runs out of time keeps its place in `cursor` and carries on next time, so a long history is copied in
-- full however many runs it takes. Times are Unix seconds, as Stripe uses them.
create table public.stripe_sync_state (
  key               text primary key,
  cursor            text,
  -- The pass that is running reads everything created from this moment on.
  since             bigint not null default 0,
  pass_started      bigint,
  -- When the last finished pass started. Empty until the first full copy is done.
  completed_through bigint,
  updated_at        timestamptz not null default now()
);
alter table public.stripe_sync_state enable row level security;

-- Writes the invoice and account found for a batch of ledger lines: [{ "id": "txn_...", "invoice_id": "in_...", "user_id": "..." }].
create function public.stripe_link_txns(p_rows jsonb)
returns integer
language sql security definer set search_path = '' as $$
  with done as (
    update public.stripe_balance_txns t
    set invoice_id = r.invoice_id, user_id = r.user_id, linked_at = now()
    from jsonb_to_recordset(p_rows) as r(id text, invoice_id text, user_id uuid)
    where t.id = r.id
    returning 1
  )
  select count(*)::integer from done
$$;
revoke all on function public.stripe_link_txns(jsonb) from public, anon, authenticated;

-- ---------- Reports ----------
-- Dates are the staff member's own calendar days (`p_tz` is their time zone), both ends included, as in the other
-- admin reports. A ledger line counts on the day it was made, a payout on the day it was sent.

-- A period's money, one row per currency: what was charged, what went back, what Stripe kept, what is left, and what
-- was sent to the bank. net = gross - refunds - disputes - fees + other.
create function public.admin_accounting_summary(p_from date, p_to date, p_tz text default 'UTC', p_live boolean default true)
returns table (
  currency text, gross bigint, refunds bigint, disputes bigint, fees bigint, other bigint, net bigint,
  payments integer, refund_count integer, paid_out bigint, payouts integer, failed_payouts integer
)
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
  ), t as (
    select x.currency,
      coalesce(sum(x.amount) filter (where x.kind = 'payment'), 0) as gross,
      coalesce(-(sum(x.amount) filter (where x.kind = 'refund')), 0) as refunds,
      coalesce(-(sum(x.amount) filter (where x.kind = 'dispute')), 0) as disputes,
      -- The fee on each line, plus the charges Stripe makes on their own lines (those are negative amounts).
      coalesce(sum(x.fee), 0) - coalesce(sum(x.amount) filter (where x.kind = 'fee'), 0) as fees,
      coalesce(sum(x.amount) filter (where x.kind = 'other'), 0) as other,
      coalesce(sum(x.net), 0) as net,
      count(*) filter (where x.kind = 'payment' and x.amount > 0) as payments,
      count(*) filter (where x.kind = 'refund' and x.amount < 0) as refund_count
    from public.stripe_balance_txns x, r
    where x.livemode = p_live and x.kind <> 'payout' and x.created_at >= r.a and x.created_at < r.z
    group by x.currency
  ), p as (
    select y.currency,
      coalesce(sum(y.amount) filter (where y.status not in ('failed', 'canceled')), 0) as paid_out,
      count(*) filter (where y.status not in ('failed', 'canceled')) as payouts,
      count(*) filter (where y.status = 'failed') as failed_payouts
    from public.stripe_payouts y, r
    where y.livemode = p_live and y.created_at >= r.a and y.created_at < r.z
    group by y.currency
  )
  select coalesce(t.currency, p.currency),
    coalesce(t.gross, 0)::bigint, coalesce(t.refunds, 0)::bigint, coalesce(t.disputes, 0)::bigint,
    coalesce(t.fees, 0)::bigint, coalesce(t.other, 0)::bigint, coalesce(t.net, 0)::bigint,
    coalesce(t.payments, 0)::integer, coalesce(t.refund_count, 0)::integer,
    coalesce(p.paid_out, 0)::bigint, coalesce(p.payouts, 0)::integer, coalesce(p.failed_payouts, 0)::integer
  from t full join p on p.currency = t.currency
  order by coalesce(t.gross, 0) desc, 1
$$;
revoke all on function public.admin_accounting_summary(date, date, text, boolean) from public, anon, authenticated;

-- Payouts sent in a period, newest first, each with what it is made of. `p_id` picks one payout, whatever the dates.
-- `lines` is 0 for a payout whose ledger lines are not known (made by hand, or not copied yet).
create function public.admin_payouts(
  p_from date default null, p_to date default null, p_tz text default 'UTC', p_live boolean default true,
  p_id text default null, p_limit integer default 25, p_offset integer default 0
)
returns table (
  id text, amount bigint, currency text, status text, automatic boolean, created_at timestamptz, arrival_date date,
  bank_name text, bank_last4 text, failure_message text, lines integer,
  gross bigint, refunds bigint, disputes bigint, fees bigint, other bigint, net bigint, total bigint
)
language sql stable security definer set search_path = '' as $$
  with picked as (
    select y.id, y.amount, y.currency, y.status, y.automatic, y.created_at, y.arrival_date,
      y.bank_name, y.bank_last4, y.failure_message, count(*) over () as total
    from public.stripe_payouts y
    where y.livemode = p_live
      and (p_id is null or y.id = p_id)
      and (p_from is null or y.created_at >= (p_from::timestamp at time zone p_tz))
      and (p_to is null or y.created_at < ((p_to + 1)::timestamp at time zone p_tz))
    order by y.created_at desc, y.id desc
    limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0)
  )
  select k.id, k.amount, k.currency, k.status, k.automatic, k.created_at, k.arrival_date,
    k.bank_name, k.bank_last4, k.failure_message, b.lines,
    b.gross, b.refunds, b.disputes, b.fees, b.other, b.net, k.total
  from picked k
  left join lateral (
    select count(*)::integer as lines,
      coalesce(sum(x.amount) filter (where x.kind = 'payment'), 0)::bigint as gross,
      coalesce(-(sum(x.amount) filter (where x.kind = 'refund')), 0)::bigint as refunds,
      coalesce(-(sum(x.amount) filter (where x.kind = 'dispute')), 0)::bigint as disputes,
      (coalesce(sum(x.fee), 0) - coalesce(sum(x.amount) filter (where x.kind = 'fee'), 0))::bigint as fees,
      coalesce(sum(x.amount) filter (where x.kind = 'other'), 0)::bigint as other,
      coalesce(sum(x.net), 0)::bigint as net
    from public.stripe_balance_txns x
    where x.payout_id = k.id and x.kind <> 'payout'
  ) b on true
  order by k.created_at desc, k.id desc
$$;
revoke all on function public.admin_payouts(date, date, text, boolean, text, integer, integer) from public, anon, authenticated;

-- Ledger lines, newest first, each with its customer, its entry in our billing history and the payout it went out in.
-- Empty dates mean no limit on that side. `p_payout` lists what one payout is made of.
create function public.admin_ledger(
  p_from date default null, p_to date default null, p_tz text default 'UTC', p_live boolean default true,
  p_kinds text[] default null, p_search text default null, p_payout text default null,
  p_limit integer default 25, p_offset integer default 0
)
returns table (
  id text, created_at timestamptz, kind text, type text, description text, amount bigint, fee bigint, net bigint,
  currency text, available_on timestamptz, payout_id text, payout_arrival date, payout_status text,
  charge_id text, invoice_id text, user_id uuid, email text, full_name text,
  event_id bigint, event_at timestamptz, event_type text, event_plan text, event_cents integer, event_detail text,
  event_card_last4 text, invoice_number text, total bigint
)
language sql stable security definer set search_path = '' as $$
  select t.id, t.created_at, t.kind, t.type, t.description, t.amount, t.fee, t.net,
    t.currency, t.available_on, t.payout_id, y.arrival_date, y.status,
    t.charge_id, t.invoice_id, u.id, u.email::text, p.full_name,
    e.id, e.created_at, e.type, e.plan::text, e.amount_cents, e.detail,
    e.card_last4, e.invoice_number, count(*) over ()
  from public.stripe_balance_txns t
  left join public.billing_events e on e.stripe_invoice_id = t.invoice_id
  left join auth.users u on u.id = coalesce(e.user_id, t.user_id)
  left join public.profiles p on p.id = u.id
  left join public.stripe_payouts y on y.id = t.payout_id
  where t.livemode = p_live
    and (p_payout is null or t.payout_id = p_payout)
    and (p_kinds is null or t.kind = any (p_kinds))
    and (p_from is null or t.created_at >= (p_from::timestamp at time zone p_tz))
    and (p_to is null or t.created_at < ((p_to + 1)::timestamp at time zone p_tz))
    and (p_search is null
      or u.email ilike '%' || p_search || '%'
      or p.full_name ilike '%' || p_search || '%'
      or e.invoice_number ilike '%' || p_search || '%'
      or p_search in (t.id, t.charge_id, t.payment_intent_id, t.payout_id, t.invoice_id))
  order by t.created_at desc, t.id desc
  limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0)
$$;
revoke all on function public.admin_ledger(date, date, text, boolean, text[], text, text, integer, integer) from public, anon, authenticated;

-- Every dispute, the ones that wait for our answer first. The customer is found through the disputed payment.
create function public.admin_disputes(p_live boolean default true, p_limit integer default 50, p_offset integer default 0)
returns table (
  id text, amount bigint, currency text, reason text, status text, created_at timestamptz, evidence_due_at timestamptz,
  user_id uuid, email text, full_name text, invoice_number text, total bigint
)
language sql stable security definer set search_path = '' as $$
  select d.id, d.amount, d.currency, d.reason, d.status, d.created_at, d.evidence_due_at,
    u.id, u.email::text, p.full_name, e.invoice_number, count(*) over ()
  from public.stripe_disputes d
  left join lateral (
    select t.invoice_id, t.user_id
    from public.stripe_balance_txns t
    where t.charge_id = d.charge_id and t.kind = 'payment'
    order by t.created_at
    limit 1
  ) c on true
  left join public.billing_events e on e.stripe_invoice_id = c.invoice_id
  left join auth.users u on u.id = coalesce(e.user_id, c.user_id)
  left join public.profiles p on p.id = u.id
  where d.livemode = p_live
  order by (d.status in ('needs_response', 'warning_needs_response', 'appeal_needs_response')) desc, d.created_at desc, d.id
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
$$;
revoke all on function public.admin_disputes(boolean, integer, integer) from public, anon, authenticated;
