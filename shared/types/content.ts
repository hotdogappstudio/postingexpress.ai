import type { SeoAnalysis } from '../utils/analysisSchema'
import type { ReadingStatus } from '../utils/contentReading'

export type ArticleStatus = 'planned' | 'writing' | 'draft' | 'publishing' | 'published' | 'failed'
export type BlogPlatform = 'wordpress' | 'shopify' | 'wix' | 'shopline' | 'cafe24'

export interface Article {
  id: string
  domain: string
  /** YYYY-MM-DD */
  plannedFor: string
  topic: string
  keyword: string | null
  language: string
  tone: string
  source: 'autopilot' | 'manual'
  /** Why the planner picked this topic. */
  reason: string | null
  status: ArticleStatus
  title: string | null
  metaDescription: string | null
  imageUrl: string | null
  imageAlt: string | null
  slug: string | null
  /** Keywords picked for this article; the first is the main one. */
  keywords: string[]
  createdAt: string
  /** Set when the article is served in the website's public embed feed. */
  embedPublishedAt: string | null
  /** Every picture made for this article, oldest first. `imageUrl` is the one in use. */
  imageOptions: string[]
  error: string | null
  publishedUrl: string | null
  publishedAt: string | null
  updatedAt: string
  /** How many more times the text can be written (see ARTICLE_WRITE_LIMIT): 1 until it is written, 0 after. */
  writesLeft: number
  /**
   * Writing it now takes one of the articles the plan writes this month (the `article_write` allowance). False once
   * it is written, and for an article paid for with an extra credit or the free trial.
   */
  takesAllowance: boolean
  /** Only when one article is loaded on its own. */
  html?: string | null
}

export interface BlogConnection {
  platform: BlogPlatform
  /** The blog's address, e.g. https://shop.com */
  siteUrl: string
  accountName: string | null
  createdAt: string
  /** The page that lists the blog's posts, e.g. https://shop.com/blogs/news. Null when we do not know it. */
  blogUrl: string | null
  /** What the platform calls this blog, e.g. "News". */
  blogName: string | null
  /** The platform's own screen for editing the website's menus. */
  menusUrl: string | null
  /**
   * Cafe24 only. Something the person still has to do before articles can be published:
   * `board`: choose the board the articles go in. `reconnect`: Cafe24 stopped accepting the connection, approve it again.
   */
  needs?: 'board' | 'reconnect'
}

/** A board of a Cafe24 shop that articles can go in. */
export interface Cafe24Board { no: number; name: string }

/** What the business sells, read by AI from its website. */
export interface BusinessProfile {
  summary: string
  businessType: string
  offerings: { name: string; kind: 'product' | 'service' | 'category'; detail: string }[]
  audience: string
  sellingPoints: string[]
  suggestedCoreProduct: string
  /** Missing in profiles read before Brand DNA existed. */
  voice?: string
  serviceArea?: string
  themes?: string[]
  language?: string
  /** What the profile was read from. */
  source: { pages: number; products: number }
}

/** What the owner wants the AI to write about. */
export interface ContentBrief {
  coreProduct: string
  focus: string
  audience: string
  avoid: string
  /** Language articles are written in by default, e.g. `Traditional Chinese`. */
  language: string
  /** Brand voice and tone, in the owner's words. */
  voice: string
  serviceArea: string
  /** Key themes the articles keep coming back to. */
  themes: string[]
  /** Make a cover picture with each article. */
  createImages: boolean
}

/**
 * What the owner told us about the business: where it is (asked when the website is added), and who it competes with
 * and which AI assistants to ask (both asked before a full scan).
 */
export interface BusinessInfo {
  /** Where the business is based, e.g. `Mong Kok, Hong Kong`. */
  location: string
  /** Where it serves customers, e.g. `Hong Kong & Macau`. The same as `location` when the owner left it blank. */
  serviceArea: string
  /** Direct competitors or similar shops. */
  competitors: string[]
  /** The country the business serves, chosen by the owner (ISO code). Blank until they have been asked. */
  country: string
  /** The city or area, when the owner gave one. */
  city: string
  /**
   * The AI assistants ticked for the website's last full scan (ids, see SCAN_ENGINES). The survey opens with them
   * ticked, on any device. Empty until a full scan was started with the survey.
   */
  engines: string[]
}

