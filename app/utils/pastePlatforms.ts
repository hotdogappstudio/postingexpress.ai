// Platforms with nothing to connect: articles are copied and pasted in by hand. Shown on the public Integrations page
// (app/pages/integrations.vue) and on the dashboard's (app/pages/app/apps.vue), so both say the same.
// `guide`: the setup guide on the Learn hub. `color`: the tile with the first two letters of the name.
// `beta`: added lately. Only the owner takes it off (.cursor/rules/beta-before-new.mdc).
export const PASTE_PLATFORMS: { name: string; beta?: boolean; color: string; desc: string; guide: string }[] = [
  // MakeShop is two companies that share a name, each with its own admin. Japan's has no blog and nothing in its API for
  // articles, so they go in the shop's notices (お知らせ) by hand. Korea's API can add a post to a board, but needs a
  // registered partner and a fixed server address, so there too they are pasted by hand for now.
  { name: 'MakeShop Japan', beta: true, color: '#c2410c', desc: phrase('We check MakeShop shops in Japan (makeshop.jp) and show you where each fix goes in your MakeShop admin. MakeShop Japan gives other services no way to publish an article for you, so you copy each one into your shop\'s notices yourself.'), guide: '/learn/makeshop-japan-guide' },
  { name: 'MakeShop Korea', beta: true, color: '#0f766e', desc: phrase('We check MakeShop shops in Korea (makeshop.co.kr) and show you where each fix goes in your MakeShop admin. You copy each finished article into a board of your shop yourself.'), guide: '/learn/makeshop-korea-guide' },
  { name: phrase('Any other website'), color: '#6c47ff', desc: phrase('We can check any website. On another platform, copy each finished article as HTML or Markdown, or download it, and paste it into your site.'), guide: '/learn/any-website-guide' }
]
