import type { ScanCriterion } from '../utils/criteria'
import type { GeoAnalysis, ScanFix, SeoAnalysis } from '../utils/analysisSchema'
import type { AiPlatform } from '../utils/aiPlatforms'
import type { CreditBalances, PlanExtra, PlanId } from '../utils/plans'
import type { UiLanguageCode } from '../utils/uiLanguages'

/** trial: the same analysis as full, run for a free trial and shown blurred until the user pays. full: paid plan. lite: quick refresh with no AI questions. */
export type ScanLevel = 'trial' | 'full' | 'lite'
export type ScanStatus = 'queued' | 'running' | 'done' | 'failed'

/** What the owner tells us before a full scan: which AI assistants to ask, and which businesses they see as direct competitors. */
export interface ScanSurvey {
  /** Ids of the assistants to ask (see SCAN_ENGINES), at most as many as the plan allows (see AI_SCAN_LIMITS). Empty means the first ones the plan allows. */
  engines: string[]
  /** Shops, services or websites the owner sees as direct competitors. Can be empty. */
  competitors: string[]
  /** Where the business is based, e.g. `Mong Kok, Hong Kong`. Missing in older reports. */
  location?: string
  /** Where the business serves customers, e.g. `Hong Kong`. The AI questions are written for this place. Missing in older reports. */
  serviceArea?: string
  /** The country the business serves, chosen by the owner from the list (ISO code, e.g. `HK`). Missing in older reports. */
  country?: string
  /** The city or area, when the owner gave one. */
  city?: string
  /**
   * Dashboard language for the written report body. Set by the server when the scan starts (not chosen in the form).
   * Missing in older scans: those were written in English.
   */
  reportLanguage?: UiLanguageCode
}
export type CheckStatus = 'good' | 'fair' | 'poor'

export interface CheckResult extends ScanCriterion {
  score: number
  status: CheckStatus
  detail: string
  /** The data for this check couldn't be collected, so it's left out of the score. */
  unmeasured?: boolean
}

export interface ScanScores {
  seo: number
  geo: number
  issues: number
  pagesCrawled: number
  /** The AI assistants were asked, so `geo` includes how often they recommend the site. Missing on older scans; see aiMeasured(). */
  aiMeasured?: boolean
  /** The rules the scores were worked out by (see SCORE_RULES). Missing on scans made before the rules had a number: those are rules 1. */
  rules?: number
}

/** Updated while the scan runs, for the progress screen. */
export interface ScanLive {
  pages: { path: string; status: number }[]
  pagesCount: number
  engines: number
  homepage?: { title: boolean; h1: boolean; imagesOk: boolean; schema: boolean; faq: boolean }
}

export interface SiteFacts {
  https: boolean
  httpToHttps: boolean
  robotsTxt: boolean
  aiBots: { bot: string; allowed: boolean }[]
  sitemap: { found: boolean; urls: number }
  llmsTxt: boolean
  brokenLinks: { from: string; to: string; status: number }[]
  checkedLinks: number
  lang: string | null
  /** What the website was built with, e.g. "Shopify". Missing in reports made before it was detected. */
  platform?: string | null
  /** `confirmed`: the owner chose the country. Otherwise it was guessed from the website's address and language. */
  market: { country: string; language: string; confirmed?: boolean }
}

export interface PerformanceResult {
  url: string
  strategy: 'mobile' | 'desktop'
  performance: number | null
  accessibility: number | null
  bestPractices: number | null
  seo: number | null
  lcpMs: number | null
  cls: number | null
  tbtMs: number | null
  fcpMs: number | null
  speedIndexMs: number | null
  opportunities: { title: string; savingsMs: number }[]
}

export interface KeywordRow {
  keyword: string
  volume: number | null
  difficulty: number | null
  intent: string | null
  rank: number | null
  url: string | null
}

export interface KeywordData {
  available: boolean
  reason?: string
  ranked: KeywordRow[]
  ideas: KeywordRow[]
  /** The most ranked keywords this scan asked for (see KEYWORD_LIMITS). Missing in reports made before the plans had limits. */
  rankedLimit?: number
}

export interface BacklinkData {
  available: boolean
  reason?: string
  backlinks: number | null
  referringDomains: number | null
  rank: number | null
  brokenBacklinks: number | null
  nofollowShare: number | null
  anchors: { anchor: string; backlinks: number }[]
  topDomains: { domain: string; backlinks: number; rank: number | null }[]
}

/** One keyword a rival website is found for on Google, while the scanned website is not. */
export interface RivalGapRow {
  keyword: string
  volume: number | null
  intent: string | null
  /** The rival website that is found for it. When several are, the one placed best. */
  rival: string
  /** Where that rival stands on Google for it (1 = first). */
  rank: number
  /** The rival's page Google shows. */
  url: string | null
}

