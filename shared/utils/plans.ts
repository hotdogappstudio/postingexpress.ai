import { fillPhrase, phrase, type Say } from './phrases'
import { listInWords } from './wordList'

export const PLANS = {
  starter: { name: 'Explore', tagline: phrase('For solo founders and local shops getting started.'), siteLimit: 1, seatLimit: 1, articlesPerMonth: 4, monthly: 49, yearly: 39 },
  growth: { name: 'Growth', tagline: phrase('Our most popular plan for growing online stores & brands.'), siteLimit: 2, seatLimit: 3, articlesPerMonth: 12, monthly: 99, yearly: 79 },
  agency: { name: 'Accelerate', tagline: phrase('For multi-brand owners and boutique agencies.'), siteLimit: 5, seatLimit: 6, articlesPerMonth: 40, monthly: 249, yearly: 199 }
} as const

export type PlanId = keyof typeof PLANS
export type PlanStatus = 'free' | 'trialing' | 'active' | 'past_due' | 'canceled'
export type BillingCycle = 'monthly' | 'yearly'
/**
 * The cycle every plan picker opens on: the home page, /pricing, the sign-up box and "Choose a plan" in the dashboard.
 * So the price a visitor reads first ($39 a month for Explore) is the same on every page. Monthly is one click away.
 */
export const DEFAULT_BILLING_CYCLE: BillingCycle = 'yearly'
/** A plan's price per month on a cycle: the number the plan cards show. A yearly plan is charged 12 of these at once. */
export const planMonthlyPrice = (plan: PlanId, cycle: BillingCycle) => cycle === 'yearly' ? PLANS[plan].yearly : PLANS[plan].monthly

/**
 * What the account may use right now.
 * full: trial or paid plan. grace: payment failed, 3 days left. free: never subscribed. expired: lapsed.
 */
export type Access = 'full' | 'grace' | 'free' | 'expired'

export const isPlanId = (v: unknown): v is PlanId => typeof v === 'string' && v in PLANS

/** A move to a plan that costs more on the same billing cycle. With Stripe the difference is charged at once. */
export const isUpgrade = (from: unknown, to: PlanId, cycle: BillingCycle) => !isPlanId(from) || planMonthlyPrice(to, cycle) > planMonthlyPrice(from, cycle)

/**
 * A move to a smaller plan on the same billing cycle waits for the renewal. The customer has paid for the bigger plan
 * until then, so they keep it, and on the renewal day the smaller plan starts and its price is charged. Nothing is
 * refunded and nothing is charged before that day.
 *
 * Everything else starts at once: a bigger plan, a move between monthly and yearly, and any change during a free
 * trial, when nothing was paid yet (see changePlan in server/services/billing).
 */
export const planChangeWaits = (status: unknown, from: unknown, fromCycle: unknown, to: PlanId, cycle: BillingCycle) =>
  status === 'active' && isPlanId(from) && from !== to && fromCycle === cycle && !isUpgrade(from, to, cycle)

/**
 * What a plan change did: the new plan started at once ('now'), it waits for the renewal ('renewal'), or the account
 * asked for the plan it is on while a smaller one was waiting, which drops that change ('kept').
 */
export type PlanChange = 'now' | 'renewal' | 'kept'

/** What a `subscriptions` row says about a smaller plan that waits for the renewal. */
export interface WaitingPlanRow {
  plan?: unknown; status?: unknown; billing_cycle?: unknown; cancel_at_period_end?: unknown
  /** The smaller plan, and the day it starts (the end of the period it was asked in). */
  pending_plan?: unknown; pending_from?: unknown
}

/** The smaller plan written on an account to start at its renewal, or null. */
export const waitingPlan = (row: WaitingPlanRow | null | undefined): PlanId | null =>
  row && isPlanId(row.pending_plan) && typeof row.pending_from === 'string' ? row.pending_plan : null

/**
 * The same, for what a customer is shown and held to: only while the plan is running and not set to end. (A plan that
 * ends at the period end never reaches the renewal, so nothing is coming.)
 */
export const comingPlan = (row: WaitingPlanRow | null | undefined): PlanId | null =>
  row && row.status === 'active' && row.cancel_at_period_end !== true ? waitingPlan(row) : null

/**
 * With Stripe, the price of a waiting plan is put on the subscription at once, so that the renewal charges it, while
 * our own row keeps the plan that was paid for. This says whether that is still right when Stripe's subscription is
 * copied onto our row: Stripe bills the waiting plan on the same cycle, the plan is running, and the period the change
 * was asked in has not ended. Once the renewal has come (Stripe's period end has moved on, or the day has passed),
 * or Stripe bills anything else, the answer is no and what Stripe bills is the account's plan.
 */
