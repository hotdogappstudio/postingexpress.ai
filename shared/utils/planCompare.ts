import type { BlogPlatform } from '../types/content'
import { BLOG_PLATFORM_LIVE, BLOG_PLATFORM_NAMES } from './blogPlatforms'
import type { ModuleId } from './entitlements'
import { aiQuestionsAsked } from './moduleFeatures'
import { MODULES, moduleOnSale, modulePrice } from './modules'
import { fillPhrase, phrase, type Say } from './phrases'
import { ACTION_LIMITS, AI_ASSISTANTS, AI_SCAN_LIMITS, KEYWORD_LIMITS, PLANS, SCAN_QUOTAS, planFeatures, planIncludes, type BillingCycle, type PlanId } from './plans'
import { listInWords } from './wordList'

/**
 * The compare chart of the Pricing page (app/components/PlanCompare.vue): every function is one row, every plan one
 * column. A cell is a tick (true), a cross (false), or the plan's own number in words ("12", "Up to 3").
 *
 * It says the same as the pricing cards (planFeatures in plans.ts), one fact per row instead of one sentence for
 * several, and it reads the same numbers, so the two cannot disagree (scripts/test-usage.mjs holds them against each
 * other). The rows that are a tick on every plan are things every paid plan really has today: nothing here is
 * limited by plan anywhere else in the code.
 *
 * `say` puts a label into words. Left out, the chart is in English; the page hands over tx().
 */
export type PlanCompareCell = boolean | string
export interface PlanCompareRow { label: string; cells: Record<PlanId, PlanCompareCell> }
export interface PlanCompareGroup { title: string; rows: PlanCompareRow[] }

/** The blogs and shops articles are published to, in the order the website names them. Only the ones switched on are named. */
const PUBLISH_ORDER: BlogPlatform[] = ['shopify', 'wix', 'wordpress', 'cafe24', 'shopline']

/**
 * Where a pricing card names the AI assistants there are to pick from ("Choose from ChatGPT, Gemini…"): its fifth
 * row. The chart shows that row of the smallest plan's card, so the names are written in one place (planFeatures)
 * and the chart follows when an assistant is added.
 */
const ASSISTANTS_CARD_ROW = 4

export const planComparison = (say: Say = fillPhrase): PlanCompareGroup[] => {
  const ids = Object.keys(PLANS) as PlanId[]
  const each = (cell: (id: PlanId) => PlanCompareCell) => Object.fromEntries(ids.map(id => [id, cell(id)])) as Record<PlanId, PlanCompareCell>
  const everyPlan = each(() => true)
  const topPlan = each(id => id === 'agency')
  // "1" for one, "Up to 3" for several: the words the pricing cards use ("up to 3 AI assistants", "Up to 2 websites").
  const upTo = (count: number) => count > 1 ? say(phrase('Up to {count}'), { count }) : String(count)
  // A plan that asks every assistant there is says "All 6", like its card ("asks all 6 AI assistants").
  const assistants = (count: number) => count >= AI_ASSISTANTS ? say(phrase('All {count}'), { count }) : upTo(count)
  const platforms = listInWords(PUBLISH_ORDER.filter(p => BLOG_PLATFORM_LIVE[p]).map(p => BLOG_PLATFORM_NAMES[p]), say)
  return [
    {
      title: say(phrase('Scans')),
      rows: [
        { label: say(phrase('Full scans per month')), cells: each(id => String(SCAN_QUOTAS[id].full)) },
        { label: say(phrase('Quick refreshes per month')), cells: each(id => String(SCAN_QUOTAS[id].lite)) },
        { label: say(phrase('SEO & GEO optimization suggestions')), cells: everyPlan }
      ]
    },
    {
      title: say(phrase('AI visibility')),
      rows: [
        // The AI check is part of a full scan, so there are as many of them as full scans.
        { label: say(phrase('AI visibility checks per month, one in every full scan')), cells: each(id => String(SCAN_QUOTAS[id].full)) },
        { label: say(phrase('AI assistants asked in each check')), cells: each(id => assistants(AI_SCAN_LIMITS[id].engines)) },
        { label: say(phrase('Customer questions asked to each AI assistant')), cells: each(id => String(AI_SCAN_LIMITS[id].questions)) },
        // On every plan the owner picks which assistants a scan asks, so every plan has a tick.
        { label: planFeatures(ids[0]!, say)[ASSISTANTS_CARD_ROW]!.text, cells: everyPlan }
      ]
    },
    {
      title: say(phrase('AI articles')),
      rows: [
        { label: say(phrase('Articles per month')), cells: each(id => String(PLANS[id].articlesPerMonth)) },
        { label: say(phrase('Each article written for both SEO & GEO')), cells: everyPlan },
        { label: say(phrase('A cover picture with every article')), cells: everyPlan },
        { label: say(phrase('Autopilot plans, writes and publishes your articles')), cells: everyPlan },
        { label: say(phrase('Publish straight to {platforms}'), { platforms }), cells: everyPlan }
      ]
    },
    {
      title: say(phrase('Analysis')),
      rows: [
        { label: say(phrase('Keyword analysis: your top Google rankings')), cells: each(id => say(phrase('Top {count}'), { count: KEYWORD_LIMITS[id].ranked })) },
        { label: say(phrase('Keyword analysis: keywords to target')), cells: each(id => upTo(KEYWORD_LIMITS[id].planMax)) },
        { label: say(phrase('Backlink analysis: total links, referring domains & top linking sites')), cells: each(id => planIncludes(id, 'backlinks')) },
        { label: say(phrase('Target audience personas')), cells: each(id => planIncludes(id, 'personas')) },
        { label: say(phrase('UX suggestions')), cells: each(id => planIncludes(id, 'ux')) }
      ]
    },
    {
      title: say(phrase('Account and support')),
      rows: [
        { label: say(phrase('Websites connected')), cells: each(id => upTo(PLANS[id].siteLimit)) },
        { label: say(phrase('Team seats')), cells: each(id => String(PLANS[id].seatLimit)) },
        { label: say(phrase('Dedicated onboarding specialist')), cells: topPlan },
        { label: say(phrase('API & custom CMS webhooks')), cells: topPlan },
        { label: say(phrase('7-day free trial')), cells: everyPlan }
      ]
    }
  ]
}

