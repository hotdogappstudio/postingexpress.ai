// What the owner tells us before a full scan: which AI assistants to ask, and which businesses
// they see as their direct competitors (for share of voice). Used by the survey form and the server.
import { phrase } from './phrases'

/**
 * The assistants a full scan can ask, in the order shown. The ids match the engines in server/services/scan/models.ts.
 * A scan with nothing ticked asks the first ones the plan allows, so a new assistant goes last: nobody's scan changes
 * until they tick it.
 *
 * Grok's maker calls itself SpaceX Super Intelligence, SpaceXSI for short, since xAI joined SpaceX in February 2026
 * (read on x.ai/company, December 2026).
 */
export const SCAN_ENGINES = [
  { id: 'chatgpt', name: 'ChatGPT', owner: 'OpenAI' },
  { id: 'gemini', name: 'Gemini', owner: 'Google' },
  { id: 'deepseek', name: 'DeepSeek', owner: 'DeepSeek' },
  { id: 'perplexity', name: 'Perplexity', owner: 'Perplexity AI' },
  { id: 'claude', name: 'Claude', owner: 'Anthropic' },
  { id: 'meta', name: 'Meta AI', owner: 'Meta' },
  { id: 'grok', name: 'Grok', owner: 'SpaceXSI' }
] as const

/**
 * The assistants that were just added: the tick list shows "Beta" beside them. The owner says when one has been
 * tested and leaves this list (see .cursor/rules/beta-before-new.mdc).
 */
export const SCAN_ENGINE_BETA: readonly string[] = ['grok']

export const SCAN_ENGINE_IDS = SCAN_ENGINES.map(e => e.id) as [string, ...string[]]

/** The server's answer when a scan is asked for a website whose country we do not know yet: the page then asks for it. */
export const COUNTRY_NEEDED = 'COUNTRY_NEEDED'
export const COUNTRY_NEEDED_MESSAGE = phrase('Please choose the country your business serves, then start the scan again.')
export const COUNTRY_REMARK = phrase('Please choose the actual country your business serves, so we can give you the most accurate data.')

/** Share of voice compares you with up to this many named businesses. */
export const MAX_COMPETITORS = 4

const looksLikeSite = (s: string) => /^(https?:\/\/)?(www\.)?([a-z0-9-]+\.)+[a-z]{2,}(\/.*)?$/i.test(s)

/**
 * True when a competitor was given as a website address ("shop.com", "https://www.shop.com/about") and not as a
 * name ("Olive Young"). The survey asks for the address: only a website can be compared on Google (see rivalGap.ts).
 * A name still counts for share of voice in the AI answers.
 */
export const isWebsiteAddress = (raw: string) => looksLikeSite(raw.trim())

/** One competitor as typed: trims it and turns a pasted web address into just the domain. */
export function cleanCompetitor(raw: string): string {
  const s = raw.trim().replace(/\s+/g, ' ')
  if (!looksLikeSite(s)) return s
  return s.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/.*$/, '').toLowerCase()
}

/** Removes blanks and repeats (ignoring case) and keeps the first MAX_COMPETITORS. */
export function cleanCompetitors(list: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of list) {
    const name = cleanCompetitor(raw)
    const key = name.toLowerCase()
    if (!name || seen.has(key)) continue
    seen.add(key)
    out.push(name)
  }
  return out.slice(0, MAX_COMPETITORS)
}