export function waitingPlanHolds(
  row: WaitingPlanRow | null | undefined,
  billed: { plan: PlanId; cycle: BillingCycle; status: PlanStatus; periodEnd: string },
  now = Date.now()
): boolean {
  const waiting = waitingPlan(row)
  if (!row || !waiting || !isPlanId(row.plan)) return false
  const from = new Date(row.pending_from as string).getTime()
  return billed.status === 'active' && billed.plan === waiting && billed.cycle === row.billing_cycle
    && new Date(billed.periodEnd).getTime() <= from && now < from
}

/** The most articles any plan includes in a month. Nothing ever asks the AI for more topics than this in one go. */
export const MAX_PLAN_ARTICLES = Math.max(...Object.values(PLANS).map(p => p.articlesPerMonth))

/**
 * How many plan articles Autopilot may plan and write by itself in one month: what the plan includes, never more.
 * `allowance` is what the account may use (a testing account with no limits has a huge one, see unlimited.ts).
 * That lift is for things a person starts by hand. Work that starts by itself, every hour, stays inside the plan,
 * so it can never run up AI cost nobody asked for.
 */
export const autopilotArticles = (plan: PlanId, allowance: number) => Math.max(0, Math.min(allowance, PLANS[plan].articlesPerMonth))
export const hasFullAccess = (access: Access | undefined) => access === 'full' || access === 'grace'

/**
 * Scan allowance per rolling 30 days. All AI and data cost (OpenRouter + DataForSEO) should stay within 50% of
 * what the customer pays (COST_SHARE in shared/utils/costs.ts; 25% until the module plans of 29 December 2026). On the
 * plans sold before the modules that is, at the yearly price, Explore $19.50, Growth $39.50, Accelerate $99.50
 * a month. What a full scan costs depends on how big the plan's AI check is (see AI_SCAN_LIMITS). Measured in December
 * 2026: about $2.30 when 5 assistants answer 20 questions (three such scans cost $1.86, $2.23 and $2.91; none of them
 * asked Meta AI, which costs more per question, see AI_SCAN_LIMITS). About
 * $0.35 of that is the same at every size (keyword and backlink data, the written analysis), so the smaller checks come
 * to about $0.45 on Explore and $0.90 on Growth. Accelerate asks all six, Meta AI too, which comes to about $3.30
 * (see AI_SCAN_LIMITS). Since the written report and the quick refresh summary moved to GPT-6.3 Astra, a full scan is
 * planned at about $0.60 more ($1.05, $1.50 and $3.90) and a quick refresh at about $0.28.
 * Since 26 December 2026 a full scan also looks at up to 12 pictures to write their descriptions
 * (server/services/scan/imageAlt.ts): about $0.00015 a picture, so well under one cent a scan (measured once, 9 pictures).
 * Every scan stops spending at its ceiling (see scanCostCeiling). The real numbers, call by call, are on the admin
 * Costs page, which also checks every plan against the cost rule.
 *
 * A month with everything used (every scan, every article with all its pictures, every press of every button in
 * ACTION_LIMITS, see fullAllowanceCostUsd) comes to about $5.80 on Explore and $17.40 on Growth at the planned
 * costs. Both stay inside their budget at either price ($19.50 and $39.50 at the yearly one).
 *
 * Accelerate holds at both prices too. Its 12 full scans at about $3.90 are $46.80 and its 30 quick refreshes
 * $8.40; its 40 articles, written on GPT-6.3 Astra with up to 3 Nano Banana 3 pictures each, are about $12.00;
 * the buttons about $3.70; the Social tab's 40 sets of posts and 40 posts to X about $11.20. Together about $82,
 * inside the $124.50 a monthly Accelerate plan may cost and the $99.50 of a yearly one. (Until 29 December 2026
 * the articles were planned at $33.20, from guessed job costs, and the yearly price looked over.)
 * If all 12 scans hit their
 * $5.50 ceiling and all 30 refreshes their $1.00 ceiling, the scans alone would be $96. The test
 * (scripts/test-usage.mjs) and the admin Costs page say so too; nothing here hides it.
 */
export const SCAN_QUOTAS: Record<PlanId, { full: number; lite: number }> = {
  starter: { full: 1, lite: 4 },
  growth: { full: 3, lite: 12 },
  agency: { full: 12, lite: 30 }
}

/**
 * How many AI assistants there are to pick from (see SCAN_ENGINES in scanSurvey.ts). Seven since Grok was added
 * (December 2026). No plan asks all seven: the biggest picks six of them (see AI_SCAN_LIMITS).
 */
export const AI_ASSISTANTS = 7
/** How many there were before the AI check followed the plan. Reports from then carry no size (see `aiLimits`). */
export const AI_ASSISTANTS_BEFORE_LIMITS = 5