export interface ContentSetup {
  profile: BusinessProfile | null
  profiledAt: string | null
  brief: ContentBrief | null
  briefUpdatedAt: string | null
  /** Suggested language for Brand DNA and the manual writer when the website has no saved choice. */
  defaultLanguage?: string
  /** From adding the website and the full-scan survey. Null until the owner has answered either. */
  business: BusinessInfo | null
  /** Where the website's content reading stands (see ContentReadingState). Only on what the Brand DNA page loads. */
  reading?: ContentReadingState | null
}

/**
 * What the article writer, the topic ideas and the keyword picker read of a website's written analysis: the same
 * shape as a scan report's `analysis.seo` and `analysis.geo`, with only the parts they use. A full scan's report has
 * all of it; a content reading writes nothing else (see shared/utils/contentReading.ts).
 */
export interface WritingAnalysis {
  seo: {
    keywords: SeoAnalysis['keywords']
    contentIntent: SeoAnalysis['contentIntent']
    contentGuidelines: { tone: string; structure: string[]; mustInclude: string[] }
  } | null
  geo: { faqs: { question: string }[]; localKeywords: { keyword: string }[] } | null
}

/** One page of a content reading: what the writer links to, and what Brand DNA is read from. */
export interface ReadingPage {
  url: string
  title: string | null
  description: string | null
  headings: { level: number; text: string }[]
  text: string
}

/**
 * Where a website's content reading stands. A website that only AI Content works on has no full scan: it is read
 * for the writer instead (the pages, the keyword numbers, a keyword plan), by itself, the first time its Content
 * pages are opened. Null on every answer for a website that works from its full scans.
 */
export interface ContentReadingState {
  /**
   * `reading`: the first reading is running, or about to start. `ready`: there is a reading to work from.
   * `failed`: the first reading did not end well, and "Try again" (POST /api/content/reading) starts it once more.
   */
  status: ReadingStatus
  /** What to show for it, in the reader's language: that we are reading the website, or why it failed. Null when ready. */
  message: string | null
  /** "Try again" will be accepted. */
  canRetry: boolean
  /** When the run that is going on, or the last one, started. */
  startedAt: string | null
  /** When the keyword plan and writing guide were last written. Null until the first reading is done. */
  readAt: string | null
}

export interface TopicIdea {
  topic: string
  keyword: string
  language: string
  reason: string
}

/** The calendar for one website and one month. */
/** The account's AI article balance, for Plan & billing. Not tied to one website. */
export interface ArticleUsage {
  /** The paid plan includes articles. False during a trial or without a plan. */
  paid: boolean
  /** Articles the plan includes each calendar month, shared by all the account's websites. */
  quota: number
  /** Plan articles written this month, plus the ones on this month's calendar that still wait to be written. */
  used: number
  /** When the plan's monthly articles start again (the first day of next month), YYYY-MM-DD. */
  renewsOn: string
  /** Extra article credits bought on top of the plan. They carry over. */
  creditsLeft: number
  /** Articles on any calendar in the next 30 days, however they were paid for. */
  scheduled: number
  /** This account may buy credits: a paid plan of the ones sold before the modules (not a trial, not an account sold in modules). */
  canBuyCredits: boolean
  /** This account may spend the credits it holds: any paid account. One sold in modules buys no more, but spends the ones it has. */
  canSpendCredits: boolean
}

/**
 * The days a website's planned articles go on (see articleDates in shared/utils/articleShare.ts).
 * - weekdays: one on each chosen day of the week. 1 is Monday, 7 is Sunday.
 * - interval: one every `every` days.
 * - daily: one a day; the owner then drags them where they want them.
 */
export type ArticleSchedule =
  | { type: 'weekdays'; days: number[] }
  | { type: 'interval'; every: number }
  | { type: 'daily' }

/** The schedule picker's form: what is ticked and typed for each of the three choices (see scheduleForm). */
export interface ScheduleForm { type: ArticleSchedule['type']; days: number[]; every: number }

/**
 * Where "Add to calendar" in the keyword picker can still put topics for one website: the coming months, and how
 * many more articles each of them takes (see keywordDates).
 */
export interface ArticleRoom {
  /** The first day a topic may go on: today for the person who asked. */
  from: string
  /** The last day a topic may go on (KEYWORD_PLAN_DAYS later). */
  to: string
  /** Every month from `from` to `to`, earliest first. */
  months: {
    /** YYYY-MM */
    month: string
    /** How many more articles this website takes in the month (see monthRoom). */
    room: number
    /** This website's number of plan articles a month. */
    number: number
    /** How many of them it already has in this month. */
    taken: number
  }[]
  /** The days from `from` to `to` that already have an article of this website. */
  busy: string[]
  /** The date of this website's latest article before `from`. "Every N days" carries on from it. */
  last: string | null
  /** The schedule saved for this website. Null: none chosen yet. */
  schedule: ArticleSchedule | null
}

