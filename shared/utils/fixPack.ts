/**
 * The fix pack: the latest scan turned into fixes someone can paste into their website. Everything comes
 * from what the scan already holds (the AI analysis and the measured facts), so opening it costs nothing.
 *
 * Keys stay the same from one scan to the next (`meta:/delivery`, `files:llms`), so a fix ticked as done
 * stays ticked, and fixes the next scan no longer finds count as confirmed.
 *
 * Shared so the email of Autopilot's monthly check-up names the same fixes the panel shows.
 */
import type { ScanPageSummary, ScanReport, ScanView } from '../types/scan'
import { builderBlockedBots } from './aiPlatforms'
import { visibleCount } from './lock'
import { fillPhrase, phrase, type PhraseValues } from './phrases'

export type FixGroup = 'meta' | 'alt' | 'headings' | 'files' | 'schema' | 'advice'
/** Which "where to paste this" steps a fix uses. */
export type FixStep = 'meta' | 'alt' | 'headings' | 'robots' | 'llms' | 'sitemap' | 'schema'
/**
 * The level of the report a fix is on: done in the settings of the tool the website is built with, by changing the
 * website's code, by work that takes weeks, or not possible on that tool at all (see fixLevel).
 */
export type FixLevel = 'dashboard' | 'code' | 'ongoing' | 'blocked'

export interface FixPart {
  label: string
  /** What the website has now. `''` shows as empty, `null` hides the line. */
  before?: string | null
  value: string
  code?: boolean
}

export interface FixItem {
  key: string
  group: FixGroup
  area: 'seo' | 'geo'
  title: string
  page: string | null
  why: string
  how?: string
  /** Only on an image description: the picture's address, shown small on the card. Reports made before 26 December 2026 have none. */
  picture?: string
  parts: FixPart[]
  step: FixStep | null
  /**
   * Only on advice the scan's analysis wrote and gave a level itself. A fix with a `step` has none here: its level
   * depends on the tool the website is built with (see fixLevel).
   */
  level?: FixLevel
  /**
   * Only on the scan's top fixes (the `advice` group): its place in the order the scan ranked them, and how many
   * there are. The report opens each level with them ("Start here") and shows the place on the card.
   */
  priority?: { place: number; of: number }
  impact: 'high' | 'medium' | 'low'
  effort: 'easy' | 'medium' | 'hard'
  /** Filler from a free-trial report: shown blurred, never copied or ticked. */
  locked: boolean
}

export const FIX_GROUPS: { id: FixGroup; label: string; icon: string }[] = [
  { id: 'files', label: phrase('Site files'), icon: 'settings' },
  { id: 'meta', label: phrase('Google titles and descriptions'), icon: 'search' },
  { id: 'schema', label: phrase('Structured data for Google and AI'), icon: 'sparkle' },
  { id: 'alt', label: phrase('Image descriptions'), icon: 'image' },
  { id: 'headings', label: phrase('Headings'), icon: 'list' },
  { id: 'advice', label: phrase('Other fixes'), icon: 'bolt' }
]

/** Only these can be checked by the next scan: either the file is there or it isn't. */
export const isVerifiable = (key: string) => key.startsWith('files:')

/**
 * `say` puts our own titles, explanations and labels into words. Left out, they are in English. The panel hands over
 * tx() and the monthly check-up's email sayIn(language), so they are in the reader's language. That is why each is
 * one whole sentence, with a {name} where a value goes. What the scan's AI wrote, and the code and files to paste,
 * are passed on as they are.
 */
