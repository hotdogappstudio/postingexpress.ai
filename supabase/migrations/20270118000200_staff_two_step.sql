-- Two-step login for staff: after the password, a 6-digit code from an authenticator app (Google Authenticator,
-- Microsoft Authenticator, 1Password and the like). Every staff account needs it: someone who has not set it up yet is
-- shown a QR code right after their password, and is only logged in once the first code works.
--
-- Lost phone: a super admin clicks "Reset two-step" in Staff & roles, or, for the last super admin,
-- `npm run db:seed-staff -- <email> two-step`. The person then sets it up again at their next login.
alter table public.staff_accounts
  -- The app's secret, encrypted by the server (server/utils/secret.ts). Kept while it is being set up, too.
  add column totp_secret     text,
  -- When the first code worked. Empty: not set up yet, so the next login shows the QR code.
  add column totp_enabled_at timestamptz,
  -- The 30-second step of the last code that was used, so the same code cannot log in twice.
  add column totp_last_step  bigint;
