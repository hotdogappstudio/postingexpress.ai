-- Accounts that never started a trial. Kept in its own migration: Postgres cannot use a new
-- enum value inside the transaction that adds it.
alter type public.sub_status add value if not exists 'free' before 'trialing';
