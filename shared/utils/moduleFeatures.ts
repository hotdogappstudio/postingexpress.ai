import type { BlogPlatform } from '../types/content'
import { BLOG_PLATFORM_LIVE, BLOG_PLATFORM_NAMES } from './blogPlatforms'
import type { ModuleId } from './entitlements'
import { MODULES, moduleOnSale, type ModulePick } from './modules'
import { fillPhrase, phrase, type Say } from './phrases'
import { ACTION_LIMITS, AI_SCAN_LIMITS, PLANS, SCAN_QUOTAS, TRIAL_QUOTA, inBold, planFeatures, planIncludes, type PlanFeature, type PlanId } from './plans'
import { TRIAL_ARTICLES, TRIAL_IDEA_REQUESTS, TRIAL_IMAGE_LIMIT } from './schemas'
import { listInWords } from './wordList'

/**
 * What each module includes at each size, as the rows of a list: the module version of the pricing cards
 * (planFeatures in plans.ts). Shown under a ticked module of the price picker (app/components/PricingCards.vue).
 *
 * Nothing is typed in here. Every number is read from the table the server enforces it with, with the size of the
 * module the thing belongs to (see entitlements.ts): scans, the AI check, keyword and backlink analysis, Competitor
 * gap and UX suggestions belong to SEO & GEO Scan; articles, their pictures, Autopilot, publishing and the target
 * audience to AI Content; posts to Social Publish. The rows the plan cards have too are taken from planFeatures
 * itself, so a sentence is written once and the two can never say different things
 * (scripts/test-module-pages.mjs holds them against each other).
 *
 * `say` puts a row into words. Left out, the rows are in English; a page hands over tx().
 */
export interface ModuleFeature extends PlanFeature {
  /**
   * True for what comes with the account, not with the module: the perks of the Accelerate size. An account has
   * them when any module it holds is Accelerate (`account` in entitlements.ts), so a page that knows the whole pick
   * can tick them on every list.
   */
  account?: boolean
}

/** The rows of a plan card (planFeatures), by what they say. A test checks each still is the row it is named after. */
const CARD_ROW = { scans: 0, aiChecks: 2, aiCheckSize: 3, assistants: 4, suggestions: 5, backlinks: 6, keywords: 7, seats: 10, onboarding: 11, api: 12 } as const

/** The blogs and shops articles are published to, in the order the website names them. Only the ones switched on are named. */
const PUBLISH_ORDER: BlogPlatform[] = ['shopify', 'wix', 'wordpress', 'cafe24', 'shopline']