export function buildFixPack(view: ScanView, say: (english: string, values?: PhraseValues) => string = fillPhrase): FixItem[] {
  const r = view.report
  if (!r) return []
  const origin = `https://${r.host}`
  const lockedAt = (i: number, total: number) => !!view.locked && i >= visibleCount(total)
  const toPath = (page: string) => {
    try {
      const p = new URL(page, origin).pathname
      return p.length > 1 ? p.replace(/\/$/, '') : '/'
    } catch { return page }
  }
  const pages = view.pages ?? []
  const readablePages = view.locked ? pages.slice(0, visibleCount(pages.length)) : pages
  const pageByPath = new Map(readablePages.map(p => [toPath(p.url), p]))

  const items: FixItem[] = []
  const add = (item: FixItem) => {
    let key = item.key
    for (let n = 2; items.some(i => i.key === key); n++) key = `${item.key}:${n}`
    items.push({ ...item, key })
  }

  // ---------- Site files ----------
  const f = r.facts
  if (!f.robotsTxt) {
    add({
      key: 'files:robots', group: 'files', area: 'geo', title: say(phrase('Add a robots.txt file')), page: '/robots.txt', step: 'robots',
      why: say(phrase('Your website has no robots.txt. It tells Google and AI crawlers they may read your pages and where your sitemap is. AI assistants such as ChatGPT and Perplexity can only recommend pages their crawlers are allowed to read.')),
      parts: [{ label: 'robots.txt', code: true, value: `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml` }],
      impact: 'medium', effort: 'easy', locked: false
    })
  }
  // Not the crawlers the website's builder keeps out itself (Imweb): lines in robots.txt would not let them in.
  const keptOut = builderBlockedBots(f.platform)
  const blocked = f.aiBots.filter(b => !b.allowed && !keptOut.includes(b.bot))
  if (blocked.length) {
    add({
      key: 'files:ai-bots', group: 'files', area: 'geo', title: say(phrase('Let AI assistants read your website ({count} blocked)'), { count: blocked.length }), page: '/robots.txt', step: 'robots',
      why: say(phrase('Your robots.txt blocks {bots}. AI assistants such as ChatGPT and Perplexity can only recommend pages their crawlers are allowed to read. Remove the lines that block them, then add these.'), { bots: blocked.map(b => b.bot).join(', ') }),
      parts: [{ label: say(phrase('Add to robots.txt')), code: true, value: blocked.map(b => `User-agent: ${b.bot}\nAllow: /`).join('\n\n') }],
      impact: 'high', effort: 'easy', locked: false
    })
  }
  if (!f.sitemap.found) {
    add({
      key: 'files:sitemap', group: 'files', area: 'seo', title: say(phrase('Turn on your sitemap')), page: '/sitemap.xml', step: 'sitemap',
      why: say(phrase('We could not find a sitemap. It is the list of your pages that Google reads to find new and changed pages quickly.')),
      parts: [], impact: 'medium', effort: 'easy', locked: false
    })
  }
  // An optional extra, so low impact, and it says so: the file is not part of the score (see SCORE_RULES).
  if (!f.llmsTxt) {
    add({
      key: 'files:llms', group: 'files', area: 'geo', title: say(phrase('Add an llms.txt file (optional)')), page: '/llms.txt', step: 'llms',
      why: say(phrase('llms.txt is a short guide to your website for AI tools: who you are and which pages matter. Google does not use it and, as far as we know, no AI assistant has confirmed that it does, so it is a small extra. We wrote one from your pages.')),
      parts: [{ label: 'llms.txt', code: true, value: llmsTxt(r, readablePages, toPath) }],
      impact: 'low', effort: 'easy', locked: false
    })
  }

  const seo = r.analysis.seo
  const geo = r.analysis.geo

  // ---------- Titles and descriptions ----------
  seo?.metaTags.forEach((m, i) => {
    const path = toPath(m.page)
    const now = pageByPath.get(path)
    add({
      key: `meta:${path}`, group: 'meta', area: 'seo', title: say(phrase('Better Google listing for {path}'), { path }), page: path, step: 'meta', why: m.reason,
      parts: [
        { label: say(phrase('Page title')), before: now ? now.title ?? '' : null, value: m.suggestedTitle },
        { label: say(phrase('Meta description')), before: now ? now.description ?? '' : null, value: m.suggestedDescription }
      ],
      impact: 'high', effort: 'easy', locked: lockedAt(i, seo.metaTags.length)
    })
  })

  // ---------- Structured data ----------
  const faqs = geo ? (view.locked ? geo.faqs.slice(0, visibleCount(geo.faqs.length)) : geo.faqs) : []
  geo?.schemaMarkup.forEach((s, i) => {
    const path = toPath(s.page)
    const type = s.type.trim()
    const code = /faq/i.test(type) && faqs.length
      ? jsonLd({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(q => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })) })
      : /local|store|shop|restaurant/i.test(type)
        ? jsonLd({
            '@context': 'https://schema.org', '@type': 'LocalBusiness', name: r.brand, url: `${origin}/`,
            telephone: 'YOUR PHONE NUMBER',
            address: { '@type': 'PostalAddress', streetAddress: 'YOUR STREET ADDRESS', addressLocality: 'YOUR CITY', addressCountry: f.market.country || 'YOUR COUNTRY' }
          })
        : /organi[sz]ation|brand|business/i.test(type)
          ? jsonLd({ '@context': 'https://schema.org', '@type': 'Organization', name: r.brand, url: `${origin}/` })
          : null
    add({
      key: `schema:${path}:${type.toLowerCase()}`, group: 'schema', area: 'geo', title: say(phrase('Add {type} structured data to {path}'), { type, path }), page: path, step: 'schema',
      why: code && /YOUR /.test(code) ? say(phrase('{why} Replace the parts in capitals with your own details before pasting.'), { why: s.why }) : s.why,
      how: code ? undefined : say(phrase('Your website builder or an SEO app adds {type} structured data. Search how to do it on your platform.'), { type }),
      parts: code ? [{ label: say(phrase('Code to paste')), code: true, value: code }] : [],
      impact: 'medium', effort: code ? 'easy' : 'medium', locked: lockedAt(i, geo.schemaMarkup.length)
    })
  })

  // ---------- Image descriptions ----------
  // Text to paste only where the scan has a description. Where it has none, or a note on what to check (see
  // altTextOf), the card says what to do instead: an empty box with a Copy button helps nobody.
  seo?.imageAlt.forEach((a, i) => {
    const path = toPath(a.page)
    const alt = altTextOf(a.suggestedAlt)
    const locked = lockedAt(i, seo.imageAlt.length)
    add({
      key: `alt:${path}:${a.image}`, group: 'alt', area: 'seo', title: say(phrase('Describe the image {image}'), { image: a.image }), page: path, step: 'alt',
      why: say(phrase('Google and AI cannot see pictures. A short description tells them what is in it, and helps people using screen readers.')),
      ...(alt ? {} : { how: a.suggestedAlt.trim() || say(phrase('We could not write this one: the file name does not say what the picture shows. Look at it on the page. If it shows something, such as a product, a person or a place, say what in a few words. If it is only decoration, leave the description empty and tick this off.')) }),
      ...(!locked && a.src && /^https?:\/\//i.test(a.src) ? { picture: a.src } : {}),
      parts: alt ? [{ label: say(phrase('Image description (alt text)')), before: '', value: alt }] : [],
      impact: 'low', effort: 'easy', locked
    })
  })

  // ---------- Headings ----------
  seo?.headerTags.forEach((h, i) => {
    const path = toPath(h.page)
    add({
      key: `heading:${path}`, group: 'headings', area: 'seo', title: say(phrase('Fix the headings on {path}'), { path }), page: path, step: 'headings', why: h.issue,
      parts: [{ label: say(phrase('What to change')), value: h.suggestion }],
      impact: 'medium', effort: 'easy', locked: lockedAt(i, seo.headerTags.length)
    })
  })

  // ---------- Everything else the analysis found ----------
  r.analysis.topFixes.forEach((t, i) => {
    add({
      key: `advice:${slug(t.title)}`, group: 'advice', area: t.area, title: t.title, page: null, step: null, why: t.why, how: t.how,
      ...(t.where ? { level: t.where } : {}),
      priority: { place: i + 1, of: r.analysis.topFixes.length },
      parts: [], impact: t.impact, effort: t.effort, locked: lockedAt(i, r.analysis.topFixes.length)
    })
  })

  return items
}

function llmsTxt(r: ScanReport, pages: ScanPageSummary[], toPath: (page: string) => string) {
  const ok = pages.filter(p => p.status == null || p.status < 300).slice(0, 25)
  const home = ok.find(p => toPath(p.url) === '/') ?? ok[0]
  const lines = [`# ${r.brand}`, '', `> ${home?.description || `The official website of ${r.brand}.`}`, '', '## Pages', '']
  for (const p of ok) lines.push(`- [${p.title || toPath(p.url)}](${p.url})${p.description ? `: ${p.description}` : ''}`)
  if (!ok.length) lines.push(`- [Home](https://${r.host}/)`)
  return lines.join('\n')
}

const jsonLd = (data: object) =>
  `<script type="application/ld+json">\n${JSON.stringify(data, null, 2).replace(/</g, '\\u003c')}\n</script>`

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)

// ---------- Where to paste it, per platform ----------

/** The tools we have our own steps for, and 'other' for the general steps. A website's choice is kept under one of these (sites.guide_platform). */
export const GUIDE_PLATFORM_IDS = ['shopify', 'wordpress', 'wix', 'squarespace', 'cafe24', 'imweb', 'godomall', 'makeshop-jp', 'makeshop-kr', 'other'] as const
export type GuidePlatform = typeof GUIDE_PLATFORM_IDS[number]

export const GUIDE_PLATFORMS: { id: GuidePlatform; label: string }[] = [
  { id: 'shopify', label: 'Shopify' },
  { id: 'wordpress', label: 'WordPress / WooCommerce' },
  { id: 'wix', label: 'Wix' },
  { id: 'squarespace', label: 'Squarespace' },
  { id: 'cafe24', label: 'Cafe24' },
  { id: 'imweb', label: 'Imweb' },
  { id: 'godomall', label: 'Godomall' },
  { id: 'makeshop-jp', label: 'MakeShop Japan' },
  { id: 'makeshop-kr', label: 'MakeShop Korea' },
  // Also the answer of a website nobody built with a tool: it gets the general steps.
  { id: 'other', label: phrase('Custom-built or another platform') }
]

// Cafe24's admin is in Korean for most shops, so each screen is named in English with its Korean name beside it.
// Every Cafe24 step below is from Cafe24's own help centre (support.cafe24.com):
// - titles and descriptions: articles/8465663101721
// - robots.txt: articles/8466115264537, sitemap: articles/8466001443481
// - llms.txt and image descriptions: articles/63179066377497
// - code for every page ("코드 직접 입력"): articles/7671862495641
// - the design editor: articles/7749165125401 and articles/9131045034777
const CAFE24_SEO_SCREEN = phrase('In your Cafe24 admin, go to Store settings (쇼핑몰 설정), then Basic settings (기본 설정), then Search engine optimization (검색엔진 최적화(SEO)).')
const CAFE24_DESIGN_EDITOR = phrase('In your Cafe24 admin, go to Design (디자인), then Design storage (디자인 보관함), and open the editor of the design your shop uses.')

