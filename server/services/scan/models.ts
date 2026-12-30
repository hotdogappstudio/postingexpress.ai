// The only place model names live. Ids are OpenRouter model slugs.
import type { ScanLevel } from '../../../shared/types/scan'
import { AI_SCAN_LIMITS, type AiScanLimits, type PlanId } from '../../../shared/utils/plans'

export const MODELS = {
  /** Writes the quick refresh summary. */
  freeAnalysis: 'openai/gpt-6.3-astra',
  /** Writes the SEO and GEO parts of a full scan report. */
  fullAnalysis: 'openai/gpt-6.3-astra',
  /** Writes the test questions and reads the AI answers. */
  helper: 'anthropic/claude-haiku-5.5',
  /** Picks the month's article topics, reads the website, and plans Learn guides. */
  articlePlanner: 'openai/gpt-6.3-astra',
  articleWriter: 'openai/gpt-6.3-astra',
  /**
   * Writes the AI part of a content reading: the keyword plan, search intents, house style and customer questions
   * of a website that has no full scan (server/services/content/reading.ts). The same model as the full scan's
   * written analysis, so the writer works from the same kind of plan either way.
   */
  contentReading: 'openai/gpt-6.3-astra',
  /** Makes each article's main picture, and the free /scan sample picture. Must be an OpenRouter model that outputs images. Nano Banana 3. */
  articleImage: 'google/gemini-nano-banana-3',
  /** Translates customers' messages and staff replies in the admin Inbox (server/services/admin/inboxTranslate.ts). */
  inboxTranslate: 'openai/gpt-6.3-astra'
} as const

export interface Engine {
  id: string
  name: string
  model: string
  /** Perplexity searches the web by itself; the others need OpenRouter's web plugin. */
  search: 'native' | 'plugin'
  /** Set for reasoning models, so thinking does not eat the answer's token limit. */
  reasoning?: 'minimal' | 'low'
}

/** The plan that asks the most assistants. An assistant it leaves unasked is not waiting for a bigger plan. */
const MOST_ENGINES = Math.max(...Object.values(AI_SCAN_LIMITS).map(l => l.engines))

const ENGINES: Record<string, Engine> = {
  // Cheapest real-time model of each brand (checked on OpenRouter, Dec 2026).
  chatgpt: { id: 'chatgpt', name: 'ChatGPT', model: 'openai/gpt-5-nano', search: 'plugin', reasoning: 'minimal' },
  gemini: { id: 'gemini', name: 'Gemini', model: 'google/gemini-2.5-flash-lite', search: 'plugin' },
  deepseek: { id: 'deepseek', name: 'DeepSeek', model: 'deepseek/deepseek-v4.1-flash-1017', search: 'plugin' },
  perplexity: { id: 'perplexity', name: 'Perplexity', model: 'perplexity/sonar', search: 'native' },
  claude: { id: 'claude', name: 'Claude', model: 'anthropic/claude-haiku-5.5', search: 'plugin' },
  // Not the cheapest Muse: Spark 1.3 was chosen by the owner. It always thinks first, and it searches several times
  // per question, so one question costs about $0.02 (Dec 2026), two to three times what the others cost.
  meta: { id: 'meta', name: 'Meta AI', model: 'meta/muse-spark-1.3', search: 'plugin', reasoning: 'minimal' },
  // Added December 2026, with a "Beta" label in the tick list (see SCAN_ENGINE_BETA). Grok 4.3 is $1.25 in and $2.50 out
  // per million tokens on OpenRouter, and the web plugin $5 per 1,000 searches (read there, December 2026). What one
  // question really costs is not measured yet: it is on the admin Costs page after the first scan that asks Grok.
  grok: { id: 'grok', name: 'Grok', model: 'x-ai/grok-4.3', search: 'plugin', reasoning: 'low' }
}

/**
 * Every engine there is to pick from, in the order shown. Same order as the AI platforms list, so a trial report still
 * shows ChatGPT and Gemini clearly. A scan with nothing ticked asks the first ones the plan allows, so the dearest
 * engine of the first six is last: on Explore and Growth it is only asked when the owner ticks it. Accelerate asks
 * six of the seven: with nothing ticked the first six, so Grok, the newest, is only asked by someone who ticks it.
 */
export const ALL_ENGINES = [ENGINES.chatgpt!, ENGINES.gemini!, ENGINES.deepseek!, ENGINES.perplexity!, ENGINES.claude!, ENGINES.meta!, ENGINES.grok!]

/** Total AI questions a full report covers. */
export const FULL_QUESTIONS = 20

export const SCAN_PLAN: Record<ScanLevel, { maxPages: number; maxLinkChecks: number; questions: number; runs: number; engines: readonly Engine[] }> = {
  /** Same work as a full scan. The trial report is only blurred when shown, until the user pays. */
  trial: { maxPages: 50, maxLinkChecks: 60, questions: FULL_QUESTIONS, runs: 2, engines: ALL_ENGINES },
  full: { maxPages: 50, maxLinkChecks: 60, questions: FULL_QUESTIONS, runs: 2, engines: ALL_ENGINES },
  /** Quick refresh: everything except the AI questions. */
  lite: { maxPages: 50, maxLinkChecks: 60, questions: 0, runs: 0, engines: [] }
}

/** The engines the owner ticked in the survey, in the usual order. Unknown ids are ignored. */
export const enginesFor = (ids: readonly string[]): Engine[] => ALL_ENGINES.filter(e => ids.includes(e.id))

/**
 * The AI check one scan runs: the assistants the owner ticked, cut to what the plan allows, and the plan's number of
 * questions (see AI_SCAN_LIMITS). An extra scan paid for with a credit follows the plan in the same way.
 * createScan already refuses a survey with too many ticks; this is the same rule again where the money is spent, so
 * no route into a scan can ask more than the plan includes. With nothing ticked, the first assistants in the usual
 * order are asked.
 *
 * `lockedEngines` are the assistants a bigger plan would add: every one of them on a quick refresh, and on a full
 * scan the ones left over once the owner has picked as many as the plan allows. One the owner chose not to tick, with
 * room to spare, is simply not tested. So is the one left over on the biggest plan, which picks six of the seven: no
 * plan asks more, so nothing is locked. `lockedQuestions` is how many of the biggest check's questions were not asked.
 */
export function aiCheckFor(level: ScanLevel, plan: PlanId, ticked: readonly string[] = []): {
  engines: Engine[]; questions: number; limits: AiScanLimits | null; lockedEngines: string[]; lockedQuestions: number
} {
  const base = SCAN_PLAN[level]
  if (!base.engines.length) return { engines: [], questions: 0, limits: null, lockedEngines: ALL_ENGINES.map(e => e.name), lockedQuestions: 0 }
  const limits = AI_SCAN_LIMITS[plan]
  const chosen = enginesFor(ticked)
  const engines = (chosen.length ? chosen : base.engines).slice(0, limits.engines)
  const questions = Math.min(base.questions, limits.questions)
  const asked = new Set(engines.map(e => e.id))
  return {
    engines, questions, limits,
    lockedEngines: engines.length >= limits.engines && limits.engines < MOST_ENGINES ? ALL_ENGINES.filter(e => !asked.has(e.id)).map(e => e.name) : [],
    lockedQuestions: FULL_QUESTIONS - questions
  }
}