export const moduleFeatures = (module: ModuleId, size: PlanId, say: Say = fillPhrase): ModuleFeature[] => {
  const card = planFeatures(size, say)
  const p = PLANS[size]
  // The extras of the bigger sizes (PLAN_EXTRAS), each on the list of the module it belongs to (EXTRA_MODULE).
  const has = { backlinks: planIncludes(size, 'backlinks'), rivals: planIncludes(size, 'rivals'), ux: planIncludes(size, 'ux'), personas: planIncludes(size, 'personas') }
  const top = size === 'agency'
  const row = (text: string, included = true, account = false): ModuleFeature => (account ? { text, included, account } : { text, included })
  // Each module works on as many websites, and for as many people, as its own size has.
  const tail: ModuleFeature[] = [
    row(p.siteLimit > 1 ? say(phrase('Works on up to **{count} websites**'), { count: p.siteLimit }) : say(phrase('Works on **1 website**'))),
    card[CARD_ROW.seats]!,
    row(card[CARD_ROW.onboarding]!.text, top, true),
    row(card[CARD_ROW.api]!.text, top, true)
  ]
  if (module === 'scan') {
    return [
      card[CARD_ROW.scans]!,
      card[CARD_ROW.aiChecks]!,
      card[CARD_ROW.aiCheckSize]!,
      card[CARD_ROW.assistants]!,
      card[CARD_ROW.suggestions]!,
      card[CARD_ROW.keywords]!,
      row(card[CARD_ROW.backlinks]!.text, has.backlinks),
      row(say(phrase('**Competitor gap**: the Google keywords your competitors are found for and you are not')), has.rivals),
      row(inBold(say(phrase('UX suggestions'))), has.ux),
      ...tail
    ]
  }
  if (module === 'content') {
    const platforms = listInWords(PUBLISH_ORDER.filter(b => BLOG_PLATFORM_LIVE[b]).map(b => BLOG_PLATFORM_NAMES[b]), say)
    return [
      row(say(phrase('**{count} articles** per month, each written for both SEO & GEO'), { count: p.articlesPerMonth })),
      row(say(phrase('A cover picture with every article'))),
      row(say(phrase('Autopilot plans, writes and publishes your articles'))),
      row(say(phrase('Publish straight to {platforms}'), { platforms })),
      row(inBold(say(phrase('Target audience personas'))), has.personas),
      ...tail
    ]
  }
  return [
    row(say(phrase('**{count} sets of social posts** per month, one set for each article'), { count: ACTION_LIMITS.social_posts.plans[size] })),
    row(say(phrase('**{count} posts to X** per month'), { count: ACTION_LIMITS.x_posts.plans[size] })),
    ...tail
  ]
}

/**
 * How many questions SEO & GEO Scan asks the AI assistants at a size: in one full scan (every assistant it may ask,
 * times the customer questions each is asked), and in a month (times the full scans of a month). Each question is
 * asked at least twice to measure it (see AI_SCAN_LIMITS), so the requests we pay for are at least double this.
 */
export const aiQuestionsAsked = (size: PlanId): { perScan: number; perMonth: number } => {
  const perScan = AI_SCAN_LIMITS[size].engines * AI_SCAN_LIMITS[size].questions
  return { perScan, perMonth: perScan * SCAN_QUOTAS[size].full }
}

/**
 * What a 7-day free trial includes, from the tables the server counts it with: the trial's scans (TRIAL_QUOTA) need
 * SEO & GEO Scan, the trial's articles (TRIAL_ARTICLES, TRIAL_IMAGE_LIMIT, the trial number of "Suggest topics")
 * need AI Content. The sentences below are written for these numbers (one scan, one refresh, one picture, several
 * articles); the test fails if a number changes, so the words are changed with it.
 */
export const MODULE_TRIAL = {
  full: TRIAL_QUOTA.full, lite: TRIAL_QUOTA.lite, articles: TRIAL_ARTICLES, pictures: TRIAL_IMAGE_LIMIT, ideas: TRIAL_IDEA_REQUESTS
} as const

/** What the trial of one module gives, as one sentence. Nothing is said of Social Publish: it has no trial of its own. */
export const moduleTrialLine = (module: 'scan' | 'content', say: Say = fillPhrase): string =>
  module === 'scan'
    ? say(phrase('{full} full scan and {lite} quick refresh of your website. About half of the report is readable during the trial, and all of it opens once SEO & GEO Scan is paid.'), { full: MODULE_TRIAL.full, lite: MODULE_TRIAL.lite })
    : say(phrase('{articles} AI articles for your website, each with {pictures} cover picture, and {ideas} sets of topic ideas.'), { articles: MODULE_TRIAL.articles, pictures: MODULE_TRIAL.pictures, ideas: MODULE_TRIAL.ideas })

/** The trial of a pick: one line for each module picked that is on sale, with the module's name. */
export const pickTrialLines = (pick: ModulePick, say: Say = fillPhrase): { module: 'scan' | 'content'; name: string; text: string }[] =>
  (['scan', 'content'] as const)
    .filter(m => !!pick[m] && moduleOnSale(m))
    .map(m => ({ module: m, name: MODULES[m].name, text: moduleTrialLine(m, say) }))