// Imweb's admin is in Korean too, so its screens are named the same way. The steps are from Imweb's own help pages
// (imweb.me/faq), read in December 2026:
// - the SEO screen and its code boxes ("공통 코드 삽입"): faq/71387 and faq/5900
// - titles and descriptions of a page: faq/71447 and faq/71181, of a product: faq/25406
// - image descriptions: faq/71272 and faq/71140, headings: faq/71142 and faq/71315
// - "AI 검색 허용", llms.txt and which AI crawlers Imweb keeps out itself: faq/72601 and faq/72616
// - robots.txt: faq/29221 says Imweb writes it. The box that adds lines to it is not in Imweb's help. It is named in
//   an Imweb agency's guide (yellopencil.com/guide, "공통 코드 삽입하기"), and live Imweb shops do carry lines of their own.
const IMWEB_SEO_SCREEN = phrase('In your Imweb admin, go to Settings (설정), then SEO. You can also open it by adding /admin/config/seo to the end of your site\'s address.')

// Godomall's (NHN Commerce) admin is in Korean for most shops, so its screens are named the same way. Steps are
// from Godomall's official manuals (manual.godomall5.godomall.com, marketing-help.nhn-commerce.com) and NHN
// Commerce's Nov 2026 GEO release (godo.co.kr/support/board/34/42/5567):
// - SEO settings, robots.txt, meta tags and sitemap: manual category policy__basic___base_seo
// - GEO settings (AI crawlers, llms.txt, Product JSON-LD): support/board/34/42/5567
// - banners (alt text): design__designconf___banner_register
// - design page editor and outline/_header.html: design__designconf___design_page_default
// - external scripts (common head code): policy__basic___out_side_script_register
const GODOMALL_SEO_SCREEN = phrase('In your Godomall admin, go to Settings (설정), then Basic policies (기본정책), then Search engine optimization (검색엔진 최적화(SEO) 설정).')
const GODOMALL_DESIGN_EDITOR = phrase('In your Godomall admin, go to Design (디자인), then Design page edit (디자인페이지 수정).')

// MakeShop Japan (makeshop.jp, GMO). Its screens are named with their Japanese name beside them. The steps are from its
// own manual and questions pages (manual.makeshop.jp and help.makeshop.jp, article numbers below), read in December 2026.
// They are for "Creator mode" (クリエイターモード): MakeShop ends the older "Basic mode" on 31 March 2027.
// - titles and descriptions: 33957515060505, sitemap: 32707025549337
// - robots.txt, which has no setting of its own: 7891673592601. The same way gives a page the address /llms.txt.
// - code for every page, and product data (JSON-LD): 32676014073113
// - the code editor: 32883922769689, free pages: 32548874971801, copying a design set: 33565303764633 and 56367175599641
// - image descriptions in the rich text editor: 52944044573337
const MAKESHOP_JP_SEO_SCREEN = phrase('In your MakeShop admin, go to Shop building (ショップ構築), then Settings (設定), then SEO, social and marketing (SEO・SNS・マーケティング), then SEO settings (SEO設定).')
const MAKESHOP_JP_DESIGN_EDITOR = phrase('In your MakeShop admin, go to Shop design (ショップデザイン), then Template selection and editing (テンプレート選択・編集), and press Edit code (コードを編集) on the design set your shop uses (適用中).')
const MAKESHOP_JP_FREE_PAGE = phrase('Open the Free pages tab (フリーページ) and press Add a free page (フリーページを追加). Give it a name and an address, paste only this text into the HTML box, and press Save (保存).')

// MakeShop Korea (makeshop.co.kr, Connectwave), a different system from MakeShop Japan. The steps are from its own help
// centre (help.makeshop.co.kr), read in December 2026:
// - titles, descriptions, image descriptions, sitemap and product data: faq/pc-and/seo
// - robots.txt typed by hand: faq/pc-and/undefined-9, llms.txt: makeshop.co.kr notice 643 (10 June 2026)
// - the design editor: undefined/design/undefined-2, copying a skin: undefined/design/undefined
// - the HEAD box: guide/seo-1, and in the #BUILDER editor: faq/pc-and/undefined-7
const MAKESHOP_KR_SEO_SCREEN = phrase('In your MakeShop admin, go to Settings (설정), then Basic settings (기본 설정), then Search engine optimization (검색엔진 최적화).')
const MAKESHOP_KR_DESIGN_EDITOR = phrase('In your MakeShop admin, go to Design (디자인), then Design skin management (디자인 스킨 관리), and press Edit design (디자인 편집) on the skin your shop uses (사용 중).')

/** The steps that match what the scan found the website is built with. */
export function guidePlatformFor(platform: string | null | undefined): GuidePlatform {
  const p = (platform ?? '').toLowerCase()
  if (p === 'shopify') return 'shopify'
  if (p === 'wordpress' || p === 'woocommerce') return 'wordpress'
  if (p === 'wix') return 'wix'
  if (p === 'squarespace') return 'squarespace'
  if (p === 'cafe24') return 'cafe24'
  if (p === 'imweb') return 'imweb'
  if (p === 'godomall') return 'godomall'
  if (p === 'makeshop japan') return 'makeshop-jp'
  if (p === 'makeshop korea') return 'makeshop-kr'
  return 'other'
}

/**
 * Whose steps a website gets. What someone in the account chose for it comes first. Without a choice it is what the
 * scan found, when that is a tool we have our own steps for, and the general steps otherwise. Nobody is asked to
 * pick a platform the scan already found.
 */
export function sitePlatform(chosen: GuidePlatform | null | undefined, detected: string | null | undefined): GuidePlatform {
  return chosen ?? guidePlatformFor(detected)
}

/**
 * The name of the tool to say in a sentence, or '' when there is none to name. The scan's own word while its steps
 * are the ones shown ("WooCommerce" stays "WooCommerce" under WordPress's steps, and "Webflow" stays "Webflow" under
 * the general ones). Otherwise the name of the tool that was chosen.
 */
export function guidePlatformName(platform: GuidePlatform, detected: string | null | undefined, say: (english: string, values?: PhraseValues) => string = fillPhrase): string {
  if (detected && guidePlatformFor(detected) === platform) return detected
  return platform === 'other' ? '' : say(GUIDE_PLATFORMS.find(p => p.id === platform)!.label)
}

