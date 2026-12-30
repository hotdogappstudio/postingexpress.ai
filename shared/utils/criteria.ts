import { phrase } from './phrases'

export interface ScanCriterion {
  id: string
  name: string
  checks: string
  icon: string
}

// Every website is scored 0–10 on the same 8 SEO and 8 GEO checks (see server/services/scan/score.ts).
export const seoCriteria: ScanCriterion[] = [
  { id: 'titles', name: phrase('Page titles & descriptions'), checks: phrase('Every page has a clear title and a short summary for Google'), icon: 'list' },
  { id: 'speed', name: phrase('Page speed'), checks: phrase('Pages open in under 3 seconds on a phone'), icon: 'clock' },
  { id: 'mobile', name: phrase('Mobile friendliness'), checks: phrase('Text, buttons and menus are easy to use on a phone'), icon: 'home' },
  { id: 'errors', name: phrase('Broken links & 4XX errors'), checks: phrase('No missing pages or links that lead nowhere'), icon: 'link' },
  { id: 'https', name: phrase('Secure connection (HTTPS)'), checks: phrase('Your website shows the padlock in the browser'), icon: 'lock' },
  { id: 'headings', name: phrase('Headings & page structure'), checks: phrase('Each page has one main heading and tidy sections'), icon: 'pen' },
  { id: 'images', name: phrase('Image descriptions'), checks: phrase('Photos have short descriptions Google can read'), icon: 'eye' },
  { id: 'indexing', name: phrase('Sitemap & Google indexing'), checks: phrase('Google can find and list all your important pages'), icon: 'search' }
]

export const geoCriteria: ScanCriterion[] = [
  { id: 'mentions', name: phrase('AI assistant mentions'), checks: phrase('The AI assistants you chose recommend you'), icon: 'chat' },
  { id: 'crawlers', name: phrase('AI crawler access'), checks: phrase('AI assistants are allowed to read your website'), icon: 'shield' },
  { id: 'schema', name: phrase('Structured business data'), checks: phrase('Your products, prices and services are labelled for Google and AI'), icon: 'settings' },
  { id: 'answers', name: phrase('Answer-ready content'), checks: phrase('Pages answer the questions customers ask AI'), icon: 'sparkle' },
  { id: 'details', name: phrase('Business details'), checks: phrase('Name, address and opening hours match everywhere'), icon: 'home' },
  { id: 'reviews', name: phrase('Reviews & trusted mentions'), checks: phrase('Other trusted websites talk about you'), icon: 'star' },
  { id: 'freshness', name: phrase('Fresh content'), checks: phrase('You publish new, useful articles every month'), icon: 'chart' },
  { id: 'languages', name: phrase('Local language content'), checks: phrase('Customers can read about you in their own language'), icon: 'globe' }
]

export const checkStatus = (score: number): 'good' | 'fair' | 'poor' => score >= 8 ? 'good' : score >= 5 ? 'fair' : 'poor'

/**
 * How much a check counts towards its score out of 100. Every check counts once, except structured data, which
 * counts half (the owner's decision, 28 December 2026). Microsoft says structured data helps its AI read a page,
 * Google says its AI answers do not need it, and the other assistants have said nothing either way. The check itself
 * is still marked out of 10.
 */
const CHECK_WEIGHT: Record<string, number> = { schema: 0.5 }
export const checkWeight = (id: string) => CHECK_WEIGHT[id] ?? 1

/** The score out of 100 of a list of checks, each marked out of 10 and counted by its weight. */
export function scoreOutOf100(checks: { id: string; score: number }[]) {
  const most = checks.reduce((sum, c) => sum + checkWeight(c.id) * 10, 0)
  return most ? Math.round(checks.reduce((sum, c) => sum + checkWeight(c.id) * c.score, 0) / most * 100) : 0
}

/**
 * The rules a scan's scores are worked out by. A scan keeps the number in `scores.rules`. A finished scan is never
 * scored again, so an older one keeps the score of its own rules, and two scores are only compared when their
 * rules are the same (see scoreRules).
 * - 1 (scans with no number): every check counted the same, and an llms.txt file added a point to "AI crawler access".
 * - 2 (28 December 2026): structured data counts half (see CHECK_WEIGHT), and an llms.txt file adds nothing.
 */
export const SCORE_RULES = 2
export const scoreRules = (scores: { rules?: number } | null | undefined) => scores?.rules ?? 1

/**
 * Points still to gain on the Google checks, from the website health score. Each of the eight checks is worth 10
 * (by its weight, see checkWeight) and the health score is the share of those 80 points the website has, so the
 * points are read back from it: 90 is 8 points to gain. Read from the score and not from the checks, because a
 * free-trial report hides half of its checks behind made-up ones while the score stays real.
 *
 * `scores.issues` of a scan is another number: it counts the AI checks as well, for the report as a whole.
 */
export const googlePointsToGain = (healthScore: number) =>
  Math.round((100 - healthScore) * seoCriteria.reduce((sum, c) => sum + checkWeight(c.id) * 10, 0) / 100)