/**
 * How big the AI check of one full scan is, by plan: how many AI assistants the owner may pick, and how many customer
 * questions each of them is asked. Every question is asked twice (a third time when the two answers disagree) on every
 * plan, so a smaller plan gets fewer assistants and questions, not a less careful measurement.
 * An extra full scan bought as a credit is the size of the plan the account is on when it runs.
 * The server enforces this (createScan refuses more assistants, the scan itself never asks more), not the form.
 *
 * Accelerate asks 6 (it was 5 until the owner chose six, December 2026). Since Grok was added as the seventh to pick
 * from, those are six of the seven, so a scan costs about what it did: with nothing ticked it asks the same six as
 * before. What a question to Grok costs is not measured yet (see the note on its engine in scan/models.ts).
 * Meta AI, the sixth, costs
 * about $0.02 a question where the others average under $0.01 (5 test questions, December 2026), so asking it on top
 * of the other five adds about $1 to an Accelerate scan: about $3.30 instead of $2.30. With every allowance used that
 * is about $51 a month, which is about $1.50 over the $49.75 a yearly Accelerate plan may cost (a monthly one, at
 * $62.25, still covers it). The owner can untick Meta AI, or any other, in the scan survey; only the ticked ones are
 * asked. On the smaller plans Meta AI is picked in place of another assistant, which adds about $0.15 to an Explore
 * scan and $0.30 on Growth, and their months still cover that.
 */
export interface AiScanLimits { engines: number; questions: number }
export const AI_SCAN_LIMITS: Record<PlanId, AiScanLimits> = {
  starter: { engines: 1, questions: 5 },
  growth: { engines: 3, questions: 10 },
  agency: { engines: 6, questions: 20 }
}

/*
 * The sentences below take `say` as their last value: it puts a sentence into words. Left out, the sentence is in
 * English (the server, the admin area, the tests). A customer's page hands over tx() and the server sayFor(event),
 * so the reader gets it in their own language. That is why each one is a whole sentence, with a {name} where a
 * value goes, and why each English plural has a sentence of its own.
 */

/** "1 AI assistant", "up to 3 AI assistants", and "all 6 AI assistants" for a plan that asks every one. */
export const aiAssistantsText = (engines: number, say: Say = fillPhrase) =>
  engines === 1
    ? say(phrase('1 AI assistant'))
    : engines >= AI_ASSISTANTS
      ? say(phrase('all {count} AI assistants'), { count: AI_ASSISTANTS })
      : say(phrase('up to {count} AI assistants'), { count: engines })

/** "1 AI assistant, 5 questions", "up to 3 AI assistants, 10 questions each". */
export const aiCheckText = (limits: AiScanLimits, say: Say = fillPhrase) =>
  limits.engines === 1
    ? say(phrase('1 AI assistant, {questions} questions'), { questions: limits.questions })
    : limits.engines >= AI_ASSISTANTS
      ? say(phrase('all {assistants} AI assistants, {questions} questions each'), { assistants: AI_ASSISTANTS, questions: limits.questions })
      : say(phrase('up to {assistants} AI assistants, {questions} questions each'), { assistants: limits.engines, questions: limits.questions })

/**
 * The plans whose AI check is bigger than `limits`, smallest first, in words: "Growth: up to 3 AI assistants, 10 questions each".
 * `name`: what each size is called to the reader. Left out, the name of the plan sold before the separate plans;
 * an account sold in separate plans is told "SEO & GEO Scan Growth" (see modulePartName in modules.ts).
 */
export const biggerAiChecks = (limits: AiScanLimits, say: Say = fillPhrase, name: (id: PlanId) => string = id => PLANS[id].name): string[] =>
  (Object.keys(PLANS) as PlanId[])
    .filter(id => AI_SCAN_LIMITS[id].engines > limits.engines || AI_SCAN_LIMITS[id].questions > limits.questions)
    .map(id => say(phrase('{plan}: {check}'), { plan: name(id), check: aiCheckText(AI_SCAN_LIMITS[id], say) }))

/**
 * How much keyword analysis a plan gets, per scan and per website.
 * - ranked: the most keywords the website already ranks for on Google that a scan measures (biggest search volume first).
 * - reportRanked: how many of those the report page lists. The Google Search page lists all of them.
 * - planMax: the most keywords in the written keyword plan of a full scan (which keywords to target, on which page).
 *   planAsk is the number the AI is asked for. A small website can get fewer, so only the top is promised.
 * The raw keyword ideas the plan is written from are not shown anywhere and are the same on every plan
 * (see KEYWORD_IDEAS): a small website ranks for little, so it needs them most.
 * The server enforces these: a scan measures and writes no more (see scan/run.ts and scan/analyze.ts), and a report is
 * cut to the reader's plan every time it is read (see reportForPlan), which covers reports made before these limits.
 */
