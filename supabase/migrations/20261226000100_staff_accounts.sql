-- Staff accounts of their own, apart from customer accounts.
--
-- Until now a staff member was a customer login with a row in `staff_members`: one account, one session, two roles.
-- From here on staff are their own records with their own password and their own login session (the staff login
-- page, /admin-login). A staff account and a customer account share nothing, also when they use the same email
-- address: logging in to one never opens the other, and changing or removing one never touches the other.
--
-- Everything here is server-only: Row Level Security is on with no policies, and the functions can only be run with
-- the service key.

-- ---------- Accounts ----------
create table public.staff_accounts (
  id              uuid primary key default gen_random_uuid(),
  -- Always lower case, so one person cannot be added twice.
  email           text not null unique check (email = lower(email)),
  role            text not null check (role in ('super_admin', 'sales', 'marketing', 'accountant', 'support')),
  status          text not null default 'active' check (status in ('active', 'disabled')),
  -- Made by the server (scrypt). Empty until the person has chosen a password through the emailed link.
  password_hash   text,
  password_set_at timestamptz,
  last_login_at   timestamptz,
  added_by        uuid references public.staff_accounts on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
alter table public.staff_accounts enable row level security;

-- ---------- Login sessions ----------
-- The browser holds a random token in a cookie; only its SHA-256 is kept here, so reading this table logs nobody in.
create table public.staff_sessions (
  token_hash   text primary key,
  staff_id     uuid not null references public.staff_accounts on delete cascade,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at   timestamptz not null
);
create index staff_sessions_staff_idx on public.staff_sessions (staff_id);
alter table public.staff_sessions enable row level security;

-- ---------- Links to choose a password ----------
-- Sent by email when a staff member is added and when they have forgotten their password. One use each.
create table public.staff_password_links (
  token_hash text primary key,
  staff_id   uuid not null references public.staff_accounts on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz
);
create index staff_password_links_staff_idx on public.staff_password_links (staff_id);
alter table public.staff_password_links enable row level security;

-- ---------- The people who are staff today ----------
-- They keep their role and access. No password comes with them: each chooses one with "Forgot password?" on the
-- staff login page. What they did so far stays under their name.
insert into public.staff_accounts (email, role, status, created_at, updated_at)
select lower(trim(m.email)), m.role, m.status, m.created_at, m.updated_at
from public.staff_members m
on conflict (email) do nothing;

update public.staff_accounts a set added_by = adder.id
from public.staff_members m
  join public.staff_members am on am.user_id = m.added_by
  join public.staff_accounts adder on adder.email = lower(trim(am.email))
where a.email = lower(trim(m.email));

update public.admin_audit_log l set actor_id = a.id
from public.staff_members m join public.staff_accounts a on a.email = lower(trim(m.email))
where l.actor_id = m.user_id;

update public.admin_audit_log l set target_user_id = a.id
from public.staff_members m join public.staff_accounts a on a.email = lower(trim(m.email))
where l.target_user_id = m.user_id and l.action like 'staff.%';

update public.editor_articles e set created_by = a.id
from public.staff_members m join public.staff_accounts a on a.email = lower(trim(m.email))
where e.created_by = m.user_id;

-- Who suspended an account is a staff member now, no longer a customer login.
alter table public.account_suspensions drop constraint account_suspensions_suspended_by_fkey;
update public.account_suspensions s set suspended_by = a.id
from public.staff_members m join public.staff_accounts a on a.email = lower(trim(m.email))
where s.suspended_by = m.user_id;

drop table public.staff_members;

-- ---------- Functions ----------

-- Starts a login session (12 hours) and clears the person's expired ones.
create function public.staff_open_session(p_staff uuid, p_token_hash text)
returns void
language sql security definer set search_path = '' as $$
  delete from public.staff_sessions where staff_id = p_staff and expires_at <= now();
  insert into public.staff_sessions (token_hash, staff_id, expires_at) values (p_token_hash, p_staff, now() + interval '12 hours');
  update public.staff_accounts set last_login_at = now() where id = p_staff;
$$;
revoke all on function public.staff_open_session(uuid, text) from public, anon, authenticated;

-- Who a session belongs to. Nothing comes back when the session has ended or the person's access is turned off.
-- Using the admin area keeps the session going: it ends 12 hours after the last request, and after 7 days at most.
create function public.staff_session(p_token_hash text)
returns table (id uuid, email text, role text)
language sql security definer set search_path = '' as $$
  update public.staff_sessions s
  set last_seen_at = now(), expires_at = least(now() + interval '12 hours', s.created_at + interval '7 days')
  from public.staff_accounts a
  where s.token_hash = p_token_hash and s.expires_at > now() and a.id = s.staff_id and a.status = 'active'
  returning a.id, a.email, a.role
$$;
revoke all on function public.staff_session(text) from public, anon, authenticated;

-- Uses a password link once: saves the new password and logs the person out everywhere. Returns the account, or
-- nothing when the link was already used, has expired, or the person's access is turned off.
create function public.staff_use_password_link(p_token_hash text, p_password_hash text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_staff uuid;
begin
  update public.staff_password_links l set used_at = now()
  from public.staff_accounts a
  where l.token_hash = p_token_hash and l.used_at is null and l.expires_at > now()
    and a.id = l.staff_id and a.status = 'active'
  returning l.staff_id into v_staff;
  if v_staff is null then return null; end if;
  update public.staff_accounts set password_hash = p_password_hash, password_set_at = now(), updated_at = now() where id = v_staff;
  delete from public.staff_sessions where staff_id = v_staff;
  delete from public.staff_password_links where staff_id = v_staff and token_hash <> p_token_hash;
  return v_staff;
end $$;
revoke all on function public.staff_use_password_link(text, text) from public, anon, authenticated;
