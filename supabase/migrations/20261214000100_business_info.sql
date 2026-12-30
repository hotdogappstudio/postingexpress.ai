-- What the owner told us in the full-scan survey: where the business is, where it serves customers, and its
-- direct competitors. Kept per website so the next scan and Brand DNA start from it. Only the server reads it.
alter table public.site_content_profiles
  add column business_info jsonb;