export interface KeywordLimits { ranked: number; reportRanked: number; planAsk: string; planMax: number }
export const KEYWORD_LIMITS: Record<PlanId, KeywordLimits> = {
  starter: { ranked: 10, reportRanked: 5, planAsk: '5–10', planMax: 10 },
  growth: { ranked: 25, reportRanked: 15, planAsk: '10–20', planMax: 20 },
  agency: { ranked: 50, reportRanked: 25, planAsk: '15–25', planMax: 25 }
}
/**
 * How many landing pages a full scan reads the way an AI assistant does, passage by passage (see scan/rag.ts): the
 * homepage first, then the pages AI assistants linked to, the pages that rank on Google, and the pages the homepage
 * links to most. The passages of these pages are held against the scan's customer questions in one AI request, so
 * more pages make that request bigger: it is sized like the rest of the AI check, by plan.
 */
export const RAG_PAGES: Record<PlanId, number> = { starter: 1, growth: 3, agency: 5 }
/** A passage an AI assistant can use by itself has between this many words. A page needs `page` words to count as readable at all. */
export const RAG_WORDS = { min: 40, max: 300, page: 150 } as const

/** How many raw keyword ideas a scan collects for the AI to choose from, on every plan. */
export const KEYWORD_IDEAS = 40
/** The most ranked keywords a scan measured before the plans had their own limits. Reports from then carry no limit. */
export const RANKED_KEYWORDS_BEFORE_LIMITS = 30

/**
 * How long a full scan takes, for the texts that tell the owner what to expect. The AI questions are most of the time,
 * so it follows the plan's AI check. Measured in December 2026: 6 to 12 minutes with 5 assistants and 20 questions.
 */
const FULL_SCAN_MINUTES: Record<PlanId, string> = { starter: '5', growth: '5–10', agency: '10–15' }
/** "about 5–10 minutes". */
export const fullScanTime = (plan: PlanId, say: Say = fillPhrase) => say(phrase('about {minutes} minutes'), { minutes: FULL_SCAN_MINUTES[plan] })

/**
 * During the free trial an account gets 1 full scan and 1 quick refresh, shared across all of its websites.
 * The full scan asks the AI assistants and writes the full report, sized to the plan they chose, and every trial
 * report stays about 50% readable until the first real payment. Trial scans are saved as `paid_with = 'trial'`,
 * so they do not use up the paid plan's monthly scans after the customer subscribes.
 * With the trial's taste of the writer (3 articles with 1 picture each, 3 sets of topic ideas, the website read when
 * it is first opened and once more, 5 review reply drafts, 1 set of social posts: see ACTION_LIMITS and
 * TRIAL_ARTICLES) a trial that never pays costs the plan's full scan plus about $1.35 for the rest.
 */
export const TRIAL_QUOTA = { full: 1, lite: 1 } as const

/**
 * Most one scan may spend, in USD, counting failed and repeated calls. The AI questions stop once this is reached.
 * These are the highest ceilings a level can have; a full scan's own ceiling follows its plan (see scanCostCeiling).
 */
export const COST_CEILING = { trial: 5.5, full: 5.5, lite: 1 } as const

/**
 * A full scan's ceiling by plan. Each is a little above what that size costs when everything goes badly (every question
 * needs its tie-breaker and the written analysis is tried again): about $1.20, $2.00 and $5.20. So a normal scan is
 * never cut short, while a runaway one is. Accelerate's was $4 while it asked five assistants ($3.90 at worst); with
 * Meta AI as the sixth a normal scan is about $3.30, and $4 leaves too little room above that.
 */
export const FULL_SCAN_CEILING: Record<PlanId, number> = { starter: 1.5, growth: 2.5, agency: COST_CEILING.full }

/** Most one scan of this level may spend on this plan, in USD. */
export const scanCostCeiling = (level: keyof typeof COST_CEILING, plan: PlanId): number =>
  level === 'lite' ? COST_CEILING.lite : FULL_SCAN_CEILING[plan]

/**
 * Kept out of a full scan's ceiling for the written analysis, which is written after the AI questions and must still
 * be paid for. Measured in December 2026 on GPT-6.3 Astra: the two parts together cost $0.67 to $0.85.
 * It must stay well under the smallest ceiling: while it was $1.50, the same as Explore's whole ceiling, an Explore
 * scan had nothing left for its questions and asked none (scripts/test-usage.mjs now checks every plan).
 */
export const ANALYSIS_RESERVE = 1

/** What a scan may have spent, in USD, before a new AI question starts: its ceiling less what the written analysis needs. */
export const aiQuestionBudget = (level: keyof typeof COST_CEILING, plan: PlanId): number =>
  scanCostCeiling(level, plan) - ANALYSIS_RESERVE

