/**
 * Public catalogue of PostingExpress.ai original research (Editor Learn guides)
 * and featured Research & Insights umbrella pages. Keep study slugs in sync
 * with published Editor articles.
 */
import { phrase } from './phrases'

export interface ResearchStudyCard {
  slug: string
  title: string
  blurb: string
  /** Short citeable sample size line, e.g. "n=500 mixed sites". */
  sample: string
  published: string
  topic: 'technical' | 'ecommerce' | 'content' | 'asia'
  /** One-line method for hub cards (HTTP checks, frame). */
  method: string
  /** One-line limits for hub cards (bias, what was not measured). */
  limitations: string
}

/** Featured thematic overviews that link out to related pilots. */
export interface ResearchInsight {
  slug: string
  title: string
  blurb: string
  /** Longer intro for the insight page. */
  summary: string
  method: string
  limitations: string
  /** Related RESEARCH_STUDIES slugs. */
  related: string[]
}

/**
 * Frozen pilot series, December 2026. English bodies live in editor_articles.
 * Next HTTP pilot: Q1 2027 (see research/benchmarks-2026/QUARTERLY.md).
 */
export const RESEARCH_STUDIES: ResearchStudyCard[] = [
  {
    slug: 'shopify-ai-readiness-pilot-100-stores',
    title: phrase('Shopify AI-readiness pilot (100 stores)'),
    blurb: phrase('Hong Kong–tagged Shopify stores checked for OAI-SearchBot, GPTBot, llms.txt and homepage schema.'),
    sample: 'n=100',
    published: '2026-12-17',
    topic: 'ecommerce',
    method: phrase('HTTP checks on homepage, robots.txt, llms.txt and schema for HK-tagged Shopify stores.'),
    limitations: phrase('Readable-sample bias; not a census of all Shopify Asia stores; no AI mention rates.')
  },
  {
    slug: 'multi-platform-ai-readiness',
    title: phrase('Shopify vs WordPress vs Wix AI readiness'),
    blurb: phrase('Same HTTP checks across platforms: crawlers, llms.txt and homepage schema.'),
    sample: 'n=153',
    published: '2026-12-17',
    topic: 'ecommerce',
    method: phrase('Same polite HTTP probes across platform-tagged Shopify, WordPress and Wix samples.'),
    limitations: phrase('Platform tags from directories; hosts that rate-limit never enter the denominator.')
  },
  {
    slug: 'asia-ai-crawler-readiness',
    title: phrase('Asia AI crawler readiness'),
    blurb: phrase('HK, SG, MY, PH and India–tagged stores compared on AI crawler access and schema.'),
    sample: 'n=267',
    published: '2026-12-17',
    topic: 'asia',
    method: phrase('Cross-market HTTP crawl of AI bot access, llms.txt and homepage schema signals.'),
    limitations: phrase('Market tags are directory labels, not verified headquarters; no paid AI queries.')
  },
  {
    slug: 'gptbot-vs-oai-searchbot',
    title: phrase('GPTBot vs OAI-SearchBot'),
    blurb: phrase('How often sites block training while allowing ChatGPT search — or mix them up.'),
    sample: 'n=500',
    published: '2026-12-17',
    topic: 'technical',
    method: phrase('robots.txt rules parsed for GPTBot and OAI-SearchBot on a mixed 500-site frame.'),
    limitations: phrase('Only robots.txt at crawl time; CDN or WAF blocks after fetch are not counted.')
  },
  {
    slug: 'llms-txt-quality-audit',
    title: phrase('llms.txt quality audit'),
    blurb: phrase('Present is not useful: Shopify agent files vs brand maps vs short boilerplate.'),
    sample: 'n=200',
    published: '2026-12-17',
    topic: 'technical',
    method: phrase('Fetched llms.txt where present and scored structure against simple quality bands.'),
    limitations: phrase('Quality bands are editorial heuristics; we do not score content accuracy.')
  },
  {
    slug: 'schema-readiness-by-vertical',
    title: phrase('Homepage schema by vertical'),
    blurb: phrase('Beauty, fashion, electronics, food and B2B homepage structured data gaps.'),
    sample: 'n=138',
    published: '2026-12-17',
    topic: 'content',
    method: phrase('Homepage HTML scanned for common schema.org types by store vertical.'),
    limitations: phrase('Homepage only; nested product or FAQ schema deeper in the site is out of scope.')
  },
  {
    slug: 'publishers-vs-smb-ai-bots',
    title: phrase('Publishers vs SMB AI bot blocks'),
    blurb: phrase('Newsrooms and shops do not block GPTBot, ClaudeBot and friends at the same rates.'),
    sample: 'n=135',
    published: '2026-12-17',
    topic: 'technical',
    method: phrase('Curated publisher set vs SMB frame; robots.txt compared for major AI crawlers.'),
    limitations: phrase('Publisher set is curated, not random; small-n vertical slices can swing.')
  },
  {
    slug: 'sitemap-robots-coherence',
    title: phrase('robots.txt and sitemap coherence'),
    blurb: phrase('Whether SMB sites declare a sitemap and whether that URL returns HTTP 200.'),
    sample: 'n=300',
    published: '2026-12-17',
    topic: 'technical',
    method: phrase('robots.txt Sitemap lines checked with a follow-up HTTP GET on the declared URL.'),
    limitations: phrase('One declared sitemap URL only; sitemap index children are not expanded.')
  },
  {
    slug: 'faq-howto-schema-adoption',
    title: phrase('FAQ and HowTo schema on blogs'),
    blurb: phrase('WordPress and Shopify homepage and discoverable blog URLs for FAQPage and HowTo.'),
    sample: 'n=202',
    published: '2026-12-17',
    topic: 'content',
    method: phrase('Homepage plus lightly discovered blog URLs checked for FAQPage and HowTo markup.'),
    limitations: phrase('Discovery is shallow; private or paginated archives are not crawled.')
  },
  {
    slug: 'asia-language-mismatch',
    title: phrase('Asia language signals vs market tags'),
    blurb: phrase('html lang and hreflang compared with directory market tags across Asia samples.'),
    sample: 'n=269',
    published: '2026-12-17',
    topic: 'asia',
    method: phrase('html lang and hreflang probed and compared with directory market tags.'),
    limitations: phrase('Language tags are not proof of audience; no human content review.')
  },
  {
    slug: 'ai-bot-block-templates',
    title: phrase('AI bot-block templates'),
    blurb: phrase('Among sites that already block an AI crawler, how often robots.txt looks copy-pasted.'),
    sample: 'n=44',
    published: '2026-12-17',
    topic: 'technical',
    method: phrase('Among sites that already block an AI bot, robots.txt patterns clustered for reuse.'),
    limitations: phrase('Small conditional sample (n=44); template labels are pattern matches, not intent.')
  }
]

