import { checkStatus } from './criteria'
import { phrase, type PhraseValues } from './phrases'

/**
 * The free homepage check a visitor sees before signing up (/scan). The server reads the homepage, robots.txt,
 * llms.txt and the sitemap of the website they typed (server/services/scan/quick.ts): plain downloads, no AI model.
 * A separate paid lookup (QuickRank) may add the site's Google positions after these facts are on screen.
 * This file turns those facts into what the page says about 10 of the 16 checks, by the same rules the full scan
 * scores with (server/services/scan/score.ts), so the two never disagree about the homepage.
 * An eleventh, page speed, comes from Google's free speed test a little later, when Google answers (see QuickSpeed).
 *
 * The other five checks need more than the homepage (every link, what AI assistants answer, what other websites
 * say, how often new content appears), so they are only measured in the trial's scan.
 * There is no score out of 100 here: the full scan reads many pages, and a homepage-only number would not match it.
 */
export interface QuickFacts {
  /** The address the website really opened on, without https:// (after any redirects). */
  host: string
  /** The homepage's full address as it opened, e.g. `https://www.shop.com/`. Google's speed test is given this. */
  home: string
  https: boolean
  /** The old http:// address forwards to https://. */
  httpToHttps: boolean
  /** The homepage's title and description as Google is given them, cut to a length that is safe to send. */
  title: string
  description: string
  /** Their full length in characters; 0 when there is none. */
  titleLength: number
  descriptionLength: number
  viewport: boolean
  /** How many main headings (H1) the homepage has. */
  h1: number
  images: number
  /** Images without a description (alt text) of at least 3 characters. */
  imagesBare: number
  /** Images whose file name says what they show, not `IMG_1234.jpg`. */
  imagesNamed: number
  sitemap: boolean
  /** How many pages the sitemap lists, as far as it was read. */
  sitemapPages: number
  /** The sitemap is bigger than what was read, so the real number is higher. */
  sitemapMore: boolean
  /** The newest date in the sitemap (ISO), when it gives dates. */
  sitemapLatest: string | null
  /** The homepage asks Google not to list it. */
  noindex: boolean
  /** How many of the AI crawlers we check are blocked by robots.txt, which ones, and how many we check. */
  botsBlocked: number
  botsBlockedNames: string[]
  botsChecked: number
  llmsTxt: boolean
  schema: boolean
  /** The kinds of structured data on the homepage, e.g. `Organization`, `Product`. At most 6. */
  schemaTypes: string[]
  address: boolean
  phone: boolean
  /** The homepage says which language it is written in. */
  lang: boolean
  /** The homepage's `lang` attribute, when present (helps guess the Google keyword market). */
  langCode: string | null
  /** What the website is built with, e.g. `Shopify`. Null when nothing recognisable is found. */
  platform: string | null
  /** Words on the homepage. */
  words: number
  faq: boolean
  /** Star ratings are labelled in the homepage's structured data. */
  rating: boolean
}

/** Google's free speed test of the homepage on a phone (PageSpeed Insights): its score out of 100. */
export interface QuickSpeed {
  score: number
  /** Milliseconds until the main content shows (Largest Contentful Paint), when Google gave it. */
  lcpMs: number | null
}

/**
 * One row of the free check's Google positions: a keyword the website ranks for and where. The page shows up to
 * three, chosen for being about what the business sells (see quickKeyword.ts; one paid lookup and a small AI pick,
 * cached). Shown after the homepage facts; there are none when the site ranks for nothing we can measure or the
 * provider failed.
 */
export interface QuickRank {
  keyword: string
  rank: number
  /** Google's results page: positions 1 to 10 are page 1. */
  page: number
  volume: number | null
  /** The keyword is the business's own name: nothing about what it sells ranks, and the page says so. */
  own?: boolean
}

export interface QuickFinding {
  /** The check it belongs to: an id from shared/utils/criteria.ts. */
  id: string
  good: boolean
  /** The English sentence, marked for translation. The page shows it with tx(text, values). */
  text: string
  values?: PhraseValues
}

/** One of the first things to fix: what to do and why it matters. How to do it is in the report. */
export interface QuickFix {
  id: string
  title: string
  why: string
}

/**
 * The checks the homepage cannot answer. They are listed as needing a scan of the whole website. Page speed is one
 * of them until Google's speed test has answered (see speedFinding).
 */
export const QUICK_LOCKED = ['speed', 'errors', 'mentions', 'answers', 'reviews', 'freshness']

const finding = (id: string, good: boolean, text: string, values?: PhraseValues): QuickFinding => ({ id, good, text, ...(values ? { values } : {}) })