export const PASTE_STEPS: Record<GuidePlatform, Record<FixStep, string[]>> = {
  shopify: {
    meta: [
      phrase('Open the product, collection, page or blog post in your Shopify admin.'),
      phrase('Scroll down to "Search engine listing" and click Edit.'),
      phrase('Paste the page title and meta description, then click Save.'),
      phrase('For your homepage: Online Store → Preferences → "Title and meta description".')
    ],
    alt: [
      phrase('Products → open the product → click the image.'),
      phrase('Click "Add alt text", paste the description and click Save.'),
      phrase('For images inside pages or blog posts, click the image in the editor and edit its alt text.')
    ],
    headings: [
      phrase('In pages and blog posts, select the line and choose Heading 1 or Heading 2 in the editor.'),
      phrase('For theme sections: Online Store → Themes → Customize, open the page and edit the section heading.')
    ],
    robots: [
      phrase('Online Store → Themes → ⋯ → Edit code.'),
      phrase('Under Templates, click "Add a new template" and choose robots.txt. Shopify creates robots.txt.liquid.'),
      phrase('Paste the lines at the end of that file and click Save.')
    ],
    llms: [
      phrase('Shopify does not let you add files to the main folder of your site, so use a page and a redirect.'),
      phrase('Online Store → Pages → Add page. Title it "llms", paste the text and Save.'),
      phrase('Online Store → Navigation → URL Redirects → Create URL redirect: from /llms.txt to /pages/llms.')
    ],
    sitemap: [
      phrase('Shopify makes your sitemap for you at /sitemap.xml.'),
      phrase('Check the store is not password-protected: Online Store → Preferences → Password protection.'),
      phrase('Submit /sitemap.xml in Google Search Console so Google reads it.')
    ],
    schema: [
      phrase('Online Store → Themes → ⋯ → Edit code.'),
      phrase('Open layout/theme.liquid and paste the code just above </head>, then Save.'),
      phrase('For one page only, paste it into that page\'s template instead.')
    ]
  },
  wordpress: {
    meta: [
      phrase('Open the page or post in the WordPress editor.'),
      phrase('In the Yoast SEO or Rank Math box, click "Edit snippet".'),
      phrase('Paste the SEO title and meta description, then click Update.'),
      phrase('For a WooCommerce product: Products → open the product, then use the same Yoast SEO or Rank Math box.')
    ],
    alt: [
      phrase('Media → Library → click the image.'),
      phrase('Paste the description into "Alternative Text". It saves on its own.')
    ],
    headings: [
      phrase('Open the page in the editor and click the heading block.'),
      phrase('Pick H1 or H2 in the block toolbar, then click Update. Keep one H1 per page, usually the page title.')
    ],
    robots: [
      phrase('Yoast: SEO → Tools → File editor → edit robots.txt → Save.'),
      phrase('Rank Math: Rank Math → General Settings → Edit robots.txt → Save.')
    ],
    llms: [
      phrase('Some SEO plugins, such as Yoast, can create llms.txt for you. Look for an llms.txt setting first.'),
      phrase('Otherwise save the text as llms.txt and upload it with your host\'s file manager to the main folder of your site (where wp-config.php is).')
    ],
    sitemap: [
      phrase('Yoast: SEO → Settings → Site features → turn on XML sitemaps.'),
      phrase('Rank Math: Rank Math → Sitemap Settings.'),
      phrase('Submit the sitemap address in Google Search Console.')
    ],
    schema: [
      phrase('Install a header-code plugin such as WPCode.'),
      phrase('Code Snippets → Header & Footer → paste the code into Header → Save.')
    ]
  },
  wix: {
    meta: [
      phrase('Open the Editor and go to Pages.'),
      phrase('Click ⋯ next to the page → SEO basics.'),
      phrase('Paste the title tag and meta description. Changes go live when you publish.')
    ],
    alt: [
      phrase('In the Editor, click the image → Settings.'),
      phrase('Paste the description into "What\'s in the image? Tell Google", then publish.')
    ],
    headings: [
      phrase('Click the text box and pick Heading 1 or Heading 2 from the text theme list, then publish.')
    ],
    robots: [
      phrase('Dashboard → Marketing & SEO → SEO → Robots.txt editor.'),
      phrase('Click View file, add the lines and Save.')
    ],
    llms: [
      phrase('Wix does not let you add files to the main folder of your site.'),
      phrase('Put the text on a new page instead (for example /llms) and link to it from your footer.')
    ],
    sitemap: [
      phrase('Wix makes your sitemap for you at /sitemap.xml.'),
      phrase('Connect Google Search Console in Marketing & SEO → SEO so Google reads it.')
    ],
    schema: [
      phrase('Open the page\'s SEO settings → Advanced SEO → Structured data markup.'),
      phrase('Click "Add new markup", paste the code and Save.')
    ]
  },
  squarespace: {
    meta: [
      phrase('Pages → hover the page → click the gear icon → SEO tab.'),
      phrase('Paste the SEO title and description, then Save.'),
      phrase('For the homepage: Marketing → SEO → Homepage.')
    ],
    alt: [
      phrase('Edit the page, double-click the image block.'),
      phrase('Paste the description into the image\'s alt text (or filename) field and Save.')
    ],
    headings: [
      phrase('Edit the text block, select the line and pick Heading 1 or Heading 2.')
    ],
    robots: [
      phrase('Squarespace manages robots.txt for you and you cannot edit it.'),
      phrase('To let AI crawlers in: Settings → Crawlers → make sure "Block known AI crawlers" is off.')
    ],
    llms: [
      phrase('Squarespace does not let you add files to the main folder of your site.'),
      phrase('Put the text on a new page instead (for example /llms) and link to it from your footer.')
    ],
    sitemap: [
      phrase('Squarespace makes your sitemap for you at /sitemap.xml.'),
      phrase('Make sure the site is public (Settings → Site availability), then submit it in Google Search Console.')
    ],
    schema: [
      phrase('Settings → Developer tools → Code injection → Header.'),
      phrase('Paste the code and Save. Code injection needs a Core plan or higher.')
    ]
  },
  cafe24: {
    meta: [
      CAFE24_SEO_SCREEN,
      phrase('For your homepage, open "Common page SEO tags" (공통 페이지 SEO 태그), paste the page title into Title and the meta description into Description, then save.'),
      phrase('For one product: Products (상품), then Product list (상품목록), open the product and paste both into its Search engine optimization (검색엔진 최적화(SEO)) box.'),
      phrase('For any other page, add it under Advanced settings (고급설정), in "Individual page SEO tags" (개별 페이지 SEO 태그).')
    ],
    alt: [
      phrase('Products (상품), then Product list (상품목록), then open the product.'),
      phrase('In its Search engine optimization (검색엔진 최적화(SEO)) box, paste the description into the product image Alt text (상품 이미지 Alt 텍스트), then save.'),
      phrase('A picture that belongs to your shop\'s design, such as a banner, is changed in the design editor: Design (디자인), then Design storage (디자인 보관함).')
    ],
    headings: [
      CAFE24_DESIGN_EDITOR,
      phrase('Open the page, switch to HTML view (HTML 보기), change the heading tag (for example h2 to h1) and press Save (저장). Keep one h1 per page.'),
      phrase('If your shop uses SmartDesign Easy, press HTML edit (HTML 수정) at the bottom of its panel to reach the same editor.'),
      phrase('Changing the HTML can break a page. If it does, restore the design under Design (디자인), then Design backup and restore (디자인 백업/복구).')
    ],
    robots: [
      CAFE24_SEO_SCREEN,
      phrase('Open Advanced settings (고급설정), then "Search robot access control" (검색로봇 접근 제어).'),
      phrase('Paste the lines in both the PC shop (PC 쇼핑몰) tab and the mobile shop (모바일 쇼핑몰) tab, then save. Keep the spaces exactly as they are.')
    ],
    llms: [
      CAFE24_SEO_SCREEN,
      phrase('Open Advanced settings (고급설정), then "AI crawling access settings" (AI 크롤링 접근 설정). Cafe24 has its own box for llms.txt there: paste the text and save.'),
      phrase('Open your shop\'s address with /llms.txt on the end to check that it shows.')
    ],
    sitemap: [
      phrase('Cafe24 makes your sitemap for you, but it is switched off until you turn it on.'),
      CAFE24_SEO_SCREEN,
      phrase('Open Advanced settings (고급설정), then "Sitemap and RSS feed" (사이트맵 및 RSS 피드). Choose Use (사용함) for the sitemap and save.'),
      phrase('The file appears at /sitemap.xml within a day. Then submit it in Google Search Console and Naver Search Advisor.')
    ],
    schema: [
      CAFE24_SEO_SCREEN,
      phrase('Open Advanced settings (고급설정). Under "Enter code directly" (코드 직접 입력), paste the code into the Head area (Head 영역) and save. It is added to every page of your shop.'),
      phrase('For one page only, paste it into that page\'s HTML in the design editor instead: Design (디자인), then Design storage (디자인 보관함).')
    ]
  },
  imweb: {
    meta: [
      IMWEB_SEO_SCREEN,
      phrase('For your homepage, paste the page title into Meta title (메타 타이틀) and the meta description into Meta description (메타 디스크립션) under Basic settings (기본 설정), then save.'),
      phrase('For one page: open Design mode (디자인 모드), click the menu icon ≡ at the top left, then ⋮ next to the page, then Settings (설정). Paste them into Page title (페이지 제목) and Page description (페이지 설명), close the window and press Publish (게시하기).'),
      phrase('For one product: Shopping (쇼핑), then Products (상품), open the product and paste them into Title (제목) and Meta description (메타 설명) in its SEO (검색엔진 최적화) box, then save.')
    ],
    alt: [
      phrase('In Design mode (디자인 모드), right-click the picture and choose Image settings (이미지 설정).'),
      phrase('Paste the description into "Image alt text for SEO" (SEO용 이미지 대체 텍스트), close the window and press Publish (게시하기).'),
      phrase('For a picture inside a text block, a post or a product description: click the picture, press Alt text (대체 텍스트) in the toolbar, paste the description, press Update (업데이트) and save.')
    ],
    headings: [
      phrase('In Design mode (디자인 모드), double-click the text block and select the line.'),
      phrase('In the Paragraph (단락) list of the toolbar, pick Heading 1 (제목 1) or Heading 2 (제목 2). Keep one Heading 1 per page.'),
      phrase('Click outside the text block, then press Publish (게시하기).')
    ],
    robots: [
      phrase('Imweb writes robots.txt for you. You can add lines of your own to it.'),
      IMWEB_SEO_SCREEN,
      phrase('Make sure "Allow AI search" (AI 검색 허용) is switched on.'),
      phrase('Open Advanced settings (고급 설정), switch on "Insert common code" (공통 코드 삽입), paste the lines into the robots.txt box and save.'),
      phrase('Imweb itself keeps GPTBot and ClaudeBot, which collect pages to train AI, out of every website it hosts. No setting changes that. Imweb says the crawlers that fetch pages for AI search and answers are still let in.')
    ],
    llms: [
      phrase('Imweb writes a short llms.txt for you while "Use llms.txt" (llms.txt 사용) is switched on.'),
      IMWEB_SEO_SCREEN,
      phrase('Switch on "Use llms.txt" (llms.txt 사용). To use this text in place of Imweb\'s own, paste it into the llms.txt box and save.'),
      phrase('Open your site\'s address with /llms.txt on the end to check that it shows.')
    ],
    sitemap: [
      phrase('Imweb makes your sitemap for you at /sitemap.xml.'),
      phrase('Make sure the site is open to everyone: Settings (설정), then General (일반), and set its public status (공개상태) to Public (전체공개).'),
      phrase('Then submit /sitemap.xml in Google Search Console and Naver Search Advisor.')
    ],
    schema: [
      IMWEB_SEO_SCREEN,
      phrase('Open Advanced settings (고급 설정), switch on "Insert common code" (공통 코드 삽입), paste the code into Header Code and save. It is added to every page of your site.'),
      phrase('For one page only, add a Code widget (코드 위젯) to that page in Design mode (디자인 모드) and paste the code there instead.')
    ]
  },
  godomall: {
    meta: [
      GODOMALL_SEO_SCREEN,
      phrase('Under "Main page SEO tag settings" (주요 페이지 SEO 태그 설정), paste the page title into Title (타이틀) and the meta description into Meta description (메타태그 설명) for Common (공통) or each section, then save.'),
      phrase('For one product: Products (상품), then Product management (상품 관리), then Product registration (상품 등록), open the product and paste both into its individual SEO tag settings (상품 개별 SEO 태그 설정) at the bottom, then save.'),
      phrase('For any other page, add its path under "Other page SEO tag settings" (기타 페이지 SEO 태그 설정) at the bottom of the SEO screen.')
    ],
    alt: [
      phrase('For a banner: Design (디자인), then Banner management (배너 관리), open the banner and paste the description into Banner image description (배너 이미지 설명), then save.'),
      phrase('For a product detail image: Products (상품), then Product management (상품 관리), then Product registration (상품 등록), open the product and add the alt text to the image in its detail editor, then save.'),
      phrase('For an image inside your shop\'s skin, open it in Design (디자인), then Design page edit (디자인페이지 수정), and add the description to its alt attribute.')
    ],
    headings: [
      GODOMALL_DESIGN_EDITOR,
      phrase('Pick the page from the skin tree on the left, change the heading tag (for example h2 to h1) in the HTML editor and press Save design page (디자인 페이지 저장). Keep one h1 per page.'),
      phrase('Changing the HTML can break a page. If it does, use the recent-saves list in the editor (it keeps up to 10 revisions) to restore the previous version.')
    ],
    robots: [
      GODOMALL_SEO_SCREEN,
      phrase('Under "Search robot collection settings" (검색로봇 정보수집 설정), open the detailed robots.txt box (검색로봇 접근제어 상세설정).'),
      phrase('Paste the lines in both the PC shop (PC쇼핑몰) tab and the mobile shop (모바일쇼핑몰) tab, then save. Keep the spaces exactly as they are.'),
      phrase('Under Generative Engine Optimization (생성형 엔진 최적화(GEO) 설정), you can also choose which AI crawlers are allowed.')
    ],
    llms: [
      GODOMALL_SEO_SCREEN,
      phrase('Open Generative Engine Optimization (생성형 엔진 최적화(GEO) 설정). Godomall can generate llms.txt there: turn it on, enter your site introduction and store policies (or paste the text), and save.'),
      phrase('Open your shop\'s address with /llms.txt on the end to check that it shows.')
    ],
    sitemap: [
      phrase('Godomall serves your sitemap at /sitemap.xml once you upload an XML sitemap file.'),
      GODOMALL_SEO_SCREEN,
      phrase('Scroll to Sitemap settings (사이트맵 설정), upload your .xml file (up to 5 MB) and save.'),
      phrase('Then submit /sitemap.xml in Google Search Console and Naver Search Advisor.')
    ],
    schema: [
      phrase('Godomall adds Product JSON-LD automatically on free skins when Generative Engine Optimization (생성형 엔진 최적화(GEO) 설정) is turned on.'),
      phrase('To add this structured data to every page: Basic settings (기본설정), then Basic policies (기본정책), then External script registration (외부 스크립트 등록). Choose the common top area (상단 공통영역) for both PC and mobile, paste the code and save.'),
      phrase('For one page only, choose "Selected pages" (선택 페이지 내 스크립트 입력) there, or paste the code into outline/_header.html or that page\'s HTML under Design (디자인), then Design page edit (디자인페이지 수정).')
    ]
  },
  'makeshop-jp': {
    meta: [
      MAKESHOP_JP_SEO_SCREEN,
      phrase('For your homepage: choose Other pages (その他のページ), then Apply individual settings (個別設定を適用する), then Top page (トップページ). Paste the page title into Browser title (ブラウザタイトル) and the meta description into Description, then save.'),
      phrase('For one product: on the same screen, first choose Product detail pages (商品詳細ページ) and Apply individual settings (個別設定を適用する). Then go to Products (商品管理), then Product list (商品一覧), open the product, paste both and save.'),
      phrase('For one category: choose Category pages (カテゴリページ) and Apply individual settings (個別設定を適用する) first, then paste both under Products (商品管理), then Category settings (カテゴリ設定).')
    ],
    alt: [
      phrase('For a picture inside a product description or a notice: open it, switch the editor to Rich text (リッチテキスト) and click the picture.'),
      phrase('Paste the description into its alt text setting (altテキスト設定), then save.'),
      phrase('A picture that belongs to your shop\'s design, such as a banner, is changed in the design\'s HTML: add the description to the picture\'s alt attribute.')
    ],
    headings: [
      MAKESHOP_JP_DESIGN_EDITOR,
      phrase('Pick the page from the list on the left, change the heading tag in the HTML box (for example h2 to h1) and press Save (保存). Keep one h1 per page.'),
      phrase('MakeShop does not keep the version from before a save. Copy the design set first, so that you can go back.')
    ],
    robots: [
      phrase('MakeShop has no setting for robots.txt. You make a page that holds the lines, and give that page the address /robots.txt.'),
      MAKESHOP_JP_DESIGN_EDITOR,
      MAKESHOP_JP_FREE_PAGE,
      phrase('Go to Shop building (ショップ構築), then Settings (設定), then SEO, social and marketing (SEO・SNS・マーケティング), then URL bulk settings (URL一括設定), and download the file for free pages.'),
      phrase('In that file, keep only the row of your new page. Type 1 under canonical属性 and /robots.txt under 追加URL, save the file and upload it on the same screen.'),
      phrase('Open your shop\'s address with /robots.txt on the end to check that it shows.')
    ],
    llms: [
      phrase('MakeShop has no setting for llms.txt. You make a page that holds the text, and give that page the address /llms.txt.'),
      MAKESHOP_JP_DESIGN_EDITOR,
      MAKESHOP_JP_FREE_PAGE,
      phrase('Go to Shop building (ショップ構築), then Settings (設定), then SEO, social and marketing (SEO・SNS・マーケティング), then URL bulk settings (URL一括設定), and download the file for free pages.'),
      phrase('In that file, keep only the row of your new page. Type 1 under canonical属性 and /llms.txt under 追加URL, save the file and upload it on the same screen.'),
      phrase('Open your shop\'s address with /llms.txt on the end to check that it shows.')
    ],
    sitemap: [
      phrase('In your MakeShop admin, go to Shop building (ショップ構築), then Settings (設定), then SEO, social and marketing (SEO・SNS・マーケティング), then Sitemap settings (サイトマップの設定).'),
      phrase('Switch on "Output the sitemap" (サイトマップを出力する), tick the kinds of pages to include and press Update (更新).'),
      phrase('The file appears at /sitemap.xml within a day. Then submit it in Google Search Console and Bing Webmaster Tools.')
    ],
    schema: [
      phrase('In your MakeShop admin, go to Shop building (ショップ構築), then Settings (設定), then SEO, social and marketing (SEO・SNS・マーケティング), then Analytics tag settings (アクセス解析用のタグの設定).'),
      phrase('Paste the code into the box for the head tag (アクセス解析タグの入力（headタグ用）) and save. It is added to every page of your shop.'),
      phrase('For product data, MakeShop can write the code itself: switch on "Structured data (JSON-LD) output" (構造化データ（JSON-LD）の出力) on the same screen. A design set from before 15 July 2026 may already hold that code, so check first that it is not added twice.')
    ]
  },
  'makeshop-kr': {
    meta: [
      MAKESHOP_KR_SEO_SCREEN,
      phrase('For your homepage: under "Main page SEO and Open Graph settings" (주요 페이지 SEO/오픈그래프 설정), open the Common tab (공통) and set the SEO meta tags (SEO 메타 태그 설정) to Use (사용). Paste the page title into Title (제목) and the meta description into Description (설명), then save.'),
      phrase('For one product: Products (상품), then Product management (상품 관리), and open the product. In "SEO meta tags of this product" (상품별 SEO 메타 태그 설정) near the bottom, choose Use (사용), paste both and save.'),
      phrase('For any other page: Settings (설정), then Basic settings (기본 설정), then SEO by page (페이지별 SEO 관리). Choose the page, paste both and save.')
    ],
    alt: [
      phrase('Products (상품), then Product management (상품 관리), then open the product.'),
      phrase('In "SEO meta tags of this product" (상품별 SEO 메타 태그 설정) near the bottom, paste the description into Product image ALT (상품이미지 ALT), then save.'),
      phrase('A picture that belongs to your shop\'s design, such as a banner, is changed in the design\'s HTML: add the description to the picture\'s alt attribute.')
    ],
    headings: [
      MAKESHOP_KR_DESIGN_EDITOR,
      phrase('Pick the page from the menu on the left, change the heading tag (for example h2 to h1) and press Save (저장). Keep one h1 per page.'),
      phrase('Changing the HTML can break a page. If it does, press "Go back to the last saved source" (최근 저장 소스 되돌리기), or take one of the last 5 versions from the temporarily saved sources tab (임시 저장 소스).')
    ],
    robots: [
      phrase('MakeShop writes robots.txt for you. To add lines of your own, you switch to typing it yourself.'),
      MAKESHOP_KR_SEO_SCREEN,
      phrase('Choose "Set what search engines may read, by typing robots.txt" (검색 엔진 노출 범위 개별 설정 (robots.txt 직접 입력)). Keep the lines your robots.txt has today, add the new ones and save.'),
      phrase('Open your shop\'s address with /robots.txt on the end to check that it shows.')
    ],
    llms: [
      phrase('MakeShop writes a general llms.txt for you, and you can change what it says.'),
      MAKESHOP_KR_SEO_SCREEN,
      phrase('Find the llms.txt setting, paste the text and save. MakeShop shows this setting to shops that use Order 2.0 (주문2.0) or combined options (통합옵션).'),
      phrase('Open your shop\'s address with /llms.txt on the end to check that it shows.')
    ],
    sitemap: [
      MAKESHOP_KR_SEO_SCREEN,
      phrase('At the bottom, set Sitemap (사이트맵 등록) to Use (사용). Choose the main display (메인진열), the category pages (분류페이지) and the promotions (기획전), tick Boards (게시판) too so that your articles are in it, and save.'),
      phrase('Then submit /sitemap.xml in Google Search Console and Naver Search Advisor.')
    ],
    schema: [
      phrase('MakeShop adds product data (name, price and stock) to your product pages by itself. This code adds what is missing.'),
      MAKESHOP_KR_DESIGN_EDITOR,
      phrase('Paste the code into the HEAD box at the bottom of the first screen and save. It is used on your whole shop.'),
      phrase('In the #BUILDER editor, press the gear Settings (설정) at the bottom left, then Meta tag / Head (메타태그 / 헤드), and use the HEAD box there.')
    ]
  },
  other: {
    meta: [
      phrase('Open the page in your website builder and look for its SEO or "search engine listing" settings.'),
      phrase('Paste the title and description and save.')
    ],
    alt: [
      phrase('Click the image in your website builder and look for "alt text" or "image description".'),
      phrase('Paste the description and save.')
    ],
    headings: [
      phrase('In the page editor, select the line and set it to Heading 1 or Heading 2. Keep one Heading 1 per page.')
    ],
    robots: [
      phrase('Look for a robots.txt setting in your website builder\'s SEO settings.'),
      phrase('If there is none, upload a robots.txt file to the main folder of your site.')
    ],
    llms: [
      phrase('Upload llms.txt to the main folder of your site, so it opens at yoursite.com/llms.txt.'),
      phrase('If your builder does not allow that, put the text on a page and link it from your footer.')
    ],
    sitemap: [
      phrase('Most website builders make a sitemap for you. Look in the SEO settings and turn it on.'),
      phrase('Then submit it in Google Search Console.')
    ],
    schema: [
      phrase('Look for "custom code", "code injection" or "header code" in your website builder.'),
      phrase('Paste the code into the page header and save.')
    ]
  }
}