/**
 * The compare chart once the product is sold in modules (app/components/ModuleCompare.vue): one group for each
 * module on sale, then what comes with the account. A column is a size (Explore, Growth, Accelerate), and every
 * number is read with that size from the table the server enforces it with, the way moduleFeatures does for the
 * lists of the price picker (scripts/test-module-pages.mjs holds the two against each other).
 *
 * A module's first row is its price per month at each size. `money` writes a price in dollars and `count` a number
 * (1,440) the way the page does; left out, both are written the English way.
 * `note` is one line shown under a group: under SEO & GEO Scan, why its price grows with its size.
 */
export interface ModuleCompareGroup extends PlanCompareGroup { module: ModuleId | null; note?: string }

export const moduleComparison = (
  cycle: BillingCycle, say: Say = fillPhrase,
  money: (usd: number) => string = usd => `$${usd}`, count: (n: number) => string = n => n.toLocaleString('en-US')
): ModuleCompareGroup[] => {
  const ids = Object.keys(PLANS) as PlanId[]
  const each = (cell: (id: PlanId) => PlanCompareCell) => Object.fromEntries(ids.map(id => [id, cell(id)])) as Record<PlanId, PlanCompareCell>
  const everySize = each(() => true)
  const topSize = each(id => id === 'agency')
  const upTo = (n: number) => n > 1 ? say(phrase('Up to {count}'), { count: n }) : String(n)
  const assistants = (n: number) => n >= AI_ASSISTANTS ? say(phrase('All {count}'), { count: n }) : upTo(n)
  const platforms = listInWords(PUBLISH_ORDER.filter(p => BLOG_PLATFORM_LIVE[p]).map(p => BLOG_PLATFORM_NAMES[p]), say)
  const price = (module: ModuleId): PlanCompareRow => ({
    label: cycle === 'yearly' ? say(phrase('Price per month, billed yearly')) : say(phrase('Price per month')),
    cells: each(id => money(modulePrice(module, id, cycle)))
  })
  // Each module works on as many websites, and for as many people, as its own size has.
  const cover = (): PlanCompareRow[] => [
    { label: say(phrase('Websites it works on')), cells: each(id => upTo(PLANS[id].siteLimit)) },
    { label: say(phrase('Team seats')), cells: each(id => String(PLANS[id].seatLimit)) }
  ]
  const small = ids[0]!
  const large = ids[ids.length - 1]!
  const groups: ModuleCompareGroup[] = [
    {
      module: 'scan', title: MODULES.scan.name,
      rows: [
        price('scan'),
        { label: say(phrase('Full scans per month')), cells: each(id => String(SCAN_QUOTAS[id].full)) },
        { label: say(phrase('Quick refreshes per month')), cells: each(id => String(SCAN_QUOTAS[id].lite)) },
        { label: say(phrase('AI visibility checks per month, one in every full scan')), cells: each(id => String(SCAN_QUOTAS[id].full)) },
        { label: say(phrase('AI assistants asked in each check')), cells: each(id => assistants(AI_SCAN_LIMITS[id].engines)) },
        { label: say(phrase('Customer questions asked to each AI assistant')), cells: each(id => String(AI_SCAN_LIMITS[id].questions)) },
        { label: say(phrase('AI questions asked in each full scan')), cells: each(id => count(aiQuestionsAsked(id).perScan)) },
        { label: say(phrase('AI questions asked per month')), cells: each(id => count(aiQuestionsAsked(id).perMonth)) },
        { label: planFeatures(small, say)[ASSISTANTS_CARD_ROW]!.text, cells: everySize },
        { label: say(phrase('SEO & GEO optimization suggestions')), cells: everySize },
        { label: say(phrase('Keyword analysis: your top Google rankings')), cells: each(id => say(phrase('Top {count}'), { count: KEYWORD_LIMITS[id].ranked })) },
        { label: say(phrase('Keyword analysis: keywords to target')), cells: each(id => upTo(KEYWORD_LIMITS[id].planMax)) },
        { label: say(phrase('Backlink analysis: total links, referring domains & top linking sites')), cells: each(id => planIncludes(id, 'backlinks')) },
        { label: say(phrase('Competitor gap: the Google keywords your competitors are found for and you are not')), cells: each(id => planIncludes(id, 'rivals')) },
        { label: say(phrase('UX suggestions')), cells: each(id => planIncludes(id, 'ux')) },
        ...cover()
      ],
      note: say(phrase('Every question we ask an AI assistant is paid for. An {small} scan asks {smallAsks}, an {large} scan asks {largeAsks}, and {large} runs {largeScans} scans a month instead of {smallScans}. That is why the price differs.'), {
        small: PLANS[small].name, smallAsks: count(aiQuestionsAsked(small).perScan), smallScans: count(SCAN_QUOTAS[small].full),
        large: PLANS[large].name, largeAsks: count(aiQuestionsAsked(large).perScan), largeScans: count(SCAN_QUOTAS[large].full)
      })
    },
    {
      module: 'content', title: MODULES.content.name,
      rows: [
        price('content'),
        { label: say(phrase('Articles per month')), cells: each(id => String(PLANS[id].articlesPerMonth)) },
        { label: say(phrase('Each article written for both SEO & GEO')), cells: everySize },
        { label: say(phrase('A cover picture with every article')), cells: everySize },
        { label: say(phrase('Autopilot plans, writes and publishes your articles')), cells: everySize },
        { label: say(phrase('Publish straight to {platforms}'), { platforms }), cells: everySize },
        { label: say(phrase('Target audience personas')), cells: each(id => planIncludes(id, 'personas')) },
        ...cover()
      ]
    },
    {
      module: 'social', title: MODULES.social.name,
      rows: [
        price('social'),
        { label: say(phrase('Sets of social posts per month, one set for each article')), cells: each(id => String(ACTION_LIMITS.social_posts.plans[id])) },
        { label: say(phrase('Posts to X per month')), cells: each(id => String(ACTION_LIMITS.x_posts.plans[id])) },
        ...cover()
      ]
    },
    {
      module: null, title: say(phrase('Account and support')),
      rows: [
        { label: say(phrase('Dedicated onboarding specialist')), cells: topSize },
        { label: say(phrase('API & custom CMS webhooks')), cells: topSize },
        { label: say(phrase('7-day free trial')), cells: everySize }
      ]
    }
  ]
  // A module that is not sold yet is not advertised.
  return groups.filter(g => !g.module || moduleOnSale(g.module))
}
