-- Remarks staff write about a customer, on the customer's page in the admin area.
--
-- For the team only: the customer never sees them. Every remark keeps who wrote it and when, so several people can
-- add to the same account without overwriting each other.
--
-- Server-only: Row Level Security is on with no policies, so it can only be read and written with the service key.

create table public.customer_remarks (
  id          uuid primary key default gen_random_uuid(),
  -- The customer account (its owner). The remarks go when the account is deleted.
  account_id  uuid not null references auth.users on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 2000),
  -- Who wrote it. The name stays readable after that staff member is removed.
  staff_id    uuid references public.staff_accounts on delete set null,
  staff_email text not null,
  staff_role  text,
  created_at  timestamptz not null default now()
);
create index customer_remarks_account_idx on public.customer_remarks (account_id, created_at desc);
alter table public.customer_remarks enable row level security;