/**
 * Competitor gap: the keywords the owner's rivals are found for on Google and the website is not (see
 * shared/utils/rivalGap.ts). The rivals are the competitors named in the survey before a full scan.
 */
export interface RivalGapData {
  /** False when the keyword provider could not be asked: `reason` says why (for staff) and `rows` is empty. */
  available: boolean
  reason?: string
  /** The rival websites that were compared. */
  rivals: string[]
  /** Named competitors that could not be compared: a name without a website address, or an address the provider could not look up. */
  skipped: string[]
  /** The most searched first. */
  rows: RivalGapRow[]
  /** When it was measured. A quick refresh does not measure again: it keeps the list of the website's last scan. */
  measuredAt: string
}

export interface EngineVisibility {
  id: string
  name: string
  model: string
  answers: number
  mentionRate: number
  citationRate: number
  avgPosition: number | null
  sentiment: { positive: number; neutral: number; negative: number }
}

export interface VisibilityResult {
  brand: string
  runsPerQuestion: number
  questions: { text: string; intent: string; branded: boolean; mentionRate: number }[]
  engines: EngineVisibility[]
  mentionRate: number
  citationRate: number
  shareOfVoice: number
  appearances: number
  totalAnswers: number
  sentiment: { positive: number; neutral: number; negative: number }
  /**
   * The owner's named competitors come first (`chosen`, even with 0 mentions), then other businesses the AI recommended.
   * Reports made before the survey have no `chosen` ones.
   */
  competitors: { name: string; mentions: number; chosen?: boolean }[]
}

// ---------- How AI reads the landing pages (see server/services/scan/rag.ts) ----------

/**
 * Why a passage is hard for an AI assistant to use by itself:
 * - context: it does not name the business, nor what its own heading is about ("we", "it").
 * - opening: its first sentence does not say what it is about.
 * - fact: it holds no number, price or place.
 * - short / long: under RAG_WORDS.min words, or over RAG_WORDS.max.
 * - heading: it has no heading, or one that says nothing ("Welcome").
 */
export type RagIssue = 'context' | 'opening' | 'fact' | 'short' | 'long' | 'heading'

/** One passage of a landing page: the text under one heading. */
export interface RagPassage {
  /** The heading it sits under. Empty when it has none. */
  heading: string
  /** The start of its text. */
  text: string
  words: number
  issues: RagIssue[]
  /** The same passage written so that it stands alone, in the page's own language. Only on a scan whose questions were matched. */
  rewrite?: string
}

/** Why a page was read: the homepage, a page an AI assistant linked to, a page that ranks on Google, or one the homepage links to. */
export type RagPageReason = 'home' | 'cited' | 'ranked' | 'linked'

export interface RagPage {
  url: string
  path: string
  reason: RagPageReason
  /** 0 to 100, from fixed rules only, so the same page always gets the same number. */
  rating: number
  /** Words of content in the page's raw HTML, which is what an AI crawler gets. */
  words: number
  /** How many passages the page was cut into, and how many of them have each issue. */
  passages: number
  issues: Partial<Record<RagIssue, number>>
  /** The weakest passages, the weakest first. */
  weak: RagPassage[]
}

/** One of the scan's customer questions, held against the passages. */
export interface RagQuestion {
  text: string
  /** A passage answers it by itself, one is on the topic but leaves out what was asked, or nothing on these pages answers it. */
  verdict: 'answers' | 'partly' | 'missing'
  /** The page and heading of the passage that answers best. Null when nothing does. */
  page: string | null
  heading: string | null
  /** One sentence on what the passage gives or what is missing, in the report's language. */
  reason: string
  /** An AI assistant linked to the website when it answered this question in this scan. */
  cited: boolean
  /** Filler row in a locked report: the real one stays on the server. */
  locked?: boolean
}

export interface RagDiagnosis {
  /** The average of the pages' ratings. It is not part of the SEO or GEO score. */
  rating: number
  pages: RagPage[]
  /** The passages were held against the questions. False when that could not run: then `questions` is empty and no passage has a rewrite. */
  matched: boolean
  questions: RagQuestion[]
}

