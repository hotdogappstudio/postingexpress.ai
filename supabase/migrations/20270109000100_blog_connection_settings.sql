-- Blog connections for Shopify, Wix and SHOPLINE need a few details that WordPress does not:
--   Shopify:  which of the store's blogs to post in, and the store's public address.
--   Wix:      which author the posts are published as.
--   SHOPLINE: the shop's languages, because it stores every title and text per language.
-- None of these are secrets (the key itself stays sealed in `secret`), so they sit in one plain JSON column.
-- WordPress rows keep the default, an empty object.

alter table public.site_connections add column settings jsonb not null default '{}'::jsonb;
