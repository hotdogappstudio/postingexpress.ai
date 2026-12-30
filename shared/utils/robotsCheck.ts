// Reads a robots.txt file and says which AI crawlers may fetch a site's home page.
// Follows the standard robots.txt rules (RFC 9309): the most specific group wins, then the longest matching rule, and Allow beats Disallow on a tie.
import { fillPhrase, phrase, type Say } from './phrases'

export interface AiCrawler {
  token: string
  operator: string
  /** What the crawler is used for, in words a business owner understands. In English here; the page translates it. */
  use: string
  /** training = the content may be used to train AI models; answers = used to answer people's questions with sources. */
  kind: 'answers' | 'training' | 'search'
}

export const AI_CRAWLERS: AiCrawler[] = [
  { token: 'Googlebot', operator: 'Google', use: phrase('Google Search, and the pages behind AI Overviews'), kind: 'search' },
  { token: 'Bingbot', operator: 'Microsoft', use: phrase('Bing, which also feeds Microsoft Copilot'), kind: 'search' },
  { token: 'OAI-SearchBot', operator: 'OpenAI', use: phrase('Finding sites to cite in ChatGPT search answers'), kind: 'answers' },
  { token: 'ChatGPT-User', operator: 'OpenAI', use: phrase('Opening a page when a ChatGPT user asks it to'), kind: 'answers' },
  { token: 'GPTBot', operator: 'OpenAI', use: phrase('Collecting content to train OpenAI models'), kind: 'training' },
  { token: 'Claude-SearchBot', operator: 'Anthropic', use: phrase('Finding sites to cite in Claude answers'), kind: 'answers' },
  { token: 'Claude-User', operator: 'Anthropic', use: phrase('Opening a page when a Claude user asks it to'), kind: 'answers' },
  { token: 'ClaudeBot', operator: 'Anthropic', use: phrase('Collecting content to train Anthropic models'), kind: 'training' },
  { token: 'PerplexityBot', operator: 'Perplexity', use: phrase('Building the index Perplexity cites from'), kind: 'answers' },
  { token: 'Perplexity-User', operator: 'Perplexity', use: phrase('Opening a page when a Perplexity user asks it to'), kind: 'answers' },
  { token: 'Google-Extended', operator: 'Google', use: phrase('Permission for Gemini to use your content (does not affect Google Search)'), kind: 'training' },
  { token: 'Applebot-Extended', operator: 'Apple', use: phrase('Permission for Apple to train its AI models'), kind: 'training' },
  { token: 'Meta-ExternalAgent', operator: 'Meta', use: phrase('Collecting content to train Meta AI models'), kind: 'training' },
  { token: 'CCBot', operator: 'Common Crawl', use: phrase('A public dataset many AI models are trained on'), kind: 'training' },
  { token: 'Bytespider', operator: 'ByteDance', use: phrase('Collecting content for ByteDance AI products'), kind: 'training' },
  { token: 'Amazonbot', operator: 'Amazon', use: phrase('Alexa and Amazon AI answers'), kind: 'answers' }
]

interface Rule { allow: boolean; pattern: string }
interface Group { agents: string[]; rules: Rule[] }

export function parseRobots(text: string): { groups: Group[]; sitemaps: string[] } {
  const groups: Group[] = []
  const sitemaps: string[] = []
  let current: Group | null = null
  let lastWasAgent = false

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim()
    const i = line.indexOf(':')
    if (i < 0) continue
    const field = line.slice(0, i).trim().toLowerCase()
    const value = line.slice(i + 1).trim()

    if (field === 'user-agent') {
      // Several User-agent lines in a row share one set of rules.
      if (!current || !lastWasAgent) { current = { agents: [], rules: [] }; groups.push(current) }
      current.agents.push(value.toLowerCase())
      lastWasAgent = true
      continue
    }
    lastWasAgent = false
    if (field === 'sitemap' && value) sitemaps.push(value)
    else if ((field === 'allow' || field === 'disallow') && current) current.rules.push({ allow: field === 'allow', pattern: value })
  }
  return { groups, sitemaps }
}

function patternMatches(pattern: string, path: string) {
  const re = new RegExp('^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'))
  return re.test(path)
}

export interface CrawlerVerdict { crawler: AiCrawler; allowed: boolean; reason: string }

/**
 * Whether `token` may fetch `path` (default: the home page).
 * `say` puts the reason into words: left out it is in English, the server hands over sayFor(event) so the visitor
 * reads it in their own language. That is why each reason is a whole sentence, with a {name} where a value goes.
 */
export function verdictFor(groups: Group[], crawler: AiCrawler, path = '/', say: Say = fillPhrase): CrawlerVerdict {
  const token = crawler.token.toLowerCase()
  const named = groups.filter(g => g.agents.includes(token))
  const wildcard = groups.filter(g => g.agents.includes('*'))
  const applicable = named.length ? named : wildcard
  // The crawler's own rule, or the rule for all of them.
  const own = named.length > 0
  const name = crawler.token

  if (!applicable.length) return { crawler, allowed: true, reason: say(phrase('No rule mentions it, so it is allowed.')) }

  let best: Rule | null = null
  for (const rule of applicable.flatMap(g => g.rules)) {
    if (!rule.pattern) continue // "Disallow:" with nothing after it allows everything
    if (!patternMatches(rule.pattern, path)) continue
    if (!best || rule.pattern.length > best.pattern.length || (rule.pattern.length === best.pattern.length && rule.allow)) best = rule
  }
  if (!best) {
    return { crawler, allowed: true, reason: own ? say(phrase('Allowed by its own rule for {name}.'), { name }) : say(phrase('Allowed by the rule for all crawlers (*).')) }
  }
  const rule = best.pattern
  if (best.allow) {
    return {
      crawler, allowed: true,
      reason: own
        ? say(phrase('Allowed by its own rule for {name} ("Allow: {rule}").'), { name, rule })
        : say(phrase('Allowed by the rule for all crawlers (*) ("Allow: {rule}").'), { rule })
    }
  }
  return {
    crawler, allowed: false,
    reason: own
      ? say(phrase('Blocked by its own rule for {name} ("Disallow: {rule}").'), { name, rule })
      : say(phrase('Blocked by the rule for all crawlers (*) ("Disallow: {rule}").'), { rule })
  }
}

/** Every AI crawler's verdict for the home page. `say` puts the reasons into words (English when left out). */
export function analyzeRobots(text: string, say: Say = fillPhrase) {
  const { groups, sitemaps } = parseRobots(text)
  return { verdicts: AI_CRAWLERS.map(c => verdictFor(groups, c, '/', say)), sitemaps }
}