/** A scan that failed after spending at least this much (USD) still counts as used. A cheaper failure is free. */
export const FAILED_SCAN_COUNTS_AT = 0.5
/**
 * A failed scan that is not counted can still have cost a little, and nothing else limits how often one is started.
 * After this many of them in 24 hours, new scans wait until the oldest is a day old (see createScan).
 */
export const FAILED_SCANS_PER_DAY = 3

// ---------- Monthly allowances for the buttons that spend AI money ----------
/**
 * Every button that calls an AI model has one allowance per account and calendar month (UTC, the same month the
 * article allowance and the cost budget use). It is counted on the server, in one place (see allowance.service.ts),
 * so the same button on another page, another website or pressed by a team member draws from the same number.
 * Scans have their own allowance (SCAN_QUOTAS above) and an article's pictures are limited per article.
 *
 * - topic_ideas: "Suggest topics". - plan_month: "Plan my month". - keyword_topics: "Add to calendar" in the keyword picker.
 * - website_read: "Read my website again" in Brand DNA. The first reading of a website is free.
 * - review_reply: an AI draft of a reply to a Google review.
 * - social_posts: "Turn into social posts" in the Social tab: one AI request that writes a post for every network
 *   the person ticked. The plan's articles: one set of posts for each article. (Twice that until 29 December 2026.)
 * - x_posts: a post sent to X. X is the one network that charges for posting (see X_POST_WITH_LINK_USD in
 *   socialNetworks.ts), so it has its own number: the plan's articles. Nothing in a trial.
 * - article_write: an article being written, by "Write it now" or by Autopilot. Its number is the plan's
 *   `articlesPerMonth`, and it is counted in the month the article is written, whatever date it has on the calendar.
 *
 * `trial` is for the whole free trial, not per month; 0 means the button starts with the paid plan. An account with
 * no trial and no plan gets nothing.
 *
 * The numbers are sized for what the buttons cost on the article models in use (see MODELS and the planned costs in
 * costs.ts): about $0.04 for topic ideas, $0.10 for a website reading, $0.04 to $0.16 for a planned month. A month with every
 * allowance used is checked against the cost rule on the admin Costs page (see fullAllowanceCostUsd).
 */
export type ActionId = 'topic_ideas' | 'plan_month' | 'keyword_topics' | 'website_read' | 'review_reply' | 'social_posts' | 'x_posts' | 'article_write'
/** The buttons whose number is set here. `article_write` follows `articlesPerMonth`. */
export type ButtonActionId = Exclude<ActionId, 'article_write'>
export interface ActionLimit { label: string; trial: number; plans: Record<PlanId, number> }
export const ACTION_LIMITS: Record<ButtonActionId, ActionLimit> = {
  topic_ideas: { label: phrase('Suggest topics'), trial: 3, plans: { starter: 10, growth: 20, agency: 25 } },
  plan_month: { label: phrase('Plan my month'), trial: 0, plans: { starter: 4, growth: 5, agency: 5 } },
  keyword_topics: { label: phrase('Add to calendar'), trial: 0, plans: { starter: 10, growth: 20, agency: 25 } },
  website_read: { label: phrase('Read my website again'), trial: 1, plans: { starter: 3, growth: 5, agency: 6 } },
  review_reply: { label: phrase('Draft a reply with AI'), trial: 5, plans: { starter: 30, growth: 100, agency: 300 } },
  social_posts: { label: phrase('Turn into social posts'), trial: 1, plans: { starter: 4, growth: 12, agency: 40 } },
  x_posts: { label: phrase('Post to X'), trial: 0, plans: { starter: 4, growth: 12, agency: 40 } }
}
/** The buttons of the Social tab. They are left out of lists of allowances until the tab is open (see SOCIAL_TAB_LIVE). */
export const SOCIAL_ACTION_IDS: readonly ActionId[] = ['social_posts', 'x_posts']
export const ACTION_IDS = [...Object.keys(ACTION_LIMITS), 'article_write'] as ActionId[]
export const actionLabel = (action: ActionId) => action === 'article_write' ? phrase('AI articles written') : ACTION_LIMITS[action].label
/** How many times an account on `plan` may use `action`: in a month, or in the whole trial when `trial` is set. */
export const actionLimit = (action: ActionId, plan: PlanId, trial = false): number =>
  action === 'article_write'
    ? (trial ? 0 : PLANS[plan].articlesPerMonth)
    : (trial ? ACTION_LIMITS[action].trial : ACTION_LIMITS[action].plans[plan])