// ---------- Which level of the report a fix is on ----------

// The fixes that mean changing the website's code on each platform, read off PASTE_STEPS above: a step that opens a
// code editor, or pastes into a box that is added to the code of every page, is code. Every other fix with steps is
// done in the platform's own settings. (Wix is in neither: its structured data goes into a field of its own in the
// page's SEO settings, which takes nothing else.)
const CODE_STEPS: Record<GuidePlatform, FixStep[]> = {
  shopify: ['robots', 'schema'],
  wordpress: ['schema'],
  wix: [],
  squarespace: ['schema'],
  cafe24: ['headings', 'schema'],
  imweb: ['schema'],
  godomall: ['headings', 'schema'],
  // MakeShop Japan's robots.txt and llms.txt are pages of their own: nothing in the shop's code is changed for them.
  'makeshop-jp': ['headings', 'schema'],
  'makeshop-kr': ['headings', 'schema'],
  other: ['schema']
}

// The fixes a platform does not allow at all, so nobody loses time looking for them. None of these platforms
// refuses a whole kind of fix: where a file cannot be added (llms.txt on Shopify, Wix and Squarespace) the steps
// above give the way round it. What a platform does refuse today is in blockedFixes() below.
const BLOCKED_STEPS: Record<GuidePlatform, FixStep[]> = {
  shopify: [], wordpress: [], wix: [], squarespace: [], cafe24: [], imweb: [], godomall: [],
  'makeshop-jp': [], 'makeshop-kr': [], other: []
}

