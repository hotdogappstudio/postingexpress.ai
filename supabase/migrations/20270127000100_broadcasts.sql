-- Broadcast emails: one email from staff to every registered login (a seasonal greeting, an announcement). Staff
-- write it in the admin Inbox under Broadcasts: a cover picture, a subject, the text and a footer, in English and in
-- each of the website's other languages. Pressing Send lists everyone who gets it, once, and a timed job then hands
-- the emails to the mail service a hundred at a time (server/services/broadcast.service.ts).
--
-- Every email has an unsubscribe link. Someone who used it is left out of every later broadcast (`email_optouts`).
-- That only concerns broadcasts: receipts, password links and replies to their own questions still reach them.
--
-- Server-only, like everything else in the admin area: Row Level Security is on with no policies, and the functions
-- can only be run with the service key.

-- ---------- The email ----------
create table public.email_broadcasts (
  id               uuid primary key default gen_random_uuid(),
  -- 'draft': being written. 'sending': Send was pressed, emails are going out. 'sent': everyone was handled.
  -- 'canceled': staff stopped it; what had not gone out yet stays unsent.
  status           text not null default 'draft' check (status in ('draft', 'sending', 'sent', 'canceled')),
  -- The cover picture chosen from the website's library (Website → Files). A draft whose picture is deleted there
  -- simply has no cover again.
  cover_media_id   uuid references public.site_media (id) on delete set null,
  -- Filled in when Send is pressed: the address of the email's own copy of the picture, so renaming or deleting the
  -- picture in the library later never breaks an email that is already in people's mailboxes.
  cover_url        text check (cover_url is null or char_length(cover_url) <= 600),
  cover_alt        text not null default '' check (char_length(cover_alt) <= 300),
  -- The words, per language as in the page address (shared/utils/uiLanguages.ts):
  --   {"en": {"subject": "…", "body": "…", "footer": "…"}, "jp": {"subject": "…", "body": "…", "footer": "…", "manual": true, "from": "…"}}
  -- `manual`: a person typed or corrected that language. `from`: a fingerprint of the English it was made from, so
  -- a language whose English was changed afterwards can be told apart (see shared/utils/broadcast.ts).
  texts            jsonb not null default '{}',
  -- Why sending is held up right now (the mail service's daily limit, for example). Empty when nothing is.
  note             text not null default '' check (char_length(note) <= 500),
  -- Who wrote it and who pressed Send. The emails stay when the staff account is removed later.
  created_by       uuid references public.staff_accounts on delete set null,
  created_by_email text not null,
  sent_by_email    text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- When Send was pressed, when the last email was handled, and when staff stopped it.
  sent_at          timestamptz,
  finished_at      timestamptz,
  canceled_at      timestamptz
);
create index email_broadcasts_created_idx on public.email_broadcasts (created_at desc);
create index email_broadcasts_sending_idx on public.email_broadcasts (sent_at) where status = 'sending';
alter table public.email_broadcasts enable row level security;

-- ---------- Who gets it ----------
-- One row per person per broadcast, written once when Send is pressed.
create table public.email_broadcast_recipients (
  id           uuid primary key default gen_random_uuid(),
  broadcast_id uuid not null references public.email_broadcasts on delete cascade,
  -- The login. Empty once that login was deleted.
  user_id      uuid references auth.users on delete set null,
  email        text not null check (email = lower(email) and char_length(email) <= 320),
  -- The language version this person gets: their own when the broadcast has it, English otherwise.
  lang         text not null default 'en' check (lang ~ '^[a-z]{2,3}(-[a-z]{2,4})?$'),
  -- Emails go to the mail service in fixed groups of a hundred. A group always holds the same people, so a call
  -- whose answer was lost can be repeated under the same name and the mail service sends nothing twice.
  batch        integer not null default 0,
  -- True once the group was refused as a whole (one bad address in it): its people are then sent one by one.
  solo         boolean not null default false,
  -- 'waiting': not handed over yet. 'sending': a run of the job has taken it. 'sent': the mail service accepted it.
  -- 'failed': the mail service refused it, it bounced, or it could not be handed over after several tries.
  status       text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed')),
  tries        integer not null default 0,
  claimed_at   timestamptz,
  sent_at      timestamptz,
  -- The mail service's own id of the email, to match a bounce or a spam complaint that comes back later.
  resend_id    text check (resend_id is null or char_length(resend_id) <= 80),
  error        text check (error is null or char_length(error) <= 300),
  -- Secret used in this email's unsubscribe link. Never shown to anyone but the person it was sent to.
  token        text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  unique (broadcast_id, email)
);
create unique index email_broadcast_recipients_token_idx on public.email_broadcast_recipients (token);
create index email_broadcast_recipients_queue_idx on public.email_broadcast_recipients (broadcast_id, status, batch);
create index email_broadcast_recipients_resend_idx on public.email_broadcast_recipients (resend_id) where resend_id is not null;
create index email_broadcast_recipients_user_idx on public.email_broadcast_recipients (user_id) where user_id is not null;
alter table public.email_broadcast_recipients enable row level security;

-- ---------- Who asked not to get them ----------
-- 'unsubscribed': the person used the unsubscribe link (they can undo it from the page that link opens).
-- 'complaint': they marked a broadcast as spam in their mail app. 'bounce': their address does not exist any more.
create table public.email_optouts (
  user_id      uuid primary key references auth.users on delete cascade,
  email        text not null,
  reason       text not null default 'unsubscribed' check (reason in ('unsubscribed', 'complaint', 'bounce')),
  -- The broadcast whose email led to it.
  broadcast_id uuid references public.email_broadcasts on delete set null,
  created_at   timestamptz not null default now()
);
alter table public.email_optouts enable row level security;

-- ---------- Functions ----------

-- Everyone a broadcast goes to right now: every login with a confirmed email address whose seat on an account is
-- switched on (the owner, and team members who accepted their invite). Left out: suspended accounts, logins that
-- are banned or deleted, and anyone in `email_optouts`. `ui_language` is the language saved on the login ('en' when
-- none is); the retired 'zh-hk' counts as 'zh-tw', as everywhere else.
create function public.broadcast_audience()
returns table (user_id uuid, email text, ui_language text)
language sql stable security definer set search_path = '' as $$
  select u.id, lower(u.email::text), coalesce(case when p.ui_language = 'zh-hk' then 'zh-tw' else p.ui_language end, 'en')
  from auth.users u
  join public.account_members m on m.user_id = u.id and m.status = 'active'
  left join public.profiles p on p.id = u.id
  where u.email_confirmed_at is not null
    and coalesce(u.email, '') <> ''
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= now())
    and not exists (select 1 from public.account_suspensions x where x.account_id = m.account_id)
    and not exists (select 1 from public.email_optouts o where o.user_id = u.id)
