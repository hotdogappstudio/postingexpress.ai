import { monthlyValueCents } from './adminRange'
import { READING_MONTHLY_DAYS, READING_WEEKLY_DAYS } from './contentReading'
import { ACTION_MODULE, type ModuleId } from './entitlements'
import { MODULES_ON_SALE, modulePrice } from './modules'
import { ACTION_IDS, ACTION_LIMITS, PLANS, SCAN_QUOTAS, type ActionId, type BillingCycle, type ButtonActionId, type PlanId } from './plans'
import { ARTICLE_IMAGE_LIMIT } from './schemas'

/**
 * The cost rule: what a customer costs us in AI and data calls must stay within this share of what they pay.
 * Every paid call is recorded (see server/utils/usage.ts) and checked against it per customer, per calendar month (UTC).
 * Half since the module plans (set by the owner on 29 December 2026, with their lower prices); a quarter before.
 * One rule for every account, the plans sold before the modules included. The payment provider's fee is outside it.
 */
export const COST_SHARE = 0.5
/** From this share of the budget a customer shows as "Watch". Over 100% is "Over". */
export const BUDGET_WATCH_AT = 0.8

// ---------- What a call belongs to ----------

/** The part of the product a call serves. Internal is our own use: Editor articles and sorting websites into categories. */
export type UsageSection = 'seo' | 'geo' | 'content' | 'internal'
export const USAGE_SECTIONS: Record<UsageSection, { label: string; color: string; about: string }> = {
  seo: { label: 'SEO', color: '#6c47ff', about: 'Keyword and backlink data, the SEO written analysis' },
  geo: { label: 'GEO', color: '#f59e0b', about: 'Asking the AI assistants, reading their answers, the GEO written analysis' },
  content: { label: 'Content', color: '#10b981', about: 'Topic ideas, website profile, article text and pictures' },
  internal: { label: 'Internal', color: '#a1a1aa', about: 'Our own Editor articles and website categories' }
}
export const USAGE_SECTION_IDS = ['seo', 'geo', 'content', 'internal'] as const satisfies readonly UsageSection[]

/**
 * What one full scan is planned to cost, by plan: the AI check of a full scan is as big as the plan allows (see
 * AI_SCAN_LIMITS in plans.ts). Worked out from what the calls really cost in December 2026, then raised by about $0.60
 * when the written analysis moved to GPT-6.3 Astra: about $0.95 that is the same at every size (keyword and backlink
 * data, the written analysis), plus the AI questions. Accelerate was the $2.30 measured with five assistants plus
 * about $1 for Meta AI, the sixth, which costs more per question, and is now planned at $3.90.
 */
export const PLANNED_FULL_SCAN_COST: Record<PlanId, number> = { starter: 1.05, growth: 1.5, agency: 3.9 }

/**
 * What the customer (or we) were doing. `planned` is the cost per job we assumed when the plans were priced.
 * For a full scan it is the biggest size (all 6 assistants, 20 questions); the smaller plans cost less, see above.
 *
 * The content jobs are planned on the models they run on now (see MODELS in server/services/scan/models.ts): the
 * article text, the topic ideas and the website reading on GPT-6.3 Astra, the picture on Nano Banana 3, a
 * review reply on the small helper model. An article's text is about $0.18, one picture $0.04 (an article can have
 * ARTICLE_IMAGE_LIMIT of them), a set of topic ideas about $0.04, a website reading about $0.10, a review reply a
 * tenth of a cent. These four are what the jobs really cost from 21 to 29 December 2026 on those models, rounded up
 * (27 articles at $0.171 on average and $0.235 at most, 37 pictures at $0.037, 13 sets of topic ideas at $0.036,
 * 11 website readings at $0.092). Until 29 December they were guesses made the day the models were changed
 * ($0.32, $0.17, $0.08 and $0.08), which made AI Content look twice as dear as it is.
 * A full scan's written report and a quick refresh's summary are also on GPT-6.3 Astra, so a full scan is planned at
 * about $0.60 more than before the report moved, and a quick refresh at about $0.28.
 */
