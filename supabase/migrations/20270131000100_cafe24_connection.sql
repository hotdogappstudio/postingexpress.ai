-- Cafe24 (Korea) joins the platforms an article can be published to. A Cafe24 shop has no blog: articles go in one
-- of its boards.
--
-- What a Cafe24 row keeps (see server/services/connections.service.ts):
--   api_root  https://{shop ID}.cafe24api.com
--   username  the shop ID
--   secret    sealed JSON { refresh, refreshExpires, access, accessExpires }. Cafe24's keys do not last: the one that
--             does the work lasts 2 hours, and the one that gets a new one lasts 14 days and changes every time it is
--             used. So this column is rewritten on each renewal.
--   settings  { shopUrl, shopNo, boardNo, boardName, lapsed }
alter table public.site_connections drop constraint if exists site_connections_platform_check;
alter table public.site_connections add constraint site_connections_platform_check
  check (platform in ('wordpress', 'shopify', 'wix', 'shopline', 'cafe24'));