$$;
revoke all on function public.broadcast_audience() from public, anon, authenticated;

-- How many people a broadcast would go to, by the language saved on their login. For the box that asks "Send to
-- 1,234 people?" before anything goes out.
create function public.broadcast_audience_counts()
returns table (lang text, people integer)
language sql stable security definer set search_path = '' as $$
  select a.ui_language, count(*)::integer from public.broadcast_audience() a group by 1
$$;
revoke all on function public.broadcast_audience_counts() from public, anon, authenticated;

-- Puts the words of one language into a draft, and touches no other language. "Translate with AI" saves each
-- language this way the moment it is done, so two that finish together do not undo each other. Gives back false
-- when the broadcast is not a draft any more (or is gone): nothing is changed then.
create function public.set_broadcast_version(p_id uuid, p_lang text, p_version jsonb)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_lang !~ '^[a-z]{2,3}(-[a-z]{2,4})?$' or jsonb_typeof(p_version) is distinct from 'object' then return false; end if;
  update public.email_broadcasts b
  set texts = jsonb_set(b.texts, array[p_lang], p_version, true), updated_at = now()
  where b.id = p_id and b.status = 'draft';
  return found;
end $$;
revoke all on function public.set_broadcast_version(uuid, text, jsonb) from public, anon, authenticated;

-- Send was pressed: the draft becomes 'sending' and everyone who gets it is listed, in one step, so a second press
-- (or two staff members at once) cannot list them twice. `p_langs` are the languages the broadcast has a version
-- in; everyone else gets English. Gives back how many people were listed: 0 when there is nobody to send to (the
-- draft then stays a draft), -1 when it is not a draft any more.
create function public.start_broadcast(p_id uuid, p_langs text[], p_by text, p_batch integer default 100)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  listed integer;
begin
  update public.email_broadcasts b
  set status = 'sending', sent_at = now(), sent_by_email = p_by, updated_at = now(), note = '', finished_at = null, canceled_at = null
  where b.id = p_id and b.status = 'draft';
  if not found then return -1; end if;

  insert into public.email_broadcast_recipients (broadcast_id, user_id, email, lang, batch)
  select p_id, a.user_id, a.email,
    case when a.ui_language = any (coalesce(p_langs, '{}')) then a.ui_language else 'en' end,
    ((row_number() over (order by a.email) - 1) / least(greatest(coalesce(p_batch, 100), 1), 100))::integer
  from public.broadcast_audience() a
  on conflict (broadcast_id, email) do nothing;
  get diagnostics listed = row_count;

  if listed = 0 then
    update public.email_broadcasts b set status = 'draft', sent_at = null, sent_by_email = null where b.id = p_id;
  end if;
  return listed;