export type UsageFeature = 'scan_full' | 'scan_lite' | 'prescan' | 'quick_rank' | 'scan_preview' | 'article' | 'picture' | 'topics' | 'profile' | 'content_reading' | 'review_reply' | 'social' | 'x_post' | 'ai_pr' | 'editor' | 'category' | 'review_polish' | 'inbox_translate' | 'site_translate' | 'broadcast_translate' | 'brand_reading' | 'post_product' | 'post_ideas' | 'posts' | 'post_picture' | 'untagged'
export const USAGE_FEATURES: Record<UsageFeature, { label: string; unit: string; planned: number | null }> = {
  scan_full: { label: 'Full scan', unit: 'scan', planned: PLANNED_FULL_SCAN_COST.agency },
  scan_lite: { label: 'Quick refresh', unit: 'scan', planned: 0.28 },
  prescan: { label: 'Trial pre-scan', unit: 'scan', planned: 0.28 },
  /**
   * The Google positions on the free homepage check (/scan). One DataForSEO call for the visitor's 100 most searched
   * ranked keywords ($0.012 a call and $0.00012 a keyword on their price list, December 2026: $0.024 for 100), and
   * one short call to the small helper model that picks the three to show, planned at well under a cent.
   */
  quick_rank: { label: 'Free check ranking', unit: 'lookup', planned: 0.03 },
  /** Short sample article and one small picture on the free homepage check (/scan), before sign-up. */
  scan_preview: { label: 'Free check article sample', unit: 'sample', planned: 0.18 },
  article: { label: 'Article text', unit: 'article', planned: 0.18 },
  picture: { label: 'Article pictures', unit: 'article', planned: 0.04 },
  topics: { label: 'Topic ideas', unit: 'request', planned: 0.04 },
  profile: { label: 'Website profile', unit: 'reading', planned: 0.1 },
  /**
   * One run of a content reading: what AI Content reads of a website that SEO & GEO Scan does not work on (see
   * shared/utils/contentReading.ts). Planned at what a first or monthly run costs, not measured yet: keyword data
   * about $0.03 (two DataForSEO requests, $0.012 each plus $0.00012 a keyword) and one request to GPT-6.3 Astra for
   * the keyword plan and writing guide, about $0.12. A weekly run is the keyword data alone, about $0.03. The Brand
   * DNA a first or monthly run also writes is on the "Website profile" line, as everywhere else.
   */
  content_reading: { label: 'Content reading', unit: 'run', planned: 0.15 },
  review_reply: { label: 'Review reply drafts', unit: 'draft', planned: 0.001 },
  /** One "Turn into social posts": one request to the article model that writes a post for every network ticked. */
  social: { label: 'Social posts', unit: 'set', planned: 0.08 },
  /** One "Prepare outreach": contact lookup is free, the localized draft is one helper-model call. */
  ai_pr: { label: 'AI PR drafts', unit: 'draft', planned: 0.01 },
  /** What X charges for one post sent through its API with a link in it (December 2026). Not an AI cost: X's own price. */
  x_post: { label: 'Posts sent to X', unit: 'post', planned: 0.2 },
  editor: { label: 'Editor articles (ours)', unit: 'guide', planned: null },
  category: { label: 'Website category (ours)', unit: 'website', planned: null },
  review_polish: { label: 'Writing help for reviews of us (ours)', unit: 'request', planned: null },
  inbox_translate: { label: 'Inbox translation (ours)', unit: 'translation', planned: null },
  site_translate: { label: 'Website page translation (ours)', unit: 'translation', planned: null },
  broadcast_translate: { label: 'Broadcast email translation (ours)', unit: 'translation', planned: null },
  // The jobs for brands (server/services/ai). Planned from what the like jobs of the copied code cost in December 2026
  // (a website reading $0.092, social posts for one article $0.08, a picture $0.037). Not measured here yet.
  brand_reading: { label: 'Brand website reading', unit: 'reading', planned: 0.1 },
  post_product: { label: 'Reports on product photos', unit: 'report', planned: 0.05 },
  post_ideas: { label: 'Campaign ideas', unit: 'set', planned: 0.04 },
  posts: { label: 'Posts for brands', unit: 'campaign', planned: 0.08 },
  post_picture: { label: 'Pictures for posts', unit: 'picture', planned: 0.04 },
  untagged: { label: 'Untagged', unit: 'call', planned: null }
}
export const isUsageFeature = (v: unknown): v is UsageFeature => typeof v === 'string' && v in USAGE_FEATURES
export const usageFeatureLabel = (id: string) => (isUsageFeature(id) ? USAGE_FEATURES[id].label : id)