/** One website's part of the articles the plan includes each month (see articleShares). */
export interface ArticleShare {
  /** Articles a month the owner chose for this website. Null: not chosen yet. */
  chosen: number | null
  /** This website's number for the month: the chosen one, or its equal part of what no website has chosen. */
  effective: number
  /**
   * How many of them this website has in this month: its plan articles written in the month, plus the ones on the
   * month's calendar that still wait to be written. The same rule as `ArticleMonth.used`, for one website.
   */
  taken: number
  /** What the plan leaves for the account's other websites: the plan's articles minus `effective`. */
  others: number
  /** Of `others`, how many the other websites have chosen for themselves. */
  assignedToOthers: number
  /** Of `others`, how many no website has chosen. This website can have up to `effective + unassigned`. */
  unassigned: number
  /** The days this website's planned articles go on. Null: spread evenly over what is left of the month. */
  schedule: ArticleSchedule | null
  /** The date of this website's latest article before this month. "Every N days" carries on from it. */
  lastDate: string | null
}

export interface ArticleMonth {
  /** YYYY-MM */
  month: string
  articles: Article[]
  /** Articles the plan includes each month, across all the account's websites. */
  quota: number
  /**
   * How much of the month's plan articles is taken, across all the account's websites: the articles written in that
   * month (whatever their date on the calendar), plus the ones on that month's calendar that still wait to be written.
   * Extra-credit articles are not counted.
   */
  used: number
  /** Extra article credits bought on top of the plan. One is spent when an article is added to a month that is already full. */
  creditsLeft: number
  /** This account may buy credits: a paid plan of the ones sold before the modules (not a trial, not an account sold in modules). */
  canBuyCredits: boolean
  /** This account may spend the credits it holds: any paid account. One sold in modules buys no more, but spends the ones it has. */
  canSpendCredits: boolean
  /** Articles are part of paid plans; `reason` says why not, in plain words. */
  canWrite: boolean
  reason: string | null
  /** The website has a full analysis to pick relevant topics from: a full scan's, or a content reading's. */
  hasAnalysis: boolean
  /** Where the website's content reading stands. Null for a website that works from its full scans. */
  reading: ContentReadingState | null
  connection: BlogConnection | null
  /**
   * Set only during the free trial: how many of its articles are taken (`articlesUsed` of `articleLimit`), the
   * pictures each of them can have, and the topic-idea requests that are left.
   */
  trial: { articlesUsed: number; articleLimit: number; imageLimit: number; ideasLeft: number } | null
  /** This website's part of the plan's monthly articles. Null without a paid plan. */
  share: ArticleShare | null
}

/** One keyword in the picker: merged from the website's ranked keywords, the AI keyword plan and the ones the owner typed in. */
export interface ContentKeyword {
  keyword: string
  volume: number | null
  /** 0-100 when measured. */
  difficulty: number | null
  level: 'easy' | 'medium' | 'hard' | null
  intent: string | null
  rank: number | null
  language: string | null
  landingPage: string | null
  /** `custom`: typed in by the owner, so it has no measurements. */
  source: 'ranked' | 'plan' | 'custom'
  /** An article already targets this keyword. */
  used: boolean
}

export interface ContentKeywordList {
  available: boolean
  keywords: ContentKeyword[]
  dismissed: string[]
  /** Where the website's content reading stands. Null for a website that works from its full scans. */
  reading: ContentReadingState | null
}

/** The public embed of a website's published articles. */
export interface EmbedInfo {
  token: string
  feedUrl: string
  jsonUrl: string
  scriptUrl: string
  snippet: string
}

export type ScoreStatus = 'great' | 'good' | 'poor'

export interface ScoreCheck {
  id: string
  label: string
  points: number
  max: number
  ok: boolean
  /** What to do about it, shown when the check is not met. */
  tip: string
}

export interface ScoreGroup {
  id: 'keyword' | 'words' | 'readability' | 'headings' | 'meta' | 'title' | 'image' | 'links' | 'geo'
  label: string
  points: number
  max: number
  status: ScoreStatus
  /** Short value shown next to the label, e.g. 2,080 or 153 chars. */
  value: string
  checks: ScoreCheck[]
}

export interface ArticleScore {
  score: number
  summary: string
  groups: ScoreGroup[]
  wordCount: number
}

