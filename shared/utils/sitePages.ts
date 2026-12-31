import { REPORT_SECTIONS } from './reportSections'
import type { PageTextValues } from './pageText'
import type { SitePictureSaved } from './siteSlots'

/**
 * The public pages of the website: the ones a visitor can open and a search engine or AI assistant can read.
 * Private pages (the customer dashboard, the admin area, login) are deliberately not listed.
 *
 * This is the one list everything else is built from:
 *   - each page takes its title and description from here (see useSeoPage), unless staff changed them in the admin
 *     area under Website → Pages, in which case the saved text wins;
 *   - the sitemap and llms.txt list these pages (see server/utils/seo-pages.ts).
 *
 * `title` and `description` are what search results show. `name` and `summary` are the short wording used in menus
 * of pages: llms.txt and the admin's list.
 */
export interface SitePage {
  path: string
  name: string
  summary: string
  /** How important the page is in the sitemap, 0 to 1. */
  priority: number
  title: string
  description: string
  /** Words in curly braces that the page fills in itself, each with what it stands for. */
  values?: Record<string, string>
}

export const SITE_PAGES: readonly SitePage[] = [
  {
    path: '/', name: 'Home', priority: 1,
    summary: 'PostingExpress.ai turns one idea into social media posts for each country and social network in Asia. The owner approves every post.',
    title: 'AI Social Media Posts for Small Businesses in Asia',
    description: 'Turn one idea into social media posts for each country and network in Asia, in words that sound local. You approve every post before it goes out.'
  },
  {
    path: '/how-it-works', name: 'How it works', priority: 0.8,
    summary: 'The five steps: your brand, your markets, one idea, your OK, and the day you post. Also what works today and what is coming.',
    title: 'How It Works: One Idea, Posts for Asia — PostingExpress.ai',
    description: 'Tell PostingExpress.ai about your brand, choose your markets and give it one idea. You get posts for each network, approve them and plan the day.'
  },
  {
    path: '/pricing', name: 'Pricing', priority: 0.8,
    // While the prices are not set the page says so (app/pages/pricing.vue), and no price is named here.
    summary: 'What PostingExpress.ai includes. The prices are not set yet.',
    title: 'Pricing — PostingExpress.ai',
    description: 'See what PostingExpress.ai includes for small businesses in Asia. Prices will be shown here before anyone is asked to pay.'
  },
  {
    path: '/results', name: 'Results', priority: 0.6,
    summary: `What PostingExpress.ai reports on: SEO and GEO scores, and a full report of ${REPORT_SECTIONS.length} sections on Google rankings and AI visibility.`,
    title: 'Sample SEO & AI Visibility Report — PostingExpress.ai',
    description: 'Preview a PostingExpress.ai website report with Google and AI visibility scores, website checks and practical recommendations.'
  },
  {
    path: '/languages', name: 'Languages', priority: 0.6,
    summary: 'The ten languages posts can be written in, with the same sample post in each.',
    title: 'Social Media Posts in 10 Asian Languages — PostingExpress.ai',
    description: 'Read the same sample post in English, Chinese, Japanese, Korean, Thai, Vietnamese, Indonesian, Malay and Filipino, written for local readers.'
  },
  {
    path: '/faq', name: 'FAQ', priority: 0.6,
    summary: 'Answers to common questions about PostingExpress.ai: getting started, writing posts, approving and posting, languages and your account.',
    title: 'FAQ: Writing, Approving & Posting — PostingExpress.ai',
    description: 'Find short answers about writing posts with AI, approving them, posting to your networks, languages, pictures, your team and prices.'
  },
  {
    path: '/integrations', name: 'Integrations', priority: 0.6,
    summary: 'Shopify, Wix and WordPress integrations.',
    title: 'Shopify, Wix & WordPress SEO — PostingExpress.ai',
    description: 'Connect Shopify, Wix or WordPress to publish SEO articles. See supported platforms, setup options and how to publish on other websites.'
  },
  {
    path: '/customer-stories', name: 'Customer reviews', priority: 0.5,
    summary: 'What customers say about PostingExpress.ai, in reviews they wrote themselves.',
    title: 'Customer Reviews — PostingExpress.ai',
    description: 'Reviews of PostingExpress.ai written by the customers themselves. Only real reviews are shown, in the words of the person who wrote them.'
  },
  {
    path: '/research', name: 'Research & Insights', priority: 0.85,
    summary: 'PostingExpress Research & Insights: featured overviews and original HTTP pilots on AI search and Asia visibility.',
    title: 'SEO & AI Search Research in Asia — PostingExpress.ai',
    description: 'Explore original SEO and AI search research across Asia, with study methods, sample sizes, sources and limitations.'
  },
  {
    path: '/research/ai-search-readiness-asia', name: 'AI Search Readiness Across Asian Markets', priority: 0.7,
    summary: 'Featured overview of Asia-tagged AI crawler, language and platform readiness pilots.',
    title: 'AI Search Readiness Across Asian Markets — PostingExpress.ai',
    description: 'How stores tagged for HK, SG, MY, PH and India handle AI crawlers, language signals and schema — SEOExpress.ai research pilots with methods and limits.'
  },
  {
    path: '/research/ai-crawler-access', name: 'How AI Crawlers Access Business Websites', priority: 0.7,
    summary: 'Featured overview of GPTBot, OAI-SearchBot and peer AI bot access studies.',
    title: 'How AI Crawlers Access Business Websites — PostingExpress.ai',
    description: 'How business websites allow or block major AI crawlers. Related SEOExpress.ai pilots on robots.txt, publishers vs SMBs and block templates.'
  },
  {
    path: '/research/shopify-seo-geo-readiness', name: 'Shopify SEO and GEO Readiness', priority: 0.7,
    summary: 'Featured overview of Shopify and multi-platform AI readiness pilots.',
    title: 'Shopify SEO and GEO Readiness — PostingExpress.ai',
    description: 'Shopify-tagged stores versus WordPress and Wix on AI crawlers, llms.txt and homepage schema. Citeable SEOExpress.ai research with sample sizes and methods.'
  },
  {
    path: '/research/ai-search-visibility', name: 'How Businesses Appear in AI Search Results', priority: 0.7,
    summary: 'Featured overview of llms.txt and schema readiness signals for AI search visibility.',
    title: 'How Businesses Appear in AI Search — PostingExpress.ai',
    description: 'Readiness signals shaping how AI systems find and understand a business site — llms.txt quality and structured data — from SEOExpress.ai research pilots.'
  },
  {
    path: '/learn/how-we-benchmark', name: 'How we run benchmarks', priority: 0.5,
    summary: 'How PostingExpress.ai runs HTTP-only AI-readiness pilots and freezes summary statistics.',
    title: 'How we run SEO & GEO benchmarks — PostingExpress.ai',
    description: 'Methodology for SEOExpress.ai research pilots: HTTP-only checks, sample frames, what we do not measure, and how to cite the numbers.'
  },
  {
    path: '/learn/primary-sources', name: 'Primary sources for GEO', priority: 0.5,
    summary: 'Independent provider docs and research cited in our SEO and GEO guides.',
    title: 'Primary sources for GEO — PostingExpress.ai',
    description: 'Google Search Central, OpenAI, Anthropic, Perplexity, schema.org, Pew and related primary references used in PostingExpress.ai Learn guides.'
  },
  {
    path: '/start', name: 'Get started', priority: 0.8,
    summary: 'Leave your email to hear when you can start with PostingExpress.ai.',
    title: 'Get Started with PostingExpress.ai',
    description: 'PostingExpress.ai is almost ready. Leave your email and hear when you can start making social media posts for every market in Asia.'
  },
  {
    path: '/free-check', name: 'Free website check', priority: 0.7,
    summary: 'Paste a website link to get a free SEO and AI visibility check.',
    title: 'Free SEO & AI Visibility Check — PostingExpress.ai',
    description: 'Check how Google and AI see your website. Get a 16-point website check and a plain-English fix list with a 7-day free trial.'
  },
  {
    path: '/about', name: 'About', priority: 0.4,
    summary: 'About the PostingExpress.ai team, founded in Hong Kong in 2024.',
    title: 'About Us: Social Media Help for Asia — PostingExpress.ai',
    description: 'Meet PostingExpress.ai, founded in Hong Kong in 2024 to help small businesses speak to customers across Asia on social media.'
  },
  {
    path: '/contact', name: 'Contact', priority: 0.4,
    summary: 'How to contact PostingExpress.ai.',
    title: 'Contact PostingExpress.ai — Sales & Customer Support',
    description: 'Contact PostingExpress.ai about product demos, customer support, partnerships or press enquiries. Our team replies within one business day.'
  },
  {
    path: '/careers', name: 'Careers', priority: 0.3,
    summary: 'Job opportunities at PostingExpress.ai.',
    title: 'Job Opportunities — PostingExpress.ai',
    description: 'Open roles at PostingExpress.ai in Hong Kong: engineering, customer success and growth. Help small businesses speak to all of Asia.'
  },
  {
    path: '/learn', name: 'Learn about SEO & GEO', priority: 0.9,
    summary: 'Free guides on SEO and GEO from beginner to advanced.',
    title: 'Free SEO & AI Search Guides for Small Businesses',
    description: 'Learn SEO and AI search optimisation with {guides} practical guides, comparisons and checklists for small-business websites.',
    values: { guides: 'the number of guides on the Learn page' }
  },
  {
    path: '/learn/how-we-test', name: 'How we test and write our guides', priority: 0.5,
    summary: 'Our editorial standards: sources, testing and update policy.',
    title: 'How we test and write SEO & GEO guides — PostingExpress.ai',
    description: 'Our editorial standards: where facts come from, how we handle statistics, how often guides are updated, and how to report a mistake.'
  },
  {
    path: '/tools', name: 'Free SEO & GEO tools', priority: 0.8,
    summary: 'Free robots.txt AI-crawler checker, schema generator, llms.txt generator and internal link tools.',
    title: 'Free SEO & AI Search Tools — PostingExpress.ai',
    description: 'Check AI crawler access, generate structured data, build an llms.txt file and find internal links with four free tools. No sign-up needed.'
  },
  {
    path: '/tools/robots-checker', name: 'AI crawler robots.txt checker', priority: 0.7,
    summary: 'Check whether GPTBot, ClaudeBot, PerplexityBot and Google-Extended can read your site.',
    title: 'AI crawler robots.txt checker — PostingExpress.ai',
    description: 'Check whether ChatGPT, Claude, Perplexity, Gemini and other AI crawlers are allowed to read your website. Free, no sign-up.'
  },
  {
    path: '/tools/schema-generator', name: 'Schema markup generator', priority: 0.7,
    summary: 'Generate JSON-LD structured data for your business, FAQ or article.',
    title: 'Free schema markup generator — PostingExpress.ai',
    description: 'Generate ready-to-paste JSON-LD structured data for a local business, FAQ page, article or product. Free, runs in your browser, no sign-up.'
  },
  {
    path: '/tools/llms-txt-generator', name: 'llms.txt generator', priority: 0.7,
    summary: 'Create an llms.txt file for your website.',
    title: 'Free llms.txt generator — PostingExpress.ai',
    description: 'Create an llms.txt file for your website: a clean plain-text map of your best pages for AI assistants. Free, runs in your browser.'
  },
  {
    path: '/tools/internal-link-tools', name: 'Internal link tools', priority: 0.7,
    summary: 'Find pages on your site that can link to a target URL with your keyword.',
    title: 'Free internal link tools — PostingExpress.ai',
    description: 'Discover which pages on your website can host internal links to a target page. Enter a keyword and URL to get a ranked list. Free, no sign-up.'
  },
  {
    path: '/changelog', name: 'Changelog', priority: 0.4,
    summary: 'What is new in PostingExpress.ai.',
    title: 'Changelog — PostingExpress.ai',
    description: 'Product updates for PostingExpress.ai by date: new dashboard features, free SEO & GEO tools, Learn guides and language support.'
  },
  {
    path: '/privacy', name: 'Privacy', priority: 0.2,
    summary: 'Privacy policy.',
    title: 'Privacy Policy — PostingExpress.ai',
    description: 'How PostingExpress.ai collects, uses and protects your personal data, your brand information and your posts.'
  },
  {
    path: '/terms', name: 'Terms', priority: 0.2,
    summary: 'Terms of service.',
    title: 'Terms of Service — PostingExpress.ai',
    description: 'The terms that govern your use of PostingExpress.ai, including subscriptions, content ownership and acceptable use.'
  },
  {
    path: '/cancellation-policy', name: 'Cancellation policy', priority: 0.2,
    summary: 'How to cancel.',
    title: 'Cancellation Policy — PostingExpress.ai',
    description: 'How to cancel your PostingExpress.ai subscription, what happens to payments, and what happens to your posts and pictures after you cancel.'
  },
  {
    path: '/data-deletion', name: 'Data deletion', priority: 0.2,
    summary: 'How to delete your data.',
    title: 'Data Deletion — PostingExpress.ai',
    description: 'How to delete your PostingExpress.ai account and personal data, including data received when you log in with Facebook, LINE, Naver or Google.'
  }
]