/** The steps inside a feature, in plain words. */
export const USAGE_STEPS: Record<string, string> = {
  keywords: 'Keyword data (DataForSEO)',
  quick_rank: 'Free check ranking (DataForSEO)',
  quick_rank_pick: 'Free check keyword pick',
  preview_write: 'Free check short article',
  preview_picture: 'Free check article picture',
  backlinks: 'Backlink data (DataForSEO)',
  rival_gap: 'Competitor gap keywords (DataForSEO)',
  ai_pr_rank: 'AI PR domain rank (DataForSEO)',
  ai_pr_classify: 'AI PR source type',
  ai_pr_draft: 'AI PR outreach draft',
  analysis_seo: 'SEO written analysis',
  analysis_quick: 'Quick written summary',
  questions: 'Writing the test questions',
  ask: 'Asking the AI assistants',
  read: 'Reading their answers',
  analysis_geo: 'GEO written analysis',
  rag_match: 'Matching landing page passages to the questions',
  image_alt: 'Looking at pictures to write their descriptions',
  topics: 'Topic ideas',
  profile: 'Reading the website',
  reading_keywords: 'Content reading: keyword data (DataForSEO)',
  reading_plan: 'Content reading: keyword plan and writing guide',
  write: 'Article text',
  extend: 'Article text, extra sections',
  picture: 'Article picture',
  picture_idea: 'Article picture, new idea for "Re-generate"',
  review_reply: 'Google review reply draft',
  social: 'Social posts written from an article',
  x_post: 'Post sent to X (X\'s own charge)',
  brand_reading: 'Reading a brand\'s website',
  post_product: 'Report on the photos of a product',
  post_ideas: 'Campaign ideas for a brand',
  posts: 'Posts written for a brand',
  post_picture: 'Picture for a brand\'s post',
  ideas: 'Guide ideas',
  overlap: 'Duplicate check',
  guide: 'Guide text',
  category: 'Website category',
  review_polish: 'Tidying the wording of a review of us',
  inbox_read: 'Translating a customer\'s message for staff',
  inbox_reply: 'Translating a staff reply for the customer',
  site_translate: 'Translating a public page staff changed',
  broadcast_translate: 'Translating a broadcast email'
}
export const usageStepLabel = (id: string) => USAGE_STEPS[id] ?? (id || 'Other')

// ---------- Budgets ----------

/** `{"growth/yearly": 7900, ...}`: what each plan brings in per month, in cents. Sent to the database for the budget check. */
export function planPriceMap(): Record<string, number> {
  const out: Record<string, number> = {}
  for (const plan of Object.keys(PLANS) as PlanId[]) {
    for (const cycle of ['monthly', 'yearly'] as const) out[`${plan}/${cycle}`] = monthlyValueCents(plan, cycle)
  }
  return out
}

/**
 * The same map with the list price of every module at every size added (`{"scan/growth/yearly": 2400, ...}`, in
 * cents per month). The budget of an account sold in modules comes from what the account itself pays
 * (`monthly_price_cents`); these are only read for one whose own price was never written down.
 */
export function budgetPriceMap(): Record<string, number> {
  const out = planPriceMap()
  for (const module of ['scan', 'content', 'social'] as const) {
    for (const size of Object.keys(PLANS) as PlanId[]) {
      for (const cycle of ['monthly', 'yearly'] as const) out[`${module}/${size}/${cycle}`] = modulePrice(module, size, cycle) * 100
    }
  }
  return out
}

/** What a paying customer may cost us in a month, in USD. */
export const monthlyBudgetUsd = (plan: PlanId, cycle: BillingCycle) => Math.round(monthlyValueCents(plan, cycle) * COST_SHARE) / 100

export type BudgetState = 'ok' | 'watch' | 'over' | 'none'
/** Where a customer stands. `none`: nothing is being paid (a trial, an ended plan), so there is no budget to hold against. */
export function budgetState(spentUsd: number, budgetUsd: number): BudgetState {
  if (!(budgetUsd > 0)) return 'none'
  const share = spentUsd / budgetUsd
  return share > 1 ? 'over' : share >= BUDGET_WATCH_AT ? 'watch' : 'ok'
}

