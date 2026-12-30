-- Inbox: staff can have a customer's message translated into their own language, and their reply translated into the
-- customer's language before it is sent (the Translate buttons in the conversation).
--
-- A translation is made by an AI model, which costs money, so each one is kept here: the same message is paid for
-- once per language, whoever opens the conversation later. The cost itself is recorded like every other AI call
-- (`ai_usage`, feature 'inbox_translate'), which is also what the monthly limit is checked against.

create table public.support_ticket_translations (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.support_tickets on delete cascade,
  -- The message that was translated: the ticket's own id for the question itself, or the id of one of its replies.
  message_id  uuid not null,
  -- The language it was translated into: en, zh-Hant, ja... (INBOX_LANGS in shared/utils/inboxTranslate.ts).
  lang        text not null check (char_length(lang) between 2 and 12),
  -- The language the message was written in, as the AI read it. Empty when it could not tell.
  source_lang text not null default '' check (char_length(source_lang) <= 35),
  -- Empty: the message is already written in `lang`. Kept so the AI is not asked the same thing again.
  body        text check (body is null or char_length(body) between 1 and 60000),
  -- True when the message was very long and only its start was translated.
  cut         boolean not null default false,
  model       text not null,
  cost_usd    numeric(12, 6) not null default 0,
  -- Who pressed Translate. The email stays when the staff account is removed later.
  staff_id    uuid references public.staff_accounts on delete set null,
  staff_email text not null,
  created_at  timestamptz not null default now(),
  unique (message_id, lang)
);
create index support_ticket_translations_ticket_idx on public.support_ticket_translations (ticket_id, lang);

-- Server-only: no policies, so only the service key can read or write it.
alter table public.support_ticket_translations enable row level security;

-- A reply that was translated before it was sent: `body` is what the customer got, this is what the staff member
-- wrote. Teammates read it under the reply, so nobody pays to translate our own words back.
alter table public.support_ticket_replies
  add column original_body text,
  add constraint support_ticket_replies_original_check
    check (original_body is null or (not from_customer and char_length(btrim(original_body)) between 1 and 5000));

-- What Inbox translation has cost so far in this calendar month (UTC), failed calls included. The server reads it
-- before every press of a Translate button and refuses once the monthly limit is reached.
create index ai_usage_inbox_translate_idx on public.ai_usage (created_at) where feature = 'inbox_translate';

create function public.inbox_translate_spent()
returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(u.cost_usd), 0)
  from public.ai_usage u
  where u.feature = 'inbox_translate'
    and u.created_at >= (date_trunc('month', now() at time zone 'UTC') at time zone 'UTC')
$$;
revoke all on function public.inbox_translate_spent() from public, anon, authenticated;