/**
 * The level a fix is on for a website built with `platform`. Advice the analysis did not give a level (reports made
 * before the report had levels) counts as ongoing work, Level 3: Level 1 promises "no code, today", and we cannot
 * know that of advice nobody sorted.
 */
export function fixLevel(fix: Pick<FixItem, 'step' | 'level'>, platform: GuidePlatform): FixLevel {
  if (!fix.step) return fix.level ?? 'ongoing'
  if (BLOCKED_STEPS[platform].includes(fix.step)) return 'blocked'
  return CODE_STEPS[platform].includes(fix.step) ? 'code' : 'dashboard'
}

/**
 * One of the scan's top fixes. Each level of the report opens with the ones that belong to it ("Start here"), so they
 * are said once, where the work is done, and not in a list of their own above the levels.
 */
/**
 * The image description the analysis wrote, or '' when what it wrote is not one.
 *
 * The written analysis knows each picture's file name and the page it is on, nothing more. Since 26 December 2026 a
 * full scan then looks at the listed pictures and writes their descriptions (server/services/scan/imageAlt.ts). A
 * picture it could not look at, and every picture of an older report, has what the analysis wrote from the file
 * name: a description, nothing (a-48494ec3f24c.webp says nothing), or in older reports a note on what to check
 * ("Inspect the image before writing its description. If it is ..."). A note is advice to read and must never be
 * pasted as a description: it is two sentences or more, or longer than a description is.
 */