/** The first day of the calendar month (UTC) a moment falls in: '2026-12-01'. */
export const budgetMonth = (now = new Date()) => `${now.toISOString().slice(0, 7)}-01`

// ---------- "If a customer used everything the plan allows" ----------

/**
 * What one job costs. A full scan has one cost per plan, because its AI check is as big as the plan allows.
 * `picture` is one picture, `topics` one set of topic ideas ("Suggest topics", or "Add to calendar" in the keyword
 * picker), `profile` one reading of the website, `reviewReply` one AI draft of a reply to a Google review,
 * `social` one set of social posts written from an article, `xPost` one post sent to X.
 */
export interface UnitCosts {
  scanFull: Record<PlanId, number>; scanLite: number; article: number; picture: number
  topics: number; profile: number; reviewReply: number; social: number; xPost: number
}
/** What we assumed when the plans were priced. Used until real numbers exist. */
export const PLANNED_UNIT_COSTS: UnitCosts = {
  scanFull: PLANNED_FULL_SCAN_COST, scanLite: USAGE_FEATURES.scan_lite.planned!,
  article: USAGE_FEATURES.article.planned!, picture: USAGE_FEATURES.picture.planned!,
  topics: USAGE_FEATURES.topics.planned!, profile: USAGE_FEATURES.profile.planned!, reviewReply: USAGE_FEATURES.review_reply.planned!,
  social: USAGE_FEATURES.social.planned!, xPost: USAGE_FEATURES.x_post.planned!
}

/**
 * "Plan my month" asks for topics for every free place on the calendar, website by website, so it costs more on a
 * plan with more articles and websites: about this many sets of topic ideas ($0.04, $0.08 and $0.16 at the planned cost).
 */
export const PLAN_MONTH_TOPIC_SETS: Record<PlanId, number> = { starter: 1, growth: 2, agency: 4 }

/** How often each button that asks the AI can be pressed in a month on `plan` (see ACTION_LIMITS). */
const presses = (plan: PlanId, action: ButtonActionId) => ACTION_LIMITS[action].plans[plan]

/**
 * A month in which the customer uses everything the plan allows: every scan, every article written (once) with all
 * ARTICLE_IMAGE_LIMIT of its pictures, and every press of every button that asks the AI (see ACTION_LIMITS).
 * Not in the sum, because the customer cannot press them: Autopilot planning the month by itself (at most once a day
 * per website, and only while the calendar has free places) and its own check-up scans.
 */
export function fullAllowanceCostUsd(plan: PlanId, unit: UnitCosts): number {
  const q = SCAN_QUOTAS[plan]
  const scans = q.full * unit.scanFull[plan] + q.lite * unit.scanLite
  const articles = PLANS[plan].articlesPerMonth * (unit.article + ARTICLE_IMAGE_LIMIT * unit.picture)
  const topicSets = presses(plan, 'topic_ideas') + presses(plan, 'keyword_topics') + presses(plan, 'plan_month') * PLAN_MONTH_TOPIC_SETS[plan]
  const social = presses(plan, 'social_posts') * unit.social + presses(plan, 'x_posts') * unit.xPost
  return scans + articles + topicSets * unit.topics + presses(plan, 'website_read') * unit.profile + presses(plan, 'review_reply') * unit.reviewReply + social
}

export interface PlanCheckRow {
  plan: PlanId
  cycle: BillingCycle
  priceUsd: number
  budgetUsd: number
  /** Every allowance used, at the average real cost of each job. */
  typicalUsd: number
  /** Every allowance used, at the highest real cost seen for each job. */
  worstUsd: number
  typicalOk: boolean
  worstOk: boolean
}

/** Each plan at each price against the cost rule (COST_SHARE), at two sets of unit costs. */
export function planCheck(typical: UnitCosts, worst: UnitCosts): PlanCheckRow[] {
  const rows: PlanCheckRow[] = []
  for (const plan of Object.keys(PLANS) as PlanId[]) {
    for (const cycle of ['monthly', 'yearly'] as const) {
      const budgetUsd = monthlyBudgetUsd(plan, cycle)
      const typicalUsd = fullAllowanceCostUsd(plan, typical)
      const worstUsd = fullAllowanceCostUsd(plan, worst)
      rows.push({
        plan, cycle, priceUsd: monthlyValueCents(plan, cycle) / 100, budgetUsd, typicalUsd, worstUsd,
        typicalOk: typicalUsd <= budgetUsd, worstOk: worstUsd <= budgetUsd
      })
    }
  }
  return rows
}

