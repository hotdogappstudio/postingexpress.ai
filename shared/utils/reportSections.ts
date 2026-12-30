import { fillPhrase, phrase, type PhraseValues } from './phrases'
import type { PlanExtra } from './plans'

/**
 * The five parts of a full report, in the order the report page and the PDF show them: first what we measured, then
 * what to do about it in three levels (by where the work is done), then the background to look things up in.
 * The first part holds no advice at all: every suggestion, the scan's top fixes included, is in one of the levels.
 *
 * - label: the short name in the report's bar.
 * - title: the heading of the part. Level 1 names the tool the website is built with when the scan found it
 *   (see partTitle).
 * - blurb: one line under the heading.
 */
/**
 * "Internal links to add" (Level 1). The scan's analysis writes the lines, one link each, as
 * `/page-a → /page-b — "words to click"`. A reader cannot act on that without being told how a line is read and
 * what to do with it, so the report page and the PDF say it above the list, in these words.
 */
export const INTERNAL_LINKS_HELP = {
  read: phrase('Each line reads: the page the link goes on → the page it points to — the words to click.'),
  todo: phrase('What to do with each line:'),
  steps: [
    phrase('Open the page before the arrow in your website builder.'),
    phrase('Find a sentence where the words fit, or write one.'),
    phrase('Make the words a link to the page after the arrow.'),
    phrase('Save and publish the page.')
  ],
  newPage: phrase('If a line says the page after the arrow is new, that page does not exist yet. Create it first, then add the link.'),
  /** The example under the steps: the report's own first line, or this made-up one when that line is written another way. */
  example: phrase('Example, with the first line below: open the page {from} and make the words “{words}” a link to {to}.'),
  sample: phrase('Example: the line / → /pricing — “See our plans” means you open the page / and make the words “See our plans” a link to /pricing.')
}

/**
 * A line of "Internal links to add" taken apart: `/page-a → /page-b (new) — “words to click”`. Null when the
 * analysis wrote the line another way, which it may: the lines are its own words. A dash only counts with a space
 * before it, so the one in "/free-check" is not taken for the dash before the words.
 */
export function readInternalLink(line: string): { from: string; to: string; words: string } | null {
  const page = '(\\/\\S*|https?:\\/\\/\\S+)'
  const m = line.trim().match(new RegExp(`^${page}\\s*(?:→|->|⇒)\\s*${page}(?:\\s*[(（][^)）]*[)）])?(?:\\s+[—–-]|\\s*:)\\s*["“”„«「『'‘]?(.+?)["“”»」』'’]?$`))
  const words = m?.[3]?.trim()
  return m && words ? { from: m[1]!, to: m[2]!, words } : null
}

/** The example under the steps, in the reader's language (`say` as in buildFixPack). */
export function internalLinksExample(lines: string[], say: (english: string, values?: PhraseValues) => string = fillPhrase): string {
  const first = lines[0] ? readInternalLink(lines[0]) : null
  return first ? say(INTERNAL_LINKS_HELP.example, first) : say(INTERNAL_LINKS_HELP.sample)
}

export const REPORT_PARTS = [
  { id: 'facts', label: phrase('The facts'), title: phrase('How Google and AI see your website'), blurb: phrase('What we measured. What to do about it is in the three levels below.') },
  { id: 'level1', label: phrase('Level 1'), title: phrase('Level 1: Fix today in your website\'s settings'), blurb: phrase('No code. Each fix has the text to paste and the clicks to get there.') },
  { id: 'level2', label: phrase('Level 2'), title: phrase('Level 2: Needs a code change'), blurb: phrase('These fixes change your website\'s code. Read the warning first.') },
  { id: 'level3', label: phrase('Level 3'), title: phrase('Level 3: Keep working on it'), blurb: phrase('Content, links and reviews. This work takes weeks to show on Google and in AI answers.') },
  { id: 'reference', label: phrase('Reference'), title: phrase('Reference'), blurb: phrase('Background to look things up in.') }
] as const

export type ReportPartId = typeof REPORT_PARTS[number]['id']

/** The heading of a part. Level 1 names the platform when it is known: "Level 1: Fix today from your Shopify dashboard". */
export function partTitle(id: ReportPartId, platform: string | null | undefined, say: (english: string, values?: PhraseValues) => string = fillPhrase): string {
  if (id === 'level1' && platform) return say(phrase('Level 1: Fix today from your {platform} dashboard'), { platform })
  return say(REPORT_PARTS.find(p => p.id === id)!.title)
}