/** What the homepage shows for each check it can answer, in the order of the check list. */
export function quickFindings(f: QuickFacts): QuickFinding[] {
  const titleOk = f.titleLength >= 10 && f.titleLength <= 65
  const descriptionOk = f.descriptionLength >= 50 && f.descriptionLength <= 160
  return [
    !f.titleLength ? finding('titles', false, phrase('Your homepage has no title for Google to show.'))
      : !titleOk ? finding('titles', false, phrase('Your homepage title is {count} characters long. Between 10 and 65 works best on Google.'), { count: f.titleLength })
        : !f.descriptionLength ? finding('titles', false, phrase('Your homepage has no summary (meta description) for Google to show.'))
          : !descriptionOk ? finding('titles', false, phrase('Your homepage summary is {count} characters long. Between 50 and 160 works best on Google.'), { count: f.descriptionLength })
            : finding('titles', true, phrase('Your homepage has a clear title and summary for Google.')),

    f.viewport ? finding('mobile', true, phrase('Your homepage is set up for phone screens.'))
      : finding('mobile', false, phrase('Your homepage is not set up for phone screens (no viewport tag).')),

    !f.https ? finding('https', false, phrase('Your website does not open on a secure connection, so browsers warn your visitors.'))
      : !f.httpToHttps ? finding('https', false, phrase('Your website is secure, but its old http:// address does not forward to the secure one.'))
        : finding('https', true, phrase('Your website opens on a secure connection (https).')),

    f.h1 === 1 ? finding('headings', true, phrase('Your homepage has one main heading.'))
      : f.h1 === 0 ? finding('headings', false, phrase('Your homepage has no main heading (H1).'))
        : finding('headings', false, phrase('Your homepage has {count} main headings (H1). It should have one.'), { count: f.h1 }),

    !f.images ? finding('images', true, phrase('No photos found on your homepage to check.'))
      : f.imagesBare ? finding('images', false, phrase('Photos on your homepage with no description for Google: {count} of {total}.'), { count: f.imagesBare, total: f.images })
        : finding('images', true, phrase('Every photo on your homepage has a description for Google.')),

    f.noindex ? finding('indexing', false, phrase('Your homepage asks Google not to list it (noindex).'))
      : !f.sitemap ? finding('indexing', false, phrase('No sitemap found, so Google may miss some of your pages.'))
        : finding('indexing', true, phrase('Google can list your homepage and find your sitemap.')),

    f.botsBlocked ? finding('crawlers', false, phrase('Your robots.txt blocks {count} of the {total} AI crawlers we check.'), { count: f.botsBlocked, total: f.botsChecked })
      : finding('crawlers', true, phrase('AI assistants are allowed to read your website.')),

    f.schema ? finding('schema', true, phrase('Your homepage has structured data for Google and AI to read.'))
      : finding('schema', false, phrase('No structured data found on your homepage. It helps Google and AI read your details.')),

    f.address && f.phone ? finding('details', true, phrase('Your address and phone number are on your homepage.'))
      : finding('details', false, phrase('We could not find both an address and a phone number on your homepage.')),

    f.lang ? finding('languages', true, phrase('Your homepage says which language it is written in.'))
      : finding('languages', false, phrase('Your homepage does not say which language it is written in.'))
  ]
}

/**
 * How a speed score reads, by the rule the full scan marks page speed with: the score out of 100 becomes a mark out
 * of 10, and 8 or more is good, 5 or more fair.
 */
export const speedStatus = (score: number) => checkStatus(Math.round(score / 10))

/** The page speed check, once Google's speed test has answered. */
export const speedFinding = (s: QuickSpeed): QuickFinding =>
  finding('speed', speedStatus(s.score) === 'good', phrase('Google scores your homepage {score} out of 100 for speed on a phone.'), { score: s.score })

/** How many fixes the page shows before sign-up. */
export const QUICK_FIX_COUNT = 3

// The most serious first: a website browsers warn about, one Google or AI cannot read, then how it shows and reads.
const FIX_ORDER = ['https', 'indexing', 'crawlers', 'mobile', 'titles', 'schema', 'headings', 'details', 'images', 'languages']

const FIXES: Record<string, Omit<QuickFix, 'id'>> = {
  https: { title: phrase('Make your whole website open on a secure connection'), why: phrase('Browsers warn visitors about a website that is not secure, and Google prefers secure ones.') },
  indexing: { title: phrase('Help Google find all your pages'), why: phrase('A page Google cannot find never shows up in search.') },
  crawlers: { title: phrase('Let AI assistants read your website'), why: phrase('An AI assistant that is blocked from your website cannot recommend it or link to it.') },
  mobile: { title: phrase('Set your website up for phone screens'), why: phrase('Most customers browse on a phone, and Google ranks the phone version of your website.') },
  titles: { title: phrase('Write a clear title and summary for your homepage'), why: phrase('Google shows them in its results. A missing or cut-off one gets fewer clicks.') },
  schema: { title: phrase('Label your business for Google and AI'), why: phrase('Structured data helps Google show your name, products and prices in its results, and gives AI clear facts to read.') },
  headings: { title: phrase('Give your homepage one main heading'), why: phrase('The main heading tells Google and AI what the page is about.') },
  details: { title: phrase('Show your address and phone number'), why: phrase('Google and AI trust a business more when its contact details are easy to find.') },
  images: { title: phrase('Describe your photos'), why: phrase('Google and AI cannot see a photo. Its description tells them what it shows.') },
  languages: { title: phrase('Say which language your pages are written in'), why: phrase('It helps Google show your website to people who search in that language.') }
}

/**
 * The first things to fix on the homepage: the checks that did not pass, the most serious first. Page speed is left
 * out on purpose: it arrives later, and the list must not change under a reader.
 */
export function quickFixes(findings: QuickFinding[], limit = QUICK_FIX_COUNT): QuickFix[] {
  const failed = new Set(findings.filter(f => !f.good).map(f => f.id))
  return FIX_ORDER.filter(id => failed.has(id)).slice(0, limit).map(id => ({ id, ...FIXES[id]! }))
}

/**
 * The address Google's speed test is given, from what the page sends back: a plain public homepage address such as
 * `https://www.shop.com/`, or '' when it is anything else (another port, a login in the address, no real domain).
 */
export function homeAddress(input: string): string {
  try {
    const u = new URL(input.trim())
    if (!['http:', 'https:'].includes(u.protocol) || u.port || u.username || u.password) return ''
    if (!/^[a-z0-9.-]+\.[a-z0-9-]{2,}$/i.test(u.hostname) || /^[\d.]+$/.test(u.hostname)) return ''
    return `${u.protocol}//${u.hostname.toLowerCase()}/`
  } catch {
    return ''
  }
}
