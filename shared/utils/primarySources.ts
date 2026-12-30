/**
 * Independent primary docs we cite for GEO / crawler / schema claims.
 * Shown on Learn GEO guides, how-we-test, how-we-benchmark and /learn/primary-sources.
 */
import { phrase } from './phrases'

export interface PrimarySourceLink {
  /** Display name (translated via tx). */
  name: string
  url: string
  /** Short why-it-matters line. */
  note: string
}

export const PRIMARY_SOURCES: PrimarySourceLink[] = [
  {
    name: phrase('Google Search Central — robots.txt'),
    url: 'https://developers.google.com/search/docs/crawling-indexing/robots/intro',
    note: phrase('How Google reads robots.txt and what site owners can control.')
  },
  {
    name: phrase('Google common crawlers (including Google-Extended)'),
    url: 'https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers',
    note: phrase('Official user-agent names for Google crawlers used in training and search products.')
  },
  {
    name: phrase('OpenAI crawler overview (GPTBot, OAI-SearchBot, ChatGPT-User)'),
    url: 'https://platform.openai.com/docs/bots/overview-of-openai-crawlers',
    note: phrase('Separates training crawlers from ChatGPT search and user browsing.')
  },
  {
    name: phrase('Anthropic — Claude web crawlers'),
    url: 'https://support.anthropic.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler',
    note: phrase('How Claude crawlers work and how owners can allow or block them.')
  },
  {
    name: phrase('Perplexity bots'),
    url: 'https://docs.perplexity.ai/guides/bots',
    note: phrase('PerplexityBot and related user-agents for answer citations.')
  },
  {
    name: phrase('Google Search Quality Rater Guidelines'),
    url: 'https://guidelines.raterhub.com/searchqualityevaluatorguidelines.pdf',
    note: phrase('How Google defines experience, expertise, authoritativeness and trust for human raters.')
  },
  {
    name: phrase('schema.org'),
    url: 'https://schema.org/',
    note: phrase('Shared vocabulary for structured data on the open web.')
  },
  {
    name: phrase('Pew Research Center — AI summaries and clicks'),
    url: 'https://www.pewresearch.org/short-reads/2025/07/22/google-users-are-less-likely-to-click-on-links-when-an-ai-summary-appears-in-the-results/',
    note: phrase('Independent study of click behaviour when AI summaries appear in Google results.')
  },
  {
    name: phrase('llmstxt.org — llms.txt proposal'),
    url: 'https://llmstxt.org/',
    note: phrase('Community proposal for a root Markdown summary file for AI tools.')
  }
]