end $$;
revoke all on function public.start_broadcast(uuid, text[], text, integer) from public, anon, authenticated;

-- Takes the next groups of people to email, for one run of the job, and marks them as taken in the same step: two
-- runs at the same moment never get the same person (the lock makes them take turns). Only broadcasts that are
-- still 'sending' count, the one that was sent first goes first, and a group is always taken whole. A group that a
-- run took more than ten minutes ago and never finished (the server stopped in the middle) is taken again.
-- At most ten groups at a time: the answer to one database call holds 1,000 rows at most.
create function public.claim_broadcast_recipients(p_batches integer default 8)
returns table (r_id uuid, r_broadcast uuid, r_batch integer, r_solo boolean, r_email text, r_lang text, r_token text)
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.broadcast_send'));
  return query
  with pick as (
    select r.broadcast_id, r.batch
    from public.email_broadcast_recipients r
    join public.email_broadcasts b on b.id = r.broadcast_id and b.status = 'sending'
    where r.status = 'waiting' or (r.status = 'sending' and r.claimed_at < now() - interval '10 minutes')
    group by r.broadcast_id, r.batch, b.sent_at
    order by b.sent_at, r.broadcast_id, r.batch
    limit least(greatest(coalesce(p_batches, 8), 1), 10)
  )
  update public.email_broadcast_recipients r
  set status = 'sending', claimed_at = now()
  from pick
  where r.broadcast_id = pick.broadcast_id and r.batch = pick.batch
    and (r.status = 'waiting' or (r.status = 'sending' and r.claimed_at < now() - interval '10 minutes'))
  returning r.id, r.broadcast_id, r.batch, r.solo, r.email, r.lang, r.token;
end $$;
revoke all on function public.claim_broadcast_recipients(integer) from public, anon, authenticated;

-- The mail service accepted these emails. `p_resend_ids` are its ids for them, in the same order.
create function public.broadcast_mark_sent(p_ids uuid[], p_resend_ids text[])
returns void
language sql security definer set search_path = '' as $$
  update public.email_broadcast_recipients r
  set status = 'sent', sent_at = now(), resend_id = nullif(x.resend_id, ''), error = null
  from unnest(p_ids, p_resend_ids) as x(id, resend_id)
  where r.id = x.id and r.status = 'sending'
$$;
revoke all on function public.broadcast_mark_sent(uuid[], text[]) from public, anon, authenticated;

-- These people go back in line untouched: the run had no time left for them, or the mail service's limit for the
-- day is used up. It does not count as a try.
create function public.broadcast_release(p_ids uuid[])
returns void
language sql security definer set search_path = '' as $$
  update public.email_broadcast_recipients r
  set status = 'waiting', claimed_at = null
  where r.id = any (p_ids) and r.status = 'sending'
$$;
revoke all on function public.broadcast_release(uuid[]) from public, anon, authenticated;

-- Handing these emails over went wrong (the mail service did not answer, or answered with an error of its own):
-- they go back in line for the next run, and after `p_max` tries they count as failed.
create function public.broadcast_retry(p_ids uuid[], p_error text, p_max integer default 5)
returns void
language sql security definer set search_path = '' as $$
  update public.email_broadcast_recipients r
  set tries = r.tries + 1,
      status = case when r.tries + 1 >= greatest(coalesce(p_max, 5), 1) then 'failed' else 'waiting' end,
      error = left(coalesce(p_error, ''), 300),
      claimed_at = null
  where r.id = any (p_ids) and r.status = 'sending'
$$;
revoke all on function public.broadcast_retry(uuid[], text, integer) from public, anon, authenticated;

-- A broadcast nobody is waiting in any more is done. Gives back the ones that were just finished.
create function public.finish_broadcasts()
returns setof uuid
language sql security definer set search_path = '' as $$
  update public.email_broadcasts b
  set status = 'sent', finished_at = now(), updated_at = now(), note = ''
  where b.status = 'sending'
    and not exists (
      select 1 from public.email_broadcast_recipients r
      where r.broadcast_id = b.id and r.status in ('waiting', 'sending')
    )
  returning b.id
$$;
revoke all on function public.finish_broadcasts() from public, anon, authenticated;