/** The period a use is counted in: the calendar month (UTC) on a paid plan, the whole trial during a trial. */
export const TRIAL_PERIOD = 'trial'
export const actionPeriod = (trial: boolean, now = new Date()) => trial ? TRIAL_PERIOD : now.toISOString().slice(0, 7)
/** The first day of the month after `period` ('2026-12' gives '2027-01-01'): when a monthly allowance starts again. */
export const actionResetDay = (period: string): string | null => {
  const [y, m] = period.split('-').map(Number)
  return y && m ? new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10) : null
}
/** The way the English website writes that day: the day first ("1 Jan"). */
export const ACTION_RESET_DATE_TAG = 'en-GB'
/**
 * That day in words ("1 Jan"), for messages and the "n left" lines. Empty for the trial, which does not start again.
 * `dateTag` names the language the date is written in ("ja", "zh-TW"). Left out, it is written the English way; a
 * page hands over uiTag('en-GB'), so the reader gets the date as their language writes it.
 */
export const actionResetText = (period: string, dateTag: string = ACTION_RESET_DATE_TAG): string => {
  const day = actionResetDay(period)
  return day ? new Date(`${day}T00:00:00Z`).toLocaleDateString(dateTag, { day: 'numeric', month: 'short', timeZone: 'UTC' }) : ''
}
/** What someone without a trial or a plan is told when they press a capped button. */
export const actionNoPlanMessage = (action: ActionId, say: Say = fillPhrase) =>
  say(phrase('"{label}" is part of our plans. Choose a plan to use it.'), { label: say(actionLabel(action)) })
/**
 * What the person is told when `action` is used up for `period`. The server refuses with it, and the pages show it
 * next to the button they have switched off, so both say the same thing.
 * `say` puts it into words and `dateTag` names the language its date is written in (see actionResetText).
 */
export function actionUsedUpMessage(action: ActionId, limit: number, period: string, plan: PlanId, say: Say = fillPhrase, dateTag: string = ACTION_RESET_DATE_TAG): string {
  const label = say(actionLabel(action))
  if (period === TRIAL_PERIOD) {
    if (limit <= 0) return say(phrase('"{label}" starts with your paid plan.'), { label })
    if (action === 'topic_ideas') return say(phrase('You have used the topic ideas in your free trial. Type your own topic, or subscribe for more ideas.'))
    return limit === 1
      ? say(phrase('Your free trial includes {limit} "{label}", and you have used it. Subscribe to get more every month.'), { limit, label })
      : say(phrase('Your free trial includes {limit} "{label}", and you have used them all. Subscribe to get more every month.'), { limit, label })
  }
  const date = actionResetText(period, dateTag)
  if (action === 'article_write') {
    return say(phrase('Your {plan} plan writes {limit} articles a month, and all {limit} have been written this month. It starts again on {date}.'), { plan: PLANS[plan].name, limit, date })
  }
  return say(phrase('You have used all {limit} "{label}" for this month. It resets on {date}.'), { limit, label, date })
}

/**
 * Parts of the product that only the bigger plans include. Explore has none of them.
 * - backlinks: a scan's backlink data (total links, linking websites, top anchors) and the written link advice.
 * - personas: the Target audience in Brand DNA, which topic ideas and articles are written for.
 * - ux: the UX & UI suggestions of a full report.
 * - rivals: Competitor gap, the keywords the named competitors are found for on Google and the website is not
 *   (see rivalGap.ts). Set by the owner on 28 December 2026: the same plans as backlinks.
 * The server enforces these, not the pages: a scan on a plan without them does not collect or write them (see
 * scan/run.ts), a report is sent without them (see reportForPlan), and the article writer is not given the audience
 * (see setupForPlan).
 */
export type PlanExtra = 'backlinks' | 'personas' | 'ux' | 'rivals'
export const PLAN_EXTRAS: Record<PlanId, readonly PlanExtra[]> = {
  starter: [],
  growth: ['backlinks', 'personas', 'ux', 'rivals'],
  agency: ['backlinks', 'personas', 'ux', 'rivals']
}
export const planIncludes = (plan: PlanId, extra: PlanExtra) => PLAN_EXTRAS[plan].includes(extra)
/**
 * The plans that include `extra`, in words: "Growth and Accelerate". `name`: what each size is called to the reader
 * (see biggerAiChecks): "SEO & GEO Scan Growth and SEO & GEO Scan Accelerate" for an account sold in separate plans.
 */
export const plansWith = (extra: PlanExtra, say: Say = fillPhrase, name: (id: PlanId) => string = id => PLANS[id].name) =>
  listInWords((Object.keys(PLANS) as PlanId[]).filter(id => planIncludes(id, extra)).map(name), say)