// ---------- The same check, module by module ----------

/**
 * What one weekly run of a content reading is planned to cost: the keyword data alone (see `content_reading` in
 * USAGE_FEATURES, whose own figure is a first or monthly run).
 */
export const PLANNED_READING_WEEKLY_USD = 0.03

/**
 * What the content readings of one website cost in a month (see contentReading.ts): one first or monthly run, the
 * Brand DNA that run also writes (a website reading), and the weekly runs until the next monthly one. About $0.37 at
 * the planned costs. Readings are not measured yet, so only the Brand DNA follows the real cost of a reading.
 */
export function contentReadingMonthUsd(unit: UnitCosts): number {
  const weeklyRuns = Math.floor((READING_MONTHLY_DAYS - 1) / READING_WEEKLY_DAYS)
  return USAGE_FEATURES.content_reading.planned! + unit.profile + weeklyRuns * PLANNED_READING_WEEKLY_USD
}

/** What every use of one allowance costs in a month at `size`: the parts fullAllowanceCostUsd adds up, one by one. */
function actionCostUsd(action: ActionId, size: PlanId, unit: UnitCosts): number {
  switch (action) {
    case 'article_write': return PLANS[size].articlesPerMonth * (unit.article + ARTICLE_IMAGE_LIMIT * unit.picture)
    case 'topic_ideas':
    case 'keyword_topics': return presses(size, action) * unit.topics
    case 'plan_month': return presses(size, action) * PLAN_MONTH_TOPIC_SETS[size] * unit.topics
    case 'website_read': return presses(size, action) * unit.profile
    case 'review_reply': return presses(size, action) * unit.reviewReply
    case 'social_posts': return presses(size, action) * unit.social
    case 'x_posts': return presses(size, action) * unit.xPost
  }
}

/**
 * The part of a fully used month (see fullAllowanceCostUsd) that belongs to one module at one size:
 * - SEO & GEO Scan: every full scan and quick refresh.
 * - AI Content: every article with all its pictures, every set of topic ideas, every website reading, and the
 *   content readings (`reading` false leaves those out).
 * - Social Publish: every set of social posts and every post to X.
 * Which allowance belongs to which module is ACTION_MODULE in entitlements.ts. Review reply drafts belong to no
 * module, so they are in no module's sum.
 *
 * The content readings are counted for as many websites as the size allows: the dearest case, an account whose
 * SEO & GEO Scan works on none of them (a website the scan works on needs no reading).
 */
export function moduleAllowanceCostUsd(module: ModuleId, size: PlanId, unit: UnitCosts, reading = true): number {
  const actions = ACTION_IDS.filter(a => ACTION_MODULE[a] === module).reduce((sum, a) => sum + actionCostUsd(a, size, unit), 0)
  if (module === 'scan') return actions + SCAN_QUOTAS[size].full * unit.scanFull[size] + SCAN_QUOTAS[size].lite * unit.scanLite
  if (module === 'content' && reading) return actions + PLANS[size].siteLimit * contentReadingMonthUsd(unit)
  return actions
}

/** What a module at a size may cost us in a month, in USD: the cost rule applied to its own price. */
export const moduleBudgetUsd = (module: ModuleId, size: PlanId, cycle: BillingCycle) =>
  Math.round(modulePrice(module, size, cycle) * 100 * COST_SHARE) / 100

export interface ModuleCheckRow {
  module: ModuleId
  size: PlanId
  cycle: BillingCycle
  /** The module's price per month at this size (a yearly payer is charged 12 of them at once). */
  priceUsd: number
  budgetUsd: number
  /** Everything the module allows used, at the average real cost of each job. */
  typicalUsd: number
  /** The same, at the highest real cost seen for each job. */
  worstUsd: number
  typicalOk: boolean
  worstOk: boolean
}

/**
 * Each module at each size and price against the cost rule (COST_SHARE), at two sets of unit costs: the plan check
 * for accounts sold in modules. Only the modules a customer can buy are checked, unless others are asked for.
 */
