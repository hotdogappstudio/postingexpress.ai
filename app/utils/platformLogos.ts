/**
 * The logos of the platforms an article can be published to, shown on their cards (the public Integrations page and
 * the dashboard's) by app/components/PlatformLogo.vue. Each file is the platform's own, unchanged but for its size:
 *
 * - Shopify: the shopping bag, from https://www.shopify.com/brand-assets
 * - Wix: the wordmark. Wix's own page (https://www.wix.com/about/design-assets) only offers it as a photo, so the
 *   same shape comes from Simple Icons (https://simpleicons.org).
 * - WordPress: the W mark, from https://wordpress.org/about/logos/ (made smaller, the empty edge around it cut off). WooCommerce stores use it too:
 *   they connect as WordPress sites.
 * - SHOPLINE: the icon its own websites give a phone's home screen (shopline.hk, shoplineapp.com).
 * - Cafe24: the icon its own websites show in the browser tab (img.cafe24.com/favicon/cafe24.ico).
 *
 * `fill`: the picture is a whole square with its own background, so it fills the tile. Otherwise it is a shape on
 * nothing, made to sit on white: the tile is white with a thin edge, and the logo keeps some room around it.
 *
 * They are other companies' trademarks, used only to say which platform a card is about. Do not recolour or redraw
 * them; to replace one, take the new file from the same place.
 */
export const PLATFORM_LOGOS: Record<BlogPlatform, { src: string; fill: boolean }> = {
  shopify: { src: '/images/platform-shopify.svg', fill: false },
  wix: { src: '/images/platform-wix.svg', fill: false },
  wordpress: { src: '/images/platform-wordpress.png', fill: false },
  shopline: { src: '/images/platform-shopline.png', fill: true },
  cafe24: { src: '/images/platform-cafe24.png', fill: true }
}
