-- The language each person reads the website in: the public pages, the dashboard and the emails we send them.
-- It belongs to the login, not the account: two people on one team can each read their own language.
-- (The language new articles are written in is something else: account_settings.language.)
--
-- Empty until the person has a language: it is filled in when they sign up or log in (the language they were reading
-- the website in), and changed whenever they pick another one. The codes are the ones in shared/utils/uiLanguages.ts,
-- such as 'en', 'ja' and 'zh-tw'. Which of them exist is checked by the server, so a new language needs no migration.
alter table public.profiles
  add column ui_language text check (ui_language is null or ui_language ~ '^[a-z]{2,3}(-[a-z]{2,4})?$');