/**
 * One row of a pricing card. A row the plan does not include is still listed, grayed and crossed out.
 *
 * `text` has **stars** around the words the card shows in bold (drawn by PageText; plainPageText gives the words
 * alone). One rule decides what is bold, set by the owner on 29 December 2026: what differs from one plan or size to
 * the next. That is every amount (scans, articles, AI assistants, keywords, websites, team seats), and the name of
 * everything only the bigger ones have. A row that reads the same on every card has nothing in bold.
 */
export interface PlanFeature { text: string; included: boolean }
/** A whole row in bold: a thing only the bigger plans have, or a row that is nothing but an amount ("6 team seats"). */
export const inBold = (text: string) => `**${text}**`

/** The parts of the audience and UX row, and the extra each one needs. */
const AUDIENCE_AND_UX: [PlanExtra, string][] = [['personas', phrase('Target audience personas')], ['ux', phrase('UX suggestions')]]

/**
 * A plan's pricing card, most important first. Shown on the home page and /pricing.
 * Every plan has the same rows in the same order, so the cards can be compared line by line: what a plan does not
 * include is listed with `included: false` instead of being left out.
 *
 * `say` puts a row into words. Left out, the rows are in English. The pricing cards hand over tx(), so each row is
 * in the reader's language. That is why every row is one whole sentence, with a {name} where a number goes.
 */
export const planFeatures = (id: PlanId, say: Say = fillPhrase): PlanFeature[] => {
  const p = PLANS[id]
  const q = SCAN_QUOTAS[id]
  const ai = AI_SCAN_LIMITS[id]
  const all = ai.engines >= AI_ASSISTANTS
  const top = id === 'agency'
  const kw = KEYWORD_LIMITS[id]
  const audienceAndUx = AUDIENCE_AND_UX.filter(([extra]) => planIncludes(id, extra))
  const row = (text: string, included = true): PlanFeature => ({ text, included })
  return [
    row(q.full > 1
      ? say(phrase('**{full} full scans** + **{lite} quick refreshes** per month'), { full: q.full, lite: q.lite })
      : say(phrase('**{full} full scan** + **{lite} quick refreshes** per month'), { full: q.full, lite: q.lite })),
    // One article is written for both, so the number is the total, not one of each.
    row(say(phrase('**{count} articles** per month, each written for both SEO & GEO'), { count: p.articlesPerMonth })),
    // The AI check is part of a full scan, so there are as many of them as full scans.
    row(q.full > 1
      ? say(phrase('**{count} AI visibility checks** per month, one in every full scan'), { count: q.full })
      : say(phrase('**{count} AI visibility check** per month, one in every full scan'), { count: q.full })),
    // The same words as aiAssistantsText: one assistant, all of them, or up to so many.
    row(ai.engines === 1
      ? say(phrase('Each check asks **1 AI assistant** of your choice **{questions} customer questions**'), { questions: ai.questions })
      : all
        ? say(phrase('Each check asks **all {assistants} AI assistants** **{questions} customer questions** each'), { assistants: AI_ASSISTANTS, questions: ai.questions })
        : say(phrase('Each check asks up to **{assistants} AI assistants** of your choice **{questions} customer questions** each'), { assistants: ai.engines, questions: ai.questions })),
    // No plan asks every assistant (see AI_ASSISTANTS), so every plan chooses.
    row(say(phrase('Choose from ChatGPT, Gemini, DeepSeek, Perplexity, Claude, Meta AI & Grok'))),
    row(say(phrase('SEO & GEO optimization suggestions'))),
    row(say(phrase('**Backlink analysis**: total links, referring domains & top linking sites')), planIncludes(id, 'backlinks')),
    row(say(phrase('Keyword analysis: your top **{ranked} Google rankings** & up to **{planned} keywords** to target'), { ranked: kw.ranked, planned: kw.planMax })),
    // With none of its parts in the plan, the whole row is crossed out. With some, it names the ones the plan has.
    row((audienceAndUx.length ? audienceAndUx : AUDIENCE_AND_UX).map(([, text]) => inBold(say(text))).join(' & '), audienceAndUx.length > 0),
    row(p.siteLimit > 1 ? say(phrase('Up to **{count} websites** connected'), { count: p.siteLimit }) : say(phrase('**1 website** connected'))),
    row(inBold(p.seatLimit > 1 ? say(phrase('{count} team seats'), { count: p.seatLimit }) : say(phrase('{count} team seat'), { count: p.seatLimit }))),
    row(inBold(say(phrase('Dedicated onboarding specialist'))), top),
    row(inBold(say(phrase('API & custom CMS webhooks'))), top)
  ]
}

/**
 * The plans that come with a dedicated onboarding specialist: the row of that name on the pricing cards (above) and
 * in the compare chart (planCompare.ts). A new customer of one of them gets the specialist's introduction by email,
 * once (see emailOnboardingIfDue in server/services/billing/fulfil.ts).
 */