/** "/pricing/" and "/pricing" are the same page; the home page is "/". */
export const cleanPagePath = (path: string) => path.split(/[?#]/)[0]!.replace(/\/+$/, '') || '/'

export const sitePage = (path: string): SitePage | undefined => {
  const clean = cleanPagePath(path)
  return SITE_PAGES.find(p => p.path === clean)
}

/** A guide on the Learn hub: /learn/<name>. (The pages under /learn that are in the list above are not guides.) */
export const isGuidePath = (path: string) => /^\/learn\/[a-z0-9]+(-[a-z0-9]+)*$/.test(path) && path.length <= 90 && !sitePage(path)

/**
 * The title and description a Learn guide shows in search results, made from the guide itself. Used by the guide's
 * page and by the admin's list, so both always agree on what "the original" is.
 * The title is the guide's own, with no brand name after it: a guide's title uses the whole of what a search result
 * shows (SEO_TITLE.good), and the result already names the website above it.
 */
export const guideSeo = (guide: { title: string; description?: string | null; takeaways?: readonly string[] | null }) => ({
  title: guide.title,
  description: guide.description || guide.takeaways?.[0] || ''
})

/** Pages whose title and description staff can change in the admin area. */
export const isEditablePage = (path: string) => !!sitePage(path) || isGuidePath(path)

/**
 * What staff saved for one page. A part that is left out is shown as it is written in the site's code.
 * `pictures` holds the library picture chosen for each picture spot on the page, by the spot's id (see siteSlots.ts).
 * `text` holds the visible text staff changed, by field (see pageText.ts); only the changed fields are in it.
 * `preview` is set when this is a draft that only a logged-in member of staff is looking at, not what visitors see.
 */
export interface SitePageSaved {
  title?: string
  description?: string
  pictures?: Record<string, SitePictureSaved>
  text?: PageTextValues
  preview?: boolean
  /**
   * For a page asked for in another language than English: the translations of what staff saved (title, description
   * and text), as English → that language. A piece of English that is not in here is shown in English, so a
   * translation is only ever shown for the English that is published now. Text that staff did not change needs
   * nothing here: its translation is in i18n/phrases/ like the rest of the website's text.
   */
  translations?: Record<string, string>
}

/**
 * How long a title and a description may be. `good` is about what Google shows before it cuts the text off; going
 * over it is allowed, the admin form only says so.
 */
export const SEO_TITLE = { min: 10, good: 60, max: 120 } as const

/** The same three numbers for a description. */
export const SEO_DESCRIPTION = { min: 50, good: 155, max: 320 } as const

/** Puts the page's own values into a text: "{guides} free guides" becomes "14 free guides". Unknown words stay. */
export const fillPageText = (text: string, values?: Record<string, string | number>) =>
  text.replace(/\{([a-z][a-zA-Z0-9]*)\}/g, (whole, key: string) => (values && values[key] !== undefined ? String(values[key]) : whole))

/** The words in curly braces a text uses. */
export const pageTextValues = (text: string) => [...new Set([...text.matchAll(/\{([a-z][a-zA-Z0-9]*)\}/g)].map(m => m[1]!))]

/** Why a title or description cannot be saved for this page, or null when it can. */
export function pageTextProblem(kind: 'title' | 'description', text: string, page?: Pick<SitePage, 'values'>): string | null {
  const rule = kind === 'title' ? SEO_TITLE : SEO_DESCRIPTION
  const what = kind === 'title' ? 'title' : 'description'
  if (text.length < rule.min) return `The ${what} is too short. Write at least ${rule.min} characters.`
  if (text.length > rule.max) return `The ${what} is too long. Keep it to ${rule.max} characters.`
  if (/[<>]/.test(text)) return `The ${what} cannot contain < or >.`
  if (/[\r\n\t]/.test(text)) return `The ${what} must be one line.`
  const unknown = pageTextValues(text).filter(v => !page?.values?.[v])
  if (unknown.length) return `The ${what} uses {${unknown[0]}}, which this page cannot fill in. Remove the curly braces.`
  return null
}