export function altTextOf(suggested: string): string {
  const text = suggested.trim()
  const sentences = /[.!?]\s+\S|[。！？]\s*\S/.test(text)
  return text.length > 160 || (sentences && text.length > 90) ? '' : text
}

export const isTopFix = (fix: Pick<FixItem, 'group'>) => fix.group === 'advice'

/**
 * About how long one fix of each kind takes someone who has not done it before, in minutes. These are our own
 * estimates, not measurements: change them here and every fix card, level total and PDF follows.
 */
export const FIX_MINUTES: Record<FixStep, number> = { meta: 3, alt: 2, headings: 5, robots: 10, llms: 10, sitemap: 5, schema: 15 }

/** The minutes for one fix. Null for free-text advice: how long that takes depends on what it asks. */
export const minutesOf = (fix: Pick<FixItem, 'step'>): number | null => (fix.step ? FIX_MINUTES[fix.step] : null)

/** "about 45 minutes", "about 2 hours". Hours from an hour and a half up, because a long list of minutes reads as exact. */
export function minutesText(minutes: number, say: (english: string, values?: PhraseValues) => string = fillPhrase): string {
  if (minutes < 90) return say(phrase('about {count} minutes'), { count: minutes })
  return say(phrase('about {count} hours'), { count: Math.round(minutes / 60) })
}

// ---------- Before changing code: the warning, and how to make a copy first ----------

/** The word someone types to see the code fixes. Shown and checked in the reader's language (English is accepted too). */
export const CODE_WORD = phrase('understood')

/** The warning above the code fixes, on the report page and in the PDF. Change CODE_WARNING_VERSION with the wording. */
export const CODE_WARNING = [
  phrase('Changing your website\'s code can break a page, or the whole website, if a step goes wrong.'),
  phrase('Make a copy first, using the steps below, so that you can go back.'),
  phrase('If you are not used to editing code, send these fixes to your web developer instead.'),
  phrase('This code is guidance. You make the change at your own risk, and you are responsible for the result.')
]
/** Saved with each agreement (see site_code_consent), so it is known which wording someone agreed to. */
export const CODE_WARNING_VERSION = '2026-12-26'

