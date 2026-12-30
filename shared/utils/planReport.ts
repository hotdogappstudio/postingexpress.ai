import type { BacklinkData, KeywordData, ScanReport } from '../types/scan'
import { fillPhrase, phrase, type Say } from './phrases'
import { KEYWORD_LIMITS, RANKED_KEYWORDS_BEFORE_LIMITS, planIncludes, plansWith, type PlanExtra, type PlanId } from './plans'

/** The plan extras that are part of a scan report. (The third one, personas, belongs to Brand DNA.) */
const REPORT_EXTRAS = ['backlinks', 'ux', 'rivals'] as const satisfies readonly PlanExtra[]

/** The report parts a plan leaves out. A scan on that plan does not collect or write them (see scan/run.ts). */
export const reportExtrasNotIn = (plan: PlanId): PlanExtra[] => REPORT_EXTRAS.filter(x => !planIncludes(plan, x))

/**
 * What stands in for backlink data the plan does not include. `reason` is shown where the numbers would be.
 * `say` puts the usual reason into words: left out it is in English, the server hands over sayFor(event) when it
 * answers a customer. A `reason` that is handed over is shown as it is.
 */
export const backlinksNotInPlan = (reason?: string, say: Say = fillPhrase): BacklinkData => ({
  available: false,
  reason: reason ?? say(phrase('Backlink analysis is part of the {plans} plans.'), { plans: plansWith('backlinks', say) }),
  backlinks: null, referringDomains: null, rank: null, brokenBacklinks: null, nofollowShare: null, anchors: [], topDomains: []
})

/**
 * A report as the account on `plan` may read it. Applied on every read (see getScan), so it also covers reports made
 * before a part left the plan, and reports made on a bigger plan the account has since left: the part is taken out
 * before the report leaves the server.
 * `notInPlan` lists what is missing, whether this plan leaves it out or the scan itself ran without it.
 * The keyword lists are cut to the plan's size the same way (see KEYWORD_LIMITS). Both are stored best first (ranked
 * keywords by search volume, the keyword plan by value), so the ones kept are the top ones.
 * The stored report is never changed, and a report with nothing to take out is returned as it is.
 * `say` puts the reason shown in place of the backlink numbers into words (English when left out).
 */
export function reportForPlan(report: ScanReport, plan: PlanId, say: Say = fillPhrase): ScanReport {
  const limits = KEYWORD_LIMITS[plan]
  const missing = reportExtrasNotIn(plan)
  const notInPlan = [...new Set([...(report.notInPlan ?? []), ...missing])]
  // Older reports may lack a part, so nothing here assumes the lists exist.
  const ranked = report.keywords?.ranked ?? []
  const planned = report.analysis?.seo?.keywords ?? []
  const cutRanked = ranked.length > limits.ranked
  const cutPlanned = planned.length > limits.planMax
  if (!notInPlan.length && !cutRanked && !cutPlanned) return report

  const { seo, geo } = report.analysis
  const out: ScanReport = { ...report, analysis: { ...report.analysis } }
  if (notInPlan.length) out.notInPlan = notInPlan
  if (notInPlan.includes('backlinks')) {
    // On a plan that includes it, the scan ran before the account moved up: a new scan brings the numbers.
    out.backlinks = backlinksNotInPlan(missing.includes('backlinks') ? undefined : say(phrase('This scan ran on a plan without backlink analysis. Run a new scan to see your backlinks.')), say)
    if (geo) {
      const { backlinks: _left, ...rest } = geo
      out.analysis.geo = rest
    }
  }
  if (notInPlan.includes('ux') && seo) {
    const { ux: _left, ...rest } = seo
    out.analysis.seo = rest
  }
  // Competitor gap has no stand-in: without it the page says it is part of a bigger plan, or asks for a new scan.
  if (notInPlan.includes('rivals')) delete out.rivalGap
  if (cutRanked) out.keywords = { ...report.keywords, ranked: ranked.slice(0, limits.ranked) }
  if (cutPlanned && out.analysis.seo) out.analysis.seo = { ...out.analysis.seo, keywords: planned.slice(0, limits.planMax) }
  return out
}

/**
 * How many keywords the website ranks for, as shown on the dashboard: "7", or "10+" when the list is full, because
 * then there may be more than the plan measures. A report from before the plans had limits was full at 30.
 */
export const rankedKeywordsText = (k: KeywordData, plan: PlanId): string => {
  const full = Math.min(k.rankedLimit ?? RANKED_KEYWORDS_BEFORE_LIMITS, KEYWORD_LIMITS[plan].ranked)
  return `${k.ranked.length}${k.ranked.length >= full ? '+' : ''}`
}
