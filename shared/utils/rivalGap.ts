// Competitor gap: the keywords a rival website is found for on Google, and the customer's website is not.
// The rivals are the competitors the owner named in the survey before a full scan (see scanSurvey.ts). The keyword
// provider looks a website up by its address, so only the competitors given as a website address can be compared.
// The lookup itself is in server/services/scan/dataforseo.ts (getRivalGap). This file holds the rules, so they can
// be tested without the provider.
import type { RivalGapRow } from '../types/scan'
import { cleanCompetitor, isWebsiteAddress } from './scanSurvey'

/** How many keywords are asked for each rival. The provider charges for every row it returns. */
export const RIVAL_GAP_ROWS = 20
/**
 * Only keywords the rival is found for within this many results: Google's first two pages. Measured on
 * 28 December 2026: without it, a rival's list opened with words it stands 36th or 77th for ("Father's Day",
 * "Hong Kong Park"), which nobody gains anything from.
 */
export const RIVAL_GAP_MAX_RANK = 20

const bare = (host: string) => host.trim().toLowerCase().replace(/^www\./, '')

/**
 * The named competitors, sorted into the websites that can be compared and the ones that cannot (a name without a
 * website address). The website's own address is not its rival.
 */
export function rivalSites(competitors: readonly string[], host: string): { sites: string[]; named: string[] } {
  const own = bare(host)
  const sites: string[] = []
  const named: string[] = []
  for (const raw of competitors) {
    const name = cleanCompetitor(raw)
    if (!name) continue
    if (!isWebsiteAddress(name)) named.push(name)
    else if (bare(name) !== own && !sites.includes(bare(name))) sites.push(bare(name))
  }
  return { sites, named }
}

/** A keyword as it is compared: "香港 公園" and "香港公園" are one search, and so are "Hong-Kong park" and "hong kong park". */
const keyOf = (keyword: string) => keyword.toLowerCase().replace(/[\s\-_.]+/g, '')

/**
 * A rival's own name as people search it: "semrush" and "semrushcom" for semrush.com. Only a search that is exactly
 * the name is left out. A keyword that merely holds it stays, because a rival's name can be an everyday word: every
 * keyword with "seo" in it would go for the rival seo.ai.
 */
const namesOf = (site: string) => [keyOf(bare(site).split('.')[0] ?? ''), keyOf(bare(site))].filter(Boolean)

/**
 * One list from what each rival is found for:
 * - a search for a rival's own name is left out: nobody wins that one from them;
 * - a keyword found for several rivals, or written twice with and without a space, is listed once, with the rival
 *   that stands best for it;
 * - the most searched first, and for the same number of searches the one where the rival stands best.
 */
export function rivalGapRows(found: readonly { rival: string; rows: readonly RivalGapRow[] }[]): RivalGapRow[] {
  const names = new Set(found.flatMap(f => namesOf(f.rival)))
  const best = new Map<string, RivalGapRow>()
  for (const { rows } of found) {
    for (const row of rows) {
      const key = keyOf(row.keyword)
      if (!key || !(row.rank > 0) || names.has(key)) continue
      const kept = best.get(key)
      if (!kept || row.rank < kept.rank) best.set(key, kept ? { ...row, volume: row.volume ?? kept.volume } : row)
    }
  }
  return [...best.values()].sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1) || a.rank - b.rank)
}
