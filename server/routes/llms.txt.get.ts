import { queryCollection } from '@nuxt/content/server'
import { LEARN_LEVELS } from '../../app/utils/learn'
import type { ModuleId } from '../../shared/utils/entitlements'
import { aiQuestionsAsked } from '../../shared/utils/moduleFeatures'
import { MODULES, MODULES_ON_SALE, modulePrice } from '../../shared/utils/modules'
import { ACTION_LIMITS, PLANS, SCAN_QUOTAS, type PlanId } from '../../shared/utils/plans'
import { modulesBuyable } from '../services/billing/picks'
import { UI_LANGUAGE_DEFAULT, liveUiLanguages, pathInLanguage } from '../../shared/utils/uiLanguages'
import { publishedEditorCards } from '../services/editor/articles'

/** Pages that say who is behind the website. They are listed although their place in the sitemap is low. */
const COMPANY = ['/about', '/contact']

/** The section of llms.txt a public page is listed in. Every page is in exactly one, so no link is repeated. */
type Group = 'product' | 'research' | 'learn' | 'tools' | 'company'
const groupOf = (path: string): Group =>
  path.startsWith('/research') || path === '/learn/how-we-benchmark'
    ? 'research'
    : path.startsWith('/learn')
      ? 'learn'
      : path.startsWith('/tools')
        ? 'tools'
        : COMPANY.includes(path) ? 'company' : 'product'

/** What each plan costs and includes, so an assistant can answer a price question without opening the page. */
const planPrices = () => Object.values(PLANS)
  .map(p => `${p.name} (${p.siteLimit === 1 ? '1 website' : `up to ${p.siteLimit} websites`}, ${p.articlesPerMonth} articles a month): US$${p.yearly} a month billed yearly, or US$${p.monthly} billed monthly.`)
  .join(' ')

/**
 * The same once the product is sold in modules: what each module on sale costs and includes at each size. Every
 * number is read from the table the server enforces it with, like the price picker of the pages (moduleFeatures).
 */
const SIZES = Object.keys(PLANS) as PlanId[]
const websites = (size: PlanId) => (PLANS[size].siteLimit === 1 ? '1 website' : `up to ${PLANS[size].siteLimit} websites`)
const MODULE_FACTS: Record<ModuleId, (size: PlanId) => string> = {
  scan: size => `${SCAN_QUOTAS[size].full} full ${SCAN_QUOTAS[size].full === 1 ? 'scan' : 'scans'} and ${SCAN_QUOTAS[size].lite} quick refreshes a month, each full scan asking AI assistants ${aiQuestionsAsked(size).perScan} questions, ${websites(size)}`,
  content: size => `${PLANS[size].articlesPerMonth} articles a month, ${websites(size)}`,
  social: size => `${ACTION_LIMITS.social_posts.plans[size]} sets of social posts a month, ${websites(size)}`
}
const modulePrices = () => [
  `PostingExpress.ai is sold in separate plans, each in the sizes ${SIZES.map(size => PLANS[size].name).join(', ')}. A customer takes one or several, and starts with a 7-day free trial.`,
  ...MODULES_ON_SALE.map(m => `${MODULES[m].name}: ${SIZES.map(size => `${PLANS[size].name} (${MODULE_FACTS[m](size)}) US$${modulePrice(m, size, 'yearly')} a month billed yearly, or US$${modulePrice(m, size, 'monthly')} billed monthly`).join('; ')}.`)
].join(' ')

/**
 * A short, plain-text map of the site for AI assistants (the llms.txt convention: https://llmstxt.org).
 * The layout follows that convention strictly: a title, a summary, plain paragraphs, then sections that start with
 * "## " and hold nothing but links. So a section has no text of its own and no smaller headings.
 */
export default defineEventHandler(async (event) => {
  const site = publicSiteUrl(event)
  const files = await queryCollection(event, 'learn').select('path', 'title', 'description', 'level').all()
  // Guides published from the admin area (Editor articles) are listed with the ones in content/learn.
  const made = (await publishedEditorCards(event)).filter(a => !files.some(f => f.path === a.path))
  // The guides are about SEO: left out while those parts are switched off (shared/utils/seoFeatures.ts).
  const articles = seoPageClosed('/learn') ? [] : [...files, ...made]

  const link = (title: string, path: string, note?: string | null) => `- [${title}](${site}${path === '/' ? '' : path})${note ? `: ${note}` : ''}`
  const section = (heading: string, links: string[]) => links.length ? `## ${heading}\n${links.join('\n')}` : ''

  // What a page's line says after its one-line summary.
  const more: Record<string, string> = !SEO_FEATURES_LIVE ? {} : {
    '/pricing': modulesBuyable() ? modulePrices() : planPrices(),
    '/learn': 'Each guide starts with key takeaways and shows its last-updated date.'
  }
  // The most important page of a section first (its index page, for one), the rest in the order of the list.
  const pages = (group: Group) => PUBLIC_PAGES
    .filter(p => (p.priority >= 0.5 || COMPANY.includes(p.path)) && groupOf(p.path) === group)
    .sort((a, b) => b.priority - a.priority)
    .map(p => link(p.title, p.path, more[p.path] ? `${p.description} ${more[p.path]}` : p.description))

  const others = liveUiLanguages().filter(l => l.code !== UI_LANGUAGE_DEFAULT)
  const languages = others.length
    ? `The links below are the English pages. The public pages and guides are also published in ${others.map(l => `${l.name} (/${l.code})`).join(', ')}. To read a page in one of them, put its code in front of the page's address: ${site}${pathInLanguage('/pricing', others[0]!.code)} is the Pricing page in ${others[0]!.name}.`
    : ''

  const body = [
    '# PostingExpress.ai',
    !SEO_FEATURES_LIVE ? '> PostingExpress.ai is an AI social media marketing manager for small businesses in Asia. It keeps what a brand sells and how it speaks in one place, and uses that to prepare social media posts for each market. The owner approves every post before it goes out.' : `> PostingExpress.ai helps small businesses in Asia get found on Google and recommended by AI assistants such as ChatGPT, Gemini and Perplexity. It scans a website, writes content in the language you choose, builds mentions and fixes technical issues. Being recommended by AI assistants is called GEO (generative engine optimization) or AEO (answer engine optimization). Free guides on SEO, GEO and AEO are published at ${site}/learn.`,
    languages,
    section('Product', pages('product')),
    section('Research', pages('research')),
    section('Learn about SEO & GEO', pages('learn')),
    ...LEARN_LEVELS.map(l => section(`${l.label} guides`, articles.filter(a => a.level === l.key).map(a => link(a.title, a.path, a.description)))),
    section('Free tools', pages('tools')),
    section('Company', pages('company')),
    SEO_FEATURES_LIVE && section('Optional', [link('Full text version of the guides\' key points', '/llms-full.txt')])
  ].filter(Boolean).join('\n\n') + '\n'

  setResponseHeaders(event, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300, s-maxage=3600' })
  return body
})