export function modulePlanCheck(typical: UnitCosts, worst: UnitCosts, modules: readonly ModuleId[] = MODULES_ON_SALE): ModuleCheckRow[] {
  const rows: ModuleCheckRow[] = []
  for (const module of modules) {
    for (const size of Object.keys(PLANS) as PlanId[]) {
      for (const cycle of ['monthly', 'yearly'] as const) {
        const budgetUsd = moduleBudgetUsd(module, size, cycle)
        const typicalUsd = moduleAllowanceCostUsd(module, size, typical)
        const worstUsd = moduleAllowanceCostUsd(module, size, worst)
        rows.push({
          module, size, cycle, priceUsd: modulePrice(module, size, cycle), budgetUsd, typicalUsd, worstUsd,
          typicalOk: typicalUsd <= budgetUsd, worstOk: worstUsd <= budgetUsd
        })
      }
    }
  }
  return rows
}

// ---------- Alarms ----------

/** A day counts as a spike when it is at least this many times the usual day, and at least this many dollars. */
export const SPIKE_FACTOR = 3
export const SPIKE_MIN_USD = 5
/** `earlier`: the days before, oldest first. Needs three of them to know what "usual" is. */
export function isCostSpike(day: number, earlier: number[]): boolean {
  if (earlier.length < 3 || day < SPIKE_MIN_USD) return false
  const usual = earlier.reduce((a, b) => a + b, 0) / earlier.length
  return day >= usual * SPIKE_FACTOR
}

/** One alert in plain words. Used in the email to the super admins and on the Costs page. */
export function costAlertText(a: { kind: 'over_budget' | 'watch' | 'spike' | 'bill_gap'; period: string; detail: Record<string, unknown> }): string {
  const d = a.detail
  const usd = (n: unknown) => `$${(Number(n) || 0).toFixed(2)}`
  const pct = (n: unknown) => `${Math.round((Number(n) || 0) * 100)}%`
  const who = `${d.email ?? 'A customer'} (${typeof d.plan === 'string' && d.plan in PLANS ? PLANS[d.plan as PlanId].name : d.plan}, ${d.cycle})`
  switch (a.kind) {
    case 'over_budget': return `${who} is over budget in ${a.period}: ${usd(d.costUsd)} spent against ${usd(d.budgetUsd)} (${pct(d.share)}).`
    case 'watch': return `${who} has used ${pct(d.share)} of the budget in ${a.period}: ${usd(d.costUsd)} of ${usd(d.budgetUsd)}.`
    case 'spike': return `Spending jumped on ${a.period}: ${usd(d.costUsd)} in one day, against a usual ${usd(d.usualUsd)}.`
    case 'bill_gap': return `${d.provider} charged ${usd(d.billedUsd)} where we recorded ${usd(d.recordedUsd)} (${String(d.from).slice(0, 10)} to ${String(d.to).slice(0, 10)}). Some spending is not being recorded, or was recorded twice.`
  }
}

/** A gap between a provider's bill and our records is worth a look above 5 cents and 5% of the bill. */
export const billGap = (billedUsd: number, recordedUsd: number) => {
  const gap = billedUsd - recordedUsd
  return { gap, flagged: Math.abs(gap) > Math.max(0.05, Math.abs(billedUsd) * 0.05) }
}

// ---------- Our records against OpenRouter's own figure for each day ----------

/**
 * Where one UTC day stands when OpenRouter's figure for this project is set against ours.
 * `open`: the day is not over, and OpenRouter only reports a day once it has ended. `waiting`: over, but OpenRouter's
 * figures were last read before it ended. `before`: before our own records began. `partial`: our records began during
 * this day. `match` and `gap`: a full day on both sides, the only kind that can be compared.
 */
export type ActivityDayState = 'open' | 'waiting' | 'before' | 'partial' | 'match' | 'gap'
/** Days are UTC dates ('2026-12-08'). `readDay` is the day OpenRouter's figures were last read, which covers the days before it. */
export function activityDayState(d: { day: string; today: string; readDay: string | null; firstRecordedDay: string | null; billedUsd: number | null; recordedUsd: number }): ActivityDayState {
  if (d.day >= d.today) return 'open'
  if (!d.readDay || d.day >= d.readDay) return 'waiting'
  if (!d.firstRecordedDay || d.day < d.firstRecordedDay) return 'before'
  if (d.day === d.firstRecordedDay) return 'partial'
  return billGap(d.billedUsd ?? 0, d.recordedUsd).flagged ? 'gap' : 'match'
}