export interface ScanReport {
  level: ScanLevel
  host: string
  brand: string
  /**
   * The account owner's dashboard language when this report was written (see profiles.ui_language). The AI analysis
   * and rule-based check details are in this language. Missing in reports made before reports followed the owner
   * language: treat those as English.
   */
  language?: UiLanguageCode
  facts: SiteFacts
  checks: { seo: CheckResult[]; geo: CheckResult[] }
  performance: PerformanceResult[]
  keywords: KeywordData
  backlinks: BacklinkData
  /**
   * Competitor gap. Missing in reports made before it existed, on a plan without it (see PLAN_EXTRAS), and in a
   * quick refresh of a website whose last scan had none.
   */
  rivalGap?: RivalGapData
  visibility: VisibilityResult | null
  /**
   * How an AI assistant reads the landing pages, passage by passage. Only on a full scan. Missing in a quick refresh,
   * in reports made before it existed, and when no page could be read.
   */
  rag?: RagDiagnosis
  /** What the owner picked in the survey before this scan. Missing in reports made before it, or when the owner skipped it. */
  survey?: ScanSurvey
  analysis: {
    summary: string
    topFixes: ScanFix[]
    seo: SeoAnalysis | null
    geo: GeoAnalysis | null
  }
  platforms: AiPlatform[]
  /**
   * Assistants the plan left out of this report: all of them on a quick refresh, and on a full scan the ones left
   * over once the owner picked as many as the plan allows. One the owner chose not to tick is not listed here.
   */
  lockedEngines: string[]
  /** How many of the 20 questions of the biggest AI check were not asked in this report, because the plan asks fewer. */
  lockedQuestions: number
  /**
   * The plan this scan ran on and the size of its AI check (see AI_SCAN_LIMITS). Only on scans that asked the AI
   * assistants. Missing in reports made before the size followed the plan: those asked every assistant 20 questions.
   */
  aiLimits?: { plan: PlanId; engines: number; questions: number }
  /**
   * Parts this report does not have because of the plan (see PLAN_EXTRAS): the scan ran on a plan without them, or
   * the account reading it is on one now (see reportForPlan). Missing when nothing was left out.
   */
  notInPlan?: PlanExtra[]
  /** Parts that could not run this time, in plain words. */
  notices: string[]
}

export interface ScanPageSummary {
  url: string
  status: number | null
  depth: number | null
  title: string | null
  /** Missing in responses from before it was sent. */
  description?: string | null
  h1: number
  words: number
  imagesMissingAlt: number
  internalLinks: number
}

export interface ScanMention {
  engine: string
  question: string
  run: number
  mentioned: boolean
  cited: boolean
  position: number | null
  sentiment: 'positive' | 'neutral' | 'negative' | null
  citedUrls: string[]
  competitors: string[]
  /** Filler row in a locked report: the real answer stays on the server. */
  locked?: boolean
}

export interface ScanView {
  id: string
  domain: string
  level: ScanLevel
  /**
   * The viewer has not paid yet, so about 70% of every section holds filler text instead of the real
   * content (see shared/utils/lock.ts). It turns false as soon as the account is on a paid plan.
   */
  locked: boolean
  status: ScanStatus
  /** Waiting in line because too many full scans are running (1 = next). Null when it is not waiting. */
  queuePosition: number | null
  progress: number
  stage: string | null
  live: ScanLive | null
  scores: ScanScores | null
  report: ScanReport | null
  error: string | null
  createdAt: string
  finishedAt: string | null
  pages?: ScanPageSummary[]
  mentions?: ScanMention[]
}

export interface ScanUsage {
  /** The account may run scans (trial or paid). */
  allowed: boolean
    /** True during the free trial. The trial has its own scan allowance, and reports stay locked until the first payment. */
    prescan: boolean
    /** The full scan allowance: the trial's 1 full scan, or the paid plan's monthly full scans. */
    main: { level: 'full'; used: number; limit: number } | null
  lite: { used: number; limit: number } | null
  /** When the next scan slot frees up, if one of the allowances is used up. */
  resetsAt: string | null
  /** Extra credits bought on top of the plan. A full scan uses one only after the plan's own allowance is used up. */
  credits: CreditBalances
  /** This account may buy credits: a paid plan of the ones sold before the modules (not a trial, not an account sold in modules). */
  canBuyCredits: boolean
  /** This account may spend the credits it holds: any paid account. One sold in modules buys no more, but spends the ones it has. */
  canSpendCredits: boolean
  /**
   * The website whose full scan we gave back because a fault of ours spoiled its report, while it has not been run
   * again. The scan does not use up the allowance, and the dashboard says sorry and offers it again. Otherwise null.
   */
  givenBack: string | null
}

/** A fix from the fix pack that someone ticked as done. */
export interface FixStatus {
  key: string
  doneAt: string
}

/** Whether someone agreed to the warning above a website's code fixes, in the wording shown today (see CODE_WARNING). */
export interface CodeConsent {
  agreed: boolean
  agreedAt: string | null
}

export interface ScanListItem {
  id: string
  domain: string
  level: ScanLevel
  status: ScanStatus
  scores: ScanScores | null
  createdAt: string
}
