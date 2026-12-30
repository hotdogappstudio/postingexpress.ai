-- The switch offer: a customer on one of the plans sold before the modules (Explore, Growth, Accelerate as one plan)
-- may move to the modules (SEO & GEO Scan, AI Content). The rules are in shared/utils/planSwitch.ts, the code in
-- server/services/billing/switch.ts.
--
-- Only adds one column and one table. Nothing that exists is changed, and no row is rewritten.

-- switch_notice_at: when the notice email about the new plans went out to this account ("[Action required] Important
-- notice: new module plans start on ..."). Empty until then. The offer stays open for 30 days from that day; an
-- account that has had the email is never sent it a second time.
alter table public.subscriptions add column switch_notice_at timestamptz;

-- One row for every time a customer agreed to the terms of the switch and pressed "Switch": the record of the
-- agreement, and of what happened to the money. A row is written before anything is charged.
-- Server-only: Row Level Security on with no policies, so only the server (service key) reads or writes.
--
--   user_id         the account (its owner's id, like subscriptions.user_id)
--   agreed_by       the login that ticked "I have read and agree" and pressed the button; agreed_email is its email
--                   address on that day (kept as text, so the record still says who when a login is deleted)
--   terms_version   which wording of the terms was on the page (SWITCH_TERMS_VERSION)
--   from_plan, from_cycle   the old plan: 'starter' (Explore), 'growth', 'agency' (Accelerate); 'monthly' or 'yearly'
--   to_modules      what was picked: {"scan": "growth" | null, "content": "starter" | null, "social": true | false}
--   to_cycle        'monthly' or 'yearly'
--   trial           the account was in its free trial: nothing is charged and nothing refunded
--   charge_cents    what the page said is charged today, and the customer agreed to (US cents)
--   refund_cents    what the page said is refunded: the unused part of the running period's payments (US cents)
--   refunds         the same, payment by payment: [{"paymentId": 123, "cents": 3832}] (ids of billing_events)
--   status          started      the agreement is stored, the payment is being taken
--                   failed       nothing changed: the card was refused, or the switch could not be made (`error`)
--                   done         the account is on the modules, and everything owed was refunded
--                   refund_owed  the account is on the modules and paid, but the refund did not go through: staff
--                                refund it by hand (the owner is emailed the moment it happens)
--   charged_cents   what was really taken from the card
--   refunded_cents  what really went back
--   error           what went wrong, for staff
create table public.plan_switches (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references auth.users on delete cascade,
  agreed_by      uuid references auth.users on delete set null,
  agreed_email   text,
  agreed_at      timestamptz not null default now(),
  terms_version  text not null,
  from_plan      public.plan_tier not null,
  from_cycle     text not null check (from_cycle in ('monthly', 'yearly')),
  to_modules     jsonb not null,
  to_cycle       text not null check (to_cycle in ('monthly', 'yearly')),
  trial          boolean not null,
  charge_cents   integer not null check (charge_cents >= 0),
  refund_cents   integer not null check (refund_cents >= 0),
  refunds        jsonb not null default '[]',
  status         text not null default 'started' check (status in ('started', 'failed', 'done', 'refund_owed')),
  charged_cents  integer check (charged_cents >= 0),
  refunded_cents integer not null default 0 check (refunded_cents >= 0),
  error          text,
  finished_at    timestamptz
);
create index plan_switches_user_idx on public.plan_switches (user_id, agreed_at desc);
-- An account can only be in the middle of one switch: a second press while the first is still taking the payment
-- is refused by the database itself.
create unique index plan_switches_one_at_a_time on public.plan_switches (user_id) where status = 'started';
alter table public.plan_switches enable row level security;
