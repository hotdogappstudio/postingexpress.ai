// Which tool a website was built with, read from the homepage's own code (script and image addresses,
// the "generator" tag, response headers). Used to make "how do I fix this" searches specific.
// Plain TypeScript with no imports, so scripts can run it too.

interface Source { html: string; headers: { get(name: string): string | null } }

const generator = (name: string) => new RegExp(`<meta[^>]+name=["']generator["'][^>]+content=["'][^"']*${name}`, 'i')

// Order matters: a more specific tool comes before the general one it runs on (WooCommerce before WordPress).
const RULES: { name: string; test: (s: Source) => boolean }[] = [
  { name: 'Shopify', test: s => /cdn\.shopify\.com|\.myshopify\.com|Shopify\.theme|shopify-section/i.test(s.html) || !!s.headers.get('x-shopid') || !!s.headers.get('x-shopify-stage') },
  { name: 'Shopline', test: s => /shoplineapp\.com|shoplineimg\.com/i.test(s.html) },
  { name: 'Shoplazza', test: s => /shoplazza\.com/i.test(s.html) },
  { name: '91APP', test: s => /(^|[/.])91app\.(com|io|hk|tw)|cdn\.91app/i.test(s.html) },
  { name: 'Cyberbiz', test: s => /cyberbiz\.co/i.test(s.html) },
  { name: 'EasyStore', test: s => /easystore\.co/i.test(s.html) },
  // Cafe24 (Korea): every shop page loads Cafe24's own files and sets up its CAFE24 object, on the shop's own domain too.
  { name: 'Cafe24', test: s => /img\.echosting\.cafe24\.com|cafe24img\.poxo\.com|window\.CAFE24\b|CAFE24\.GLOBAL_INFO/i.test(s.html) },
  // Imweb (Korea): every page loads Imweb's own styles and scripts from vendor-cdn.imweb.me, on the shop's own domain
  // too. Only a file the page loads counts: a picture or a link that merely points at imweb.me does not.
  { name: 'Imweb', test: s => /<(?:script|link)\b[^>]*\/\/vendor-cdn\.imweb\.me\//i.test(s.html) },
  // Godomall (NHN Commerce, Korea): every shop page loads its front skin files (/data/skin/front/.../gd_common.js),
  // godomall-sdk.js, or NHN Commerce's CDN, and sets GodomallSDKConfig, on the shop's own domain too.
  { name: 'Godomall', test: s => /<(?:script|link)\b[^>]*(?:\/data\/skin\/front\/|godomall-sdk\.js|\/\/godomall\.cdn-nhncommerce\.com\/)|\bGodomallSDKConfig\b/i.test(s.html) },
  // MakeShop is two companies that share a name. Japan (GMO, makeshop.jp): the current designs load MakeShop's own copy
  // of a slider, and the older "Basic mode" ones its m_sys_common.css, on the shop's own domain too.
  { name: 'MakeShop Japan', test: s => /<(?:script|link)\b[^>]*(?:\/js\/jqueryplugin\/makeshop_|\/design\/[^/"']+\/m_sys_common\.css)/i.test(s.html) },
  // Korea (makeshop.co.kr): every shop page loads the styles of its own skin (/shopimages/<shop>/template/work/) and
  // MakeShop's neodesign scripts. A shop with a storefront of its own (momq.co.kr) loads neither, and is not named.
  { name: 'MakeShop Korea', test: s => /<(?:script|link)\b[^>]*(?:\/shopimages\/[^/"']+\/template\/work\/|["']\/js\/neodesign\/|\/\/(?:skin|image)\.makeshop\.co\.kr\/)/i.test(s.html) },
  { name: 'BigCommerce', test: s => /cdn\d*\.bigcommerce\.com/i.test(s.html) },
  { name: 'Magento', test: s => /\/static\/version\d+\/frontend\/|mage\/cookies|Magento_/i.test(s.html) },
  { name: 'WooCommerce', test: s => /wp-content\/plugins\/woocommerce|class=["'][^"']*\bwoocommerce\b/i.test(s.html) },
  { name: 'WordPress', test: s => /\/wp-content\/|\/wp-includes\//i.test(s.html) || generator('WordPress').test(s.html) },
  { name: 'Wix', test: s => /static\.wixstatic\.com|static\.parastorage\.com/i.test(s.html) || generator('Wix\\.com').test(s.html) || !!s.headers.get('x-wix-request-id') },
  { name: 'Squarespace', test: s => /static1\.squarespace\.com|squarespace-cdn\.com/i.test(s.html) || generator('Squarespace').test(s.html) },
  { name: 'Webflow', test: s => /data-wf-(site|page)=|website-files\.com/i.test(s.html) || generator('Webflow').test(s.html) },
  { name: 'Framer', test: s => /framerusercontent\.com/i.test(s.html) || generator('Framer').test(s.html) },
  { name: 'Weebly', test: s => /weebly\.com|editmysite\.com/i.test(s.html) },
  { name: 'GoDaddy', test: s => /img\d*\.wsimg\.com/i.test(s.html) },
  { name: 'Ghost', test: s => generator('Ghost').test(s.html) },
  { name: 'Drupal', test: s => generator('Drupal').test(s.html) || /\/sites\/default\/files\//i.test(s.html) },
  { name: 'Joomla', test: s => generator('Joomla').test(s.html) }
]

// When the homepage refuses us (403) there is no code to read, but the domain still points at the builder's servers.
// These match the names a website's address resolves to (its CNAME chain), e.g. www.shop.com -> s49.dname.91app.hk.
const DNS_RULES: { name: string; test: RegExp }[] = [
  { name: 'Shopify', test: /(^|\.)(myshopify\.com|shopify\.com)$/i },
  { name: 'Shopline', test: /(^|\.)(shoplineapp\.com|shopline\.(com|hk|tw|app))$/i },
  { name: 'Shoplazza', test: /(^|\.)(shoplazza\.com|myshoplaza\.com)$/i },
  { name: '91APP', test: /(^|\.)91app\.(com|io|hk|tw)$/i },
  { name: 'Cyberbiz', test: /(^|\.)cyberbiz\.(co|io)$/i },
  { name: 'EasyStore', test: /(^|\.)easystore\.co$/i },
  // Only Cafe24's shop servers. Not cafe24.com itself: Cafe24 also rents out ordinary web hosting under that name.
  // A shop on its own domain usually points straight at an address with no name, so this catches the others.
  { name: 'Cafe24', test: /(^|\.)cafe24edge\.kr$/i },
  // No rule for Imweb: a shop on its own domain points straight at an address with no name.
  // Godomall (NHN Commerce, Korea): default shop addresses and CNAMEs on godomall.com. Custom domains on A records fall back to HTML.
  { name: 'Godomall', test: /(^|\.)godomall\.com$/i },
  { name: 'MakeShop Japan', test: /(^|\.)makeshop\.jp$/i },
  { name: 'MakeShop Korea', test: /(^|\.)makeshop\.co\.kr$/i },
  { name: 'BigCommerce', test: /(^|\.)bigcommerce\.com$/i },
  { name: 'Wix', test: /(^|\.)(wixdns\.net|wix\.com|wixsite\.com)$/i },
  { name: 'Squarespace', test: /(^|\.)squarespace\.com$/i },
  { name: 'Webflow', test: /(^|\.)(webflow\.com|webflow\.io)$/i },
  { name: 'Framer', test: /(^|\.)(framer\.app|framer\.website|framer\.ai)$/i },
  { name: 'Weebly', test: /(^|\.)(weebly\.com|editmysite\.com)$/i },
  { name: 'GoDaddy', test: /(^|\.)godaddysites\.com$/i },
  { name: 'Ghost', test: /(^|\.)ghost\.io$/i }
]

/** The platform a list of host names (a CNAME chain) belongs to, or null. */
export function platformFromHostnames(names: string[]): string | null {
  for (const n of names) {
    const hit = DNS_RULES.find(r => r.test.test(n.replace(/\.$/, '')))
    if (hit) return hit.name
  }
  return null
}

/** The platform's name (as people search for it), or null when nothing recognisable is found. */
export function detectPlatform(html: string, headers: Source['headers']): string | null {
  const source = { html, headers }
  return RULES.find(r => r.test(source))?.name ?? null
}