// How to make a copy before changing code, and how to go back, on each platform. From each platform's own help pages,
// read in December 2026:
// - Shopify: help.shopify.com/en/manual/online-store/themes/managing-themes/duplicating-themes, and "Publishing
//   themes" in the same section of the help centre
// - WordPress (WPCode): wpcode.com/docs/php-error-handling-safe-mode
// - Wix: support.wix.com/en/article/viewing-and-managing-your-site-history and
//   support.wix.com/en/article/restoring-a-saved-version-of-your-site (what a restore does not bring back)
// - Squarespace: support.squarespace.com/hc/en-us/articles/205815908 ("Disable code in the site editor")
// - Cafe24: support.cafe24.com/hc/ko/articles/8466073256729 (backups hold the HTML only and are kept 7 days)
// - Godomall: the design editor's list of recent saves, as in its heading steps above, and the "Use setting" of an
//   external script: manual category policy__basic___out_side_script_register
// - MakeShop Japan and MakeShop Korea: the pages on copying a design set and a skin, listed with their steps above
// Imweb's help has no backup of its code boxes, so its steps keep a copy by hand.
export const UNDO_STEPS: Record<GuidePlatform, string[]> = {
  shopify: [
    phrase('Online Store → Themes. Click ⋯ next to your theme and choose Duplicate. Shopify names the copy "Copy of" followed by your theme\'s name.'),
    phrase('Change the code in your live theme. The copy stays as it was.'),
    phrase('If something breaks: Online Store → Themes, find the copy under Draft themes and click Publish. Your shop is back to how it was.')
  ],
  wordpress: [
    phrase('Before you paste, copy everything that is already in the Header box into a text file on your computer.'),
    phrase('If something breaks, delete what you pasted, put the old text back and save.'),
    phrase('If you cannot reach that screen, add ?wpcode-safe-mode=1 to the end of your wp-admin address while logged in. WPCode then pauses the code so you can take it out.')
  ],
  wix: [
    phrase('Wix keeps a version of your site each time you save or publish. Before you start, save your site so today\'s version is on the list.'),
    phrase('If something breaks: in the Editor click Site, then Site History, click the arrow next to the version from before the change and click Restore.'),
    phrase('A restore does not bring back changes made in your site\'s SEO Settings, or the content of Wix Stores and Wix Blog. Copy those by hand before you change them.')
  ],
  squarespace: [
    phrase('Before you paste, copy everything that is already in the Header box into a text file on your computer.'),
    phrase('If something breaks, delete what you pasted, put the old text back and click Save.'),
    phrase('If the editor no longer loads, type /safe after /config at the end of its address and press Enter. That switches the code off while you edit.')
  ],
  cafe24: [
    phrase('In your Cafe24 admin, go to Design (디자인), then Scheduling, backup and restore (예약/백업/복구), then Design backup and restore (디자인 백업/복구).'),
    phrase('On the Design backup (디자인백업) tab, choose the design your shop uses and press Back up (백업하기). Cafe24 keeps it for 7 days, and it holds the HTML, not the pictures.'),
    phrase('If something breaks: on the Design restore (디자인복구) tab, choose that backup and press Restore (복구).'),
    phrase('For code pasted into "Enter code directly" (코드 직접 입력): copy what is already in the box into a text file first, and delete what you pasted to go back.')
  ],
  imweb: [
    phrase('Before you paste, copy everything that is already in the Header Code box into a text file on your computer.'),
    phrase('If something breaks, delete what you pasted, put the old text back and save.')
  ],
  godomall: [
    phrase('Before you change a design page, copy its whole HTML into a text file on your computer.'),
    phrase('If something breaks, use the recent-saves list in the editor (it keeps up to 10 revisions) to restore the version from before the change.'),
    phrase('For a script under External script registration (외부 스크립트 등록): choose Test mode (테스트모드) first. Then only you, logged in as the admin, see it on your shop.'),
    phrase('If something breaks, open the script again and set its Use setting (사용설정) to Not used (사용안함).')
  ],
  'makeshop-jp': [
    phrase('In your MakeShop admin, go to Shop design (ショップデザイン), then Template selection and editing (テンプレート選択・編集). Click ⋮ on the design set your shop uses and choose Copy as new (コピーして新規登録). MakeShop holds up to 5 design sets.'),
    phrase('If something breaks, press Apply to shop (ショップに適用する) on the copy. Your shop is back to how it was.'),
    phrase('Before you paste, copy everything that is already in the code box into a text file on your computer.'),
    phrase('If something breaks, delete what you pasted, put the old text back and save.')
  ],
  'makeshop-kr': [
    phrase('In your MakeShop admin, go to Design (디자인), then Design skin management (디자인 스킨 관리), and press Copy (복사) on the skin your shop uses (사용 중).'),
    phrase('If something breaks, press Apply to shop (쇼핑몰 적용) on the copy. Your shop is back to how it was.'),
    phrase('Before you paste, copy everything that is already in the code box into a text file on your computer.'),
    phrase('If something breaks, delete what you pasted, put the old text back and save.')
  ],
  other: [
    phrase('Look for "backup", "duplicate" or "version history" in your website builder and make a copy of your site first.'),
    phrase('Before you paste, copy everything that is already in the code box into a text file on your computer.'),
    phrase('If something breaks, delete what you pasted and put the old text back, or restore the copy.')
  ]
}

/** The heading above those steps. It names the platform, unless the steps are the general ones. */
export function undoTitle(platform: GuidePlatform, say: (english: string, values?: PhraseValues) => string = fillPhrase): string {
  if (platform === 'other') return say(phrase('Make a copy first'))
  return say(phrase('Make a copy first on {platform}'), { platform: say(GUIDE_PLATFORMS.find(p => p.id === platform)!.label) })
}

/** The heading above a fix's clicks (PASTE_STEPS), named the same way. */
export function stepsTitle(platform: GuidePlatform, say: (english: string, values?: PhraseValues) => string = fillPhrase): string {
  if (platform === 'other') return say(phrase('Where to paste this'))
  return say(phrase('Where to paste this on {platform}'), { platform: say(GUIDE_PLATFORMS.find(p => p.id === platform)!.label) })
}

// ---------- What the platform does not allow ----------

/** Something the scan would otherwise ask for that the website's builder does not allow, with what can be done instead. */
export interface BlockedFix {
  key: string
  title: string
  why: string
  /** The nearest thing the owner can do. Null when there is nothing. */
  instead: string | null
}

// What to do in place of letting in the AI crawlers a builder keeps out itself (see builderBlockedBots).
const CRAWLERS_INSTEAD: Record<string, string> = {
  imweb: phrase('Make sure "Allow AI search" (AI 검색 허용) is switched on.')
}

/**
 * What this website cannot fix because of the tool it is built with. Never counted as open fixes, and never against
 * the score. Today: the AI crawlers Imweb keeps out of every website it hosts.
 */
export function blockedFixes(view: ScanView, say: (english: string, values?: PhraseValues) => string = fillPhrase): BlockedFix[] {
  const f = view.report?.facts
  if (!f) return []
  const platform = f.platform ?? ''
  const kept = builderBlockedBots(platform)
  // Only the names this report lists: a free-trial report hides some of them.
  const bots = f.aiBots.map(b => b.bot).filter(bot => kept.includes(bot)).join(', ')
  if (!bots) return []
  const instead = CRAWLERS_INSTEAD[platform.toLowerCase()]
  return [{
    key: 'blocked:ai-bots',
    title: say(phrase('Let {bots} read your website'), { bots }),
    why: say(phrase('{platform} itself keeps {bots} out of every website it hosts, and no setting changes that. They collect pages to train AI. {platform} says the crawlers that fetch pages for AI search and answers are still let in, so this does not lower your score.'), { platform, bots }),
    instead: instead ? say(instead) : null
  }]
}