export const RESEARCH_INSIGHTS: ResearchInsight[] = [
  {
    slug: 'ai-search-readiness-asia',
    title: phrase('AI Search Readiness Across Asian Markets'),
    blurb: phrase('How stores tagged for HK, SG, MY, PH and India expose AI crawlers, language signals and schema.'),
    summary: phrase('These related pilots compare AI crawler access, language markup and platform readiness across Asia-tagged samples. Use them together when you need a regional picture, not a single-country anecdote.'),
    method: phrase('HTTP-only checks on directory-tagged Asia samples: robots.txt, llms.txt, language signals and homepage schema. Aggregates are frozen in each study summary.'),
    limitations: phrase('Market tags are directory labels. We do not measure whether AI assistants actually mentioned a brand. Readable hosts only.'),
    related: ['asia-ai-crawler-readiness', 'asia-language-mismatch', 'multi-platform-ai-readiness']
  },
  {
    slug: 'ai-crawler-access',
    title: phrase('How AI Crawlers Access Business Websites'),
    blurb: phrase('GPTBot, OAI-SearchBot and peer AI bots: who is allowed, who is blocked, and how blocks look.'),
    summary: phrase('These pilots look at robots.txt rules for major AI crawlers — training versus search bots, publishers versus SMBs, and copy-pasted block templates — so you can cite how access actually looks on the open web.'),
    method: phrase('robots.txt parsed for named AI user-agents on mixed and curated frames; optional follow-up HTTP probes where the study requires them.'),
    limitations: phrase('robots.txt at crawl time only. CDN, WAF or geo blocks after the fetch are out of scope. Not a live mention study.'),
    related: ['gptbot-vs-oai-searchbot', 'publishers-vs-smb-ai-bots', 'ai-bot-block-templates', 'asia-ai-crawler-readiness']
  },
  {
    slug: 'shopify-seo-geo-readiness',
    title: phrase('Shopify SEO and GEO Readiness'),
    blurb: phrase('Shopify-tagged stores versus WordPress and Wix on AI crawlers, llms.txt and homepage schema.'),
    summary: phrase('Start with the Hong Kong–tagged Shopify pilot, then compare the same HTTP checks across Shopify, WordPress and Wix. Together they show platform floors for AI and GEO readiness signals.'),
    method: phrase('Platform detectors plus HTTP checks for OAI-SearchBot, GPTBot, llms.txt and homepage schema on named sample frames.'),
    limitations: phrase('Platform and market tags from public directories. No full-site crawl, no content-quality score, no AI mention rates.'),
    related: ['shopify-ai-readiness-pilot-100-stores', 'multi-platform-ai-readiness']
  },
  {
    slug: 'ai-search-visibility',
    title: phrase('How Businesses Appear in AI Search Results'),
    blurb: phrase('Readiness signals that shape how AI systems can find and understand a business site.'),
    summary: phrase('These pilots measure readiness signals — llms.txt quality and structured data — not whether ChatGPT, Claude or Google AI Overviews mentioned a brand. A citeable AI-mention panel is scheduled for Q1 2027.'),
    method: phrase('HTTP fetches of llms.txt and homepage or lightly discovered blog URLs for FAQPage, HowTo and related schema.'),
    limitations: phrase('We do not query AI assistants for brand mentions in these pilots. Schema deeper than the pages we fetch is out of scope.'),
    related: ['llms-txt-quality-audit', 'schema-readiness-by-vertical', 'faq-howto-schema-adoption']
  }
]

export const researchPath = (slug: string) => `/learn/${slug}`

export const researchInsightPath = (slug: string) => `/research/${slug}`

export function researchStudyBySlug(slug: string): ResearchStudyCard | undefined {
  return RESEARCH_STUDIES.find(s => s.slug === slug)
}

export function researchInsightBySlug(slug: string): ResearchInsight | undefined {
  return RESEARCH_INSIGHTS.find(i => i.slug === slug)
}