/**
 * The sections of a full report, in the order of the parts they are in (the report page,
 * app/pages/app/report/[id].vue, and the PDF, server/services/scan/pdf.ts, are both built part by part).
 * The public Results page counts and describes these sections, so the number it advertises is always the number
 * the report really has. Add a section here when the report gets one.
 *
 * - label: the short name of the section.
 * - title and blurb: the plain-words name and one line about it, for the Results page.
 * - icon: a name from AppIcon.
 * - part: the part of the report the section's box is in (see REPORT_PARTS). A section's advice can sit in a later
 *   part than its numbers: the speed numbers are facts, what to do about them is Level 2. Level 2 has no section
 *   of its own: it holds the code fixes and the technical advice of the others.
 * - extra: the section's data is only in the plans that include this extra (see PLAN_EXTRAS).
 *
 * A pre-scan or quick refresh has no written analysis, so its report leaves out the sections written from it
 * (Content, Titles & tags, GEO, UX). The report page decides that; this list is the full report.
 */
export interface ReportSection {
  id: string
  label: string
  title: string
  blurb: string
  icon: string
  part: ReportPartId
  extra?: PlanExtra
}

export const REPORT_SECTIONS = [
  { id: 'checks', part: 'facts', label: phrase('16 checks'), title: phrase('16 Google and AI checks'), icon: 'shield', blurb: phrase('8 Google (SEO) and 8 AI (GEO) checks, each scored out of 10.') },
  { id: 'ai', part: 'facts', label: phrase('AI visibility'), title: phrase('AI visibility and share of voice'), icon: 'sparkle', blurb: phrase('How often AI assistants mention you and link to you, and who they recommend instead.') },
  { id: 'rag', part: 'facts', label: phrase('AI readability'), title: phrase('How AI reads your landing pages'), icon: 'news', blurb: phrase('Your landing pages cut into passages the way an AI assistant reads them: which ones it can quote, which customer questions they answer, and how to rewrite the weakest ones.') },
  { id: 'performance', part: 'facts', label: phrase('Performance'), title: phrase('Website performance'), icon: 'bolt', blurb: phrase('Google\'s speed test of your homepage on phone and desktop, and what slows it down.') },
  { id: 'keywords', part: 'facts', label: phrase('Keywords'), title: phrase('Keyword research'), icon: 'search', blurb: phrase('Where you rank on Google today, and which keywords to target on which page.') },
  { id: 'backlinks', part: 'facts', label: phrase('Backlinks'), title: phrase('Backlink profile'), icon: 'link', extra: 'backlinks', blurb: phrase('Which websites link to you, your strongest links, and what the numbers mean.') },
  { id: 'audit', part: 'facts', label: phrase('Site audit'), title: phrase('Site audit and technical issues'), icon: 'settings', blurb: phrase('Site settings, broken links, which AI crawlers can read you, and technical issues by how serious they are.') },
  // The scan's top fixes. The report has no list of them above the levels: each level opens with its own ("Start here").
  { id: 'fixes', part: 'level1', label: phrase('Top fixes'), title: phrase('What to fix first'), icon: 'list', blurb: phrase('Your to-do list, biggest wins first. Each fix says why it matters and how to do it.') },
  { id: 'onpage', part: 'level1', label: phrase('Titles & tags'), title: phrase('Titles, descriptions, headings and photos'), icon: 'file', blurb: phrase('Suggested titles and Google descriptions for your pages, plus heading and photo-description fixes.') },
  { id: 'content', part: 'level3', label: phrase('Content'), title: phrase('Content plan'), icon: 'pen', blurb: phrase('What your customers are looking for, what to write next, and how to improve the pages you have.') },
  { id: 'geo', part: 'level3', label: phrase('GEO'), title: phrase('GEO: get recommended by AI'), icon: 'chat', blurb: phrase('Labels to add for Google and AI, ready-written FAQs, a comparison table to publish and local-language keywords.') },
  { id: 'ux', part: 'level3', label: phrase('UX'), title: phrase('UX and UI suggestions'), icon: 'eye', extra: 'ux', blurb: phrase('Ways to make your website easier to use: speed, phone layout, structure and calls to action.') },
  { id: 'platforms', part: 'reference', label: phrase('AI platforms'), title: phrase('Mainstream AI platforms'), icon: 'grid', blurb: phrase('Where each AI assistant gets its answers, which crawler to allow, and a tip for each one.') },
  { id: 'pages', part: 'reference', label: phrase('Pages'), title: phrase('Pages we read'), icon: 'report', blurb: phrase('Every page we read, with its status, headings, word count and photos missing a description.') }
] as const satisfies readonly ReportSection[]

export type ReportSectionId = typeof REPORT_SECTIONS[number]['id']

/**
 * The most a full report takes to read, in minutes, for the texts that tell a visitor how much there is. It depends on
 * the website (how many pages, fixes, keywords and AI answers), so the pages always say "up to about" this.
 */
export const REPORT_READ_MINUTES = 20