export const ONBOARDING_PLANS: readonly PlanId[] = ['agency']

/** The window the scan allowances above are counted over. */
export const QUOTA_WINDOW_DAYS = 30

// ---------- Extra credits (one-off top-ups) ----------
/**
 * Credits are bought once, on top of the monthly plan, and kept in a separate wallet. They are only spent after the plan's
 * own allowance for the period is used up, and they carry over when not spent.
 * They need an active paid plan: a trial cannot buy them, and an ended plan cannot spend them.
 */
export type CreditKind = 'scan_full' | 'article'
export const CREDIT_KINDS = ['scan_full', 'article'] as const satisfies readonly CreditKind[]
export const isCreditKind = (v: unknown): v is CreditKind => typeof v === 'string' && (CREDIT_KINDS as readonly string[]).includes(v)

export interface CreditPack { qty: number; price: number }

/** What each kind of credit is called, and the most one account can hold at once. */
export const CREDITS: Record<CreditKind, { singular: string; plural: string; max: number }> = {
  scan_full: { singular: phrase('full scan'), plural: phrase('full scans'), max: 3 },
  article: { singular: phrase('AI article'), plural: phrase('AI articles'), max: 10 }
}

/**
 * What can be bought. Prices are in USD and are the only place they live, so changing a price is a one-line edit.
 *
 * An extra full scan is the size of the buyer's plan (see AI_SCAN_LIMITS), so its price follows the plan too. It costs
 * us about $1.05 on Explore, $1.50 on Growth and $3.90 on Accelerate (about $1.20, $2.00 and $5.20 when everything goes
 * badly), which every pack covers several times over. These are priced to be an easy top-up: an extra scan is cheaper
 * than a plan's own scans, and the reason to move up a plan is its bigger AI check.
 * An article costs us about $0.22 (its text about $0.18, its picture $0.04, see PLANNED_UNIT_COSTS), and its packs are
 * the same on every plan.
 */
const FULL_SCAN_PACKS: Record<PlanId, CreditPack[]> = {
  starter: [{ qty: 1, price: 7 }, { qty: 2, price: 11 }, { qty: 3, price: 14 }],
  growth: [{ qty: 1, price: 12 }, { qty: 2, price: 19 }, { qty: 3, price: 24 }],
  agency: [{ qty: 1, price: 23 }, { qty: 2, price: 37 }, { qty: 3, price: 46 }]
}
const ARTICLE_PACKS: CreditPack[] = [{ qty: 1, price: 9 }, { qty: 5, price: 40 }, { qty: 10, price: 70 }]

/** The packs an account on `plan` can buy, smallest first. */
export const creditPacks = (kind: CreditKind, plan: PlanId): CreditPack[] => kind === 'scan_full' ? FULL_SCAN_PACKS[plan] : ARTICLE_PACKS
/** The pack sizes offered on any plan. The price of a size depends on the plan; whether it exists does not. */
export const creditPackSizes = (kind: CreditKind): number[] =>
  [...new Set((Object.keys(PLANS) as PlanId[]).flatMap(plan => creditPacks(kind, plan).map(p => p.qty)))].sort((a, b) => a - b)

/** So many credits, as a whole sentence for one and for several: other languages do not put the number in front. */
const CREDIT_COUNTS: Record<CreditKind, { one: string; many: string }> = {
  scan_full: { one: phrase('{count} full scan'), many: phrase('{count} full scans') },
  article: { one: phrase('{count} AI article'), many: phrase('{count} AI articles') }
}
/** "1 full scan", "5 AI articles". */
export const creditName = (kind: CreditKind, qty: number, say: Say = fillPhrase) =>
  say(qty === 1 ? CREDIT_COUNTS[kind].one : CREDIT_COUNTS[kind].many, { count: qty })
export const findCreditPack = (kind: CreditKind, qty: number, plan: PlanId) => creditPacks(kind, plan).find(p => p.qty === qty)
/** Per-unit price of a pack, for showing "$54 each". */
export const creditUnitPrice = (pack: CreditPack) => Math.round(pack.price / pack.qty * 100) / 100

/** How many credits of each kind an account holds. */
export type CreditBalances = Record<CreditKind, number>
export const noCredits = (): CreditBalances => ({ scan_full: 0, article: 0 })

/** Whether a plan status may buy and spend credits. A trial or ended plan may not. */
export const canUseCredits = (status: PlanStatus, access: Access) => status === 'active' && access === 'full'

/** Price per charge: yearly plans are billed 12 months at once. */
export const chargeAmount = (plan: PlanId, cycle: BillingCycle) =>
  cycle === 'yearly' ? PLANS[plan].yearly * 12 : PLANS[plan].monthly
