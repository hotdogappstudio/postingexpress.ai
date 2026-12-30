/**
 * "Your best chances on Google", on the Google Search tab: the search words Google already shows a website for, near
 * the top but not at it, each with the page Google shows. Those are the words where a better page pays back soonest.
 *
 * The rows come straight from the owner's Google Search Console and are put in order by the rule below: no AI reads
 * them and nothing is saved. That is on purpose. The privacy policy promises that Search Console data is only shown
 * in the dashboard, is not kept in the database and is not handed to the AI model, so the scan's keyword plan
 * ("Keyword ideas") must never be fed with it.
 *
 * Plain logic with no Google and no database in it, so it can be tested on its own (scripts/test-insights.mjs).
 */
import type { SearchChance } from '../types/google'

/** From the lower half of page one to the end of page three: close enough that a better page can move it up. */
export const CHANCE_POSITION = { from: 5, to: 30 } as const
/** Shown fewer times than this in the 28 days, and a position is one or two chance sightings, not a place on Google. */
export const CHANCE_MIN_SHOWN = 5
/** How many rows the card shows. */
export const CHANCE_ROWS = 10

/**
 * The best chances among Search Console's rows of a search word with a page.
 * Google can show several pages of a website for one search word. The word is judged by the page shown most often
 * (the better placed one when two were shown equally), because that is the page to work on. The words that are shown
 * most come first, and of two shown equally the one nearer the top.
 */
export function bestChances(rows: SearchChance[], keep: number = CHANCE_ROWS): SearchChance[] {
  const mainPage = new Map<string, SearchChance>()
  for (const row of rows) {
    const held = mainPage.get(row.query)
    if (!held || row.impressions > held.impressions || (row.impressions === held.impressions && row.position < held.position)) mainPage.set(row.query, row)
  }
  return [...mainPage.values()]
    .filter(r => r.position >= CHANCE_POSITION.from && r.position <= CHANCE_POSITION.to && r.impressions >= CHANCE_MIN_SHOWN)
    .sort((a, b) => b.impressions - a.impressions || a.position - b.position)
    .slice(0, keep)
}
