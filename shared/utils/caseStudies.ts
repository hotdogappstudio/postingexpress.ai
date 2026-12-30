/**
 * Verifiable results stories for /customer-stories and /customer-stories/<slug>.
 *
 * Only publish entries that are either (a) a named customer with written permission and
 * checkable metrics, or (b) an industry finding that cites our own frozen pilot summaries
 * and is labelled as research — never as a fake testimonial.
 */
import { phrase } from './phrases'

export type CaseStudyKind = 'customer' | 'research'

export interface CaseStudyMetric {
  label: string
  value: string
  source: string
}

export interface CaseStudy {
  slug: string
  kind: CaseStudyKind
  title: string
  summary: string
  /** Who or what the story is about (business type / market). */
  subject: string
  platform?: string
  region?: string
  period: string
  metrics: CaseStudyMetric[]
  body: string[]
  /** Learn or tool paths to cite. */
  related: { label: string; to: string }[]
  published: string
}

/**
 * Research-backed results stories (citeable). Customer permissioned stories are added
 * here only after the owner confirms written approval and metric sources.
 */
export const CASE_STUDIES: CaseStudy[] = [
  {
    slug: 'chatgpt-search-vs-training-bots',
    kind: 'research',
    title: phrase('Training opt-out is not the same as ChatGPT search access'),
    summary: phrase('In our mixed-site pilot, most domains allowed both GPTBot and OAI-SearchBot — and a clear minority blocked training while leaving search open.'),
    subject: phrase('Mixed commerce, publishers and curated sites'),
    period: 'December 2026',
    metrics: [
      { label: phrase('Sites in the pilot'), value: '500', source: 'SEOExpress.ai GPTBot vs OAI-SearchBot pilot, December 2026' },
      { label: phrase('Blocked GPTBot, allowed OAI-SearchBot'), value: '3%', source: 'SEOExpress.ai GPTBot vs OAI-SearchBot pilot, December 2026 (n=500)' },
      { label: phrase('Blocked OAI-SearchBot'), value: '1.8%', source: 'SEOExpress.ai GPTBot vs OAI-SearchBot pilot, December 2026 (n=500)' }
    ],
    body: [
      phrase('Shop owners often paste a “block all AI” robots.txt list. That can hide the wrong crawler.'),
      phrase('OpenAI documents GPTBot for training and OAI-SearchBot for ChatGPT search. Our HTTP pilot measured how often live sites keep that split.'),
      phrase('Use the free robots.txt checker after every CDN or security change, and decide training and search separately.')
    ],
    related: [
      { label: phrase('Full study'), to: '/learn/gptbot-vs-oai-searchbot' },
      { label: phrase('AI crawler robots.txt checker'), to: '/tools/robots-checker' }
    ],
    published: '2026-12-18'
  },
  {
    slug: 'llms-txt-presence-vs-quality',
    kind: 'research',
    title: phrase('Having llms.txt is not the same as a useful brand map'),
    summary: phrase('Among 200 live llms.txt files, many were Shopify-style agent instructions rather than a hand-written map of important pages.'),
    subject: phrase('Sites with a qualifying /llms.txt response'),
    period: 'December 2026',
    metrics: [
      { label: phrase('llms.txt files classified'), value: '200', source: 'SEOExpress.ai llms.txt quality audit, December 2026' },
      { label: phrase('Shopify / agent-style files'), value: '64.5%', source: 'SEOExpress.ai llms.txt quality audit, December 2026 (n=200)' },
      { label: phrase('Brand-style maps'), value: '32.5%', source: 'SEOExpress.ai llms.txt quality audit, December 2026 (n=200)' }
    ],
    body: [
      phrase('Platform defaults now put something at /llms.txt for many larger Shopify stores. That raises the floor — it does not finish the job.'),
      phrase('If your file is a generic agent stub, add a short brand summary and the URLs you want assistants to prioritise.'),
      phrase('Major providers have not all confirmed they use llms.txt. Treat it as cheap clarity, not a ranking guarantee.')
    ],
    related: [
      { label: phrase('Full study'), to: '/learn/llms-txt-quality-audit' },
      { label: phrase('llms.txt generator'), to: '/tools/llms-txt-generator' }
    ],
    published: '2026-12-18'
  },
  {
    slug: 'asia-shopify-crawler-floor',
    kind: 'research',
    title: phrase('Asia-tagged Shopify samples rarely block ChatGPT search'),
    summary: phrase('Across five Asia market tags in our crawl pool, OAI-SearchBot blocks were rare in Shopify samples — schema and language signals were clearer gaps.'),
    subject: phrase('Asia-tagged Shopify directory samples'),
    region: phrase('Hong Kong, Singapore, Malaysia, Philippines, India'),
    platform: 'Shopify',
    period: 'December 2026',
    metrics: [
      { label: phrase('Stores across five markets'), value: '267', source: 'SEOExpress.ai Asia AI crawler readiness pilot, December 2026' },
      { label: phrase('Language-signals sample'), value: '269', source: 'SEOExpress.ai Asia language-mismatch pilot, December 2026' }
    ],
    body: [
      phrase('Directory country tags are a sampling frame, not proof a brand sells only locally.'),
      phrase('For many readable stores, the next fixes are homepage schema, intentional html lang / hreflang, and measuring AI mentions — not assuming robots.txt is the whole ChatGPT problem.'),
      phrase('Cite the market tables in the studies when you write about Asia GEO readiness.')
    ],
    related: [
      { label: phrase('Asia crawler study'), to: '/learn/asia-ai-crawler-readiness' },
      { label: phrase('Language signals study'), to: '/learn/asia-language-mismatch' },
      { label: phrase('Asian language SEO guide'), to: '/learn/asian-language-seo' }
    ],
    published: '2026-12-18'
  }
]

export const caseStudyBySlug = (slug: string) => CASE_STUDIES.find(c => c.slug === slug)

/** Customer-permissioned stories only (none until the owner adds approved ones). */
export const customerCaseStudies = () => CASE_STUDIES.filter(c => c.kind === 'customer')

export const researchCaseStudies = () => CASE_STUDIES.filter(c => c.kind === 'research')