-- How far each broadcast is: everyone listed, who still waits (taken by a run or not), who was sent it, who failed.
create function public.broadcast_progress(p_ids uuid[])
returns table (broadcast_id uuid, total integer, waiting integer, sent integer, failed integer)
language sql stable security definer set search_path = '' as $$
  select r.broadcast_id,
    count(*)::integer,
    (count(*) filter (where r.status in ('waiting', 'sending')))::integer,
    (count(*) filter (where r.status = 'sent'))::integer,
    (count(*) filter (where r.status = 'failed'))::integer
  from public.email_broadcast_recipients r
  where r.broadcast_id = any (p_ids)
  group by r.broadcast_id
$$;
revoke all on function public.broadcast_progress(uuid[]) from public, anon, authenticated;

-- Someone used the unsubscribe link of a broadcast email (`p_token` is the secret in that link). Their login gets
-- no more broadcasts, and they are taken off the list of any broadcast that has not reached them yet. Gives back
-- whether the link was a real one. A link that belonged to a login that was deleted since is real too: there is
-- simply nobody left to unsubscribe.
create function public.broadcast_unsubscribe(p_token text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  who record;
begin
  select r.user_id, r.email, r.broadcast_id into who
  from public.email_broadcast_recipients r where r.token = p_token;
  if not found then return false; end if;
  if who.user_id is null then return true; end if;

  insert into public.email_optouts (user_id, email, reason, broadcast_id)
  values (who.user_id, who.email, 'unsubscribed', who.broadcast_id)
  on conflict (user_id) do nothing;

  delete from public.email_broadcast_recipients r where r.user_id = who.user_id and r.status = 'waiting';
  return true;
end $$;
revoke all on function public.broadcast_unsubscribe(text) from public, anon, authenticated;

-- "Undo" on the page the unsubscribe link opens: the person gets broadcasts again. Only what they did themselves
-- can be undone this way: someone who marked an email as spam, or whose address bounced, stays out.
create function public.broadcast_resubscribe(p_token text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
begin
  select r.user_id into who from public.email_broadcast_recipients r where r.token = p_token;
  if not found then return false; end if;
  delete from public.email_optouts o where o.user_id = who and o.reason = 'unsubscribed';
  return true;
end $$;
revoke all on function public.broadcast_resubscribe(text) from public, anon, authenticated;

-- The mail service told us what became of an email it had accepted (`p_resend_id` is its id of that email):
--   'bounce'     it came back. The person counts as failed for that broadcast. With `p_for_good` (the address does
--                not exist) they also get no later broadcast.
--   'complaint'  the person marked it as spam: they get no later broadcast, and "Undo" does not bring them back.
-- Gives back whether the email was one of a broadcast. Every other email we send is not ours to handle here.
create function public.broadcast_feedback(p_resend_id text, p_kind text, p_detail text default '', p_for_good boolean default false)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  who record;
begin
  if p_kind not in ('bounce', 'complaint') then return false; end if;
  select r.id, r.user_id, r.email, r.broadcast_id into who
  from public.email_broadcast_recipients r where r.resend_id = p_resend_id;
  if not found then return false; end if;

  if p_kind = 'bounce' then
    update public.email_broadcast_recipients r
    set status = 'failed', error = left('Bounced: ' || coalesce(nullif(p_detail, ''), 'the address did not accept it'), 300)
    where r.id = who.id;
  end if;

  if who.user_id is not null and (p_kind = 'complaint' or p_for_good) then
    insert into public.email_optouts (user_id, email, reason, broadcast_id)
    values (who.user_id, who.email, p_kind, who.broadcast_id)
    on conflict (user_id) do update set reason = excluded.reason, broadcast_id = excluded.broadcast_id
      where public.email_optouts.reason = 'unsubscribed';
    delete from public.email_broadcast_recipients r where r.user_id = who.user_id and r.status = 'waiting';
  end if;
  return true;
end $$;
revoke all on function public.broadcast_feedback(text, text, text, boolean) from public, anon, authenticated;

-- What the "Translate with AI" button of a broadcast has cost so far in this calendar month (UTC), failed calls
-- included. The cost itself is recorded like every other AI call (`ai_usage`, feature 'broadcast_translate'). The
-- server reads this before it translates and refuses once the monthly limit is reached (BROADCAST_TRANSLATE in
-- shared/utils/broadcast.ts): staff can still type a translation themselves.
create index ai_usage_broadcast_translate_idx on public.ai_usage (created_at) where feature = 'broadcast_translate';

create function public.broadcast_translate_spent()
returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(u.cost_usd), 0)
  from public.ai_usage u
  where u.feature = 'broadcast_translate'
    and u.created_at >= (date_trunc('month', now() at time zone 'UTC') at time zone 'UTC')
$$;
revoke all on function public.broadcast_translate_spent() from public, anon, authenticated;
