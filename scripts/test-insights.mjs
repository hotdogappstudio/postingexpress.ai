// Checks the country list, how a customer's country decides a scan's market, the website categories, the first-visit
// source and the "Customers by country" box. No database and no AI is used. Run: npm run test:insights
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'insights-'))
const load = async (entry, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents: `export * from '${entry}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}

// ---------- The country list ----------
const { MAIN_MARKETS, MAIN_COUNTRIES, OTHER_COUNTRIES, COUNTRIES, isCountry, isMainMarket, countryName, cleanCountry, placeText } = await load('./shared/utils/countries.ts', 'countries')

assert.deepEqual([...MAIN_MARKETS], ['HK', 'TW', 'CN', 'JP', 'KR', 'SG', 'MY', 'TH', 'VN', 'ID', 'PH'], 'the 11 main markets, in this order')
assert.deepEqual(MAIN_COUNTRIES.map(c => c.name), ['Hong Kong', 'Taiwan', 'China', 'Japan', 'South Korea', 'Singapore', 'Malaysia', 'Thailand', 'Vietnam', 'Indonesia', 'Philippines'])
assert.deepEqual(COUNTRIES.slice(0, 11).map(c => c.code), [...MAIN_MARKETS], 'the main markets come first in the full list')
assert.equal(new Set(COUNTRIES.map(c => c.code)).size, COUNTRIES.length, 'no country is listed twice')
assert.equal(new Set(COUNTRIES.map(c => c.name)).size, COUNTRIES.length, 'no name is used twice')
assert.equal(COUNTRIES.length, MAIN_COUNTRIES.length + OTHER_COUNTRIES.length)
assert.ok(COUNTRIES.length > 230, `every country in the world, found ${COUNTRIES.length}`)
for (const c of COUNTRIES) {
  assert.match(c.code, /^[A-Z]{2}$/, `${c.code} is a two-letter code`)
  assert.ok(c.name.trim() === c.name && c.name.length > 1, `${c.code} has a name`)
}
assert.ok(OTHER_COUNTRIES.every(c => !MAIN_MARKETS.includes(c.code)), 'a main market is not repeated under the other countries')
const names = OTHER_COUNTRIES.map(c => c.name)
assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'en')), 'the other countries are A to Z')
for (const code of ['US', 'GB', 'AU', 'CA', 'IN', 'DE', 'FR', 'MO', 'AE', 'BR', 'NZ']) assert.ok(isCountry(code), `${code} is listed`)
assert.equal(isCountry('XX'), false)
assert.equal(isCountry('hk'), false, 'codes are upper case once cleaned')
assert.equal(isCountry(''), false)
assert.equal(isCountry(null), false)
assert.equal(isMainMarket('HK'), true)
assert.equal(isMainMarket('US'), false)
assert.equal(cleanCountry(' hk '), 'HK')
assert.equal(cleanCountry('Hong Kong'), '', 'free text is not a country code')
assert.equal(cleanCountry(undefined), '')
assert.equal(countryName('HK'), 'Hong Kong')
assert.equal(countryName('KR'), 'South Korea')
assert.equal(placeText('HK'), 'Hong Kong')
assert.equal(placeText('HK', ' Mong Kok '), 'Mong Kok, Hong Kong')
assert.equal(placeText('HK', 'Central, Hong Kong'), 'Central, Hong Kong', 'a city that already names the country is left as typed')
assert.equal(placeText('', 'Mong Kok'), 'Mong Kok')
console.log('✓ the country list')

// ---------- The customer's country decides the market ----------
const { scanMarket, hasKeywordData, keywordLocationCode, keywordLanguage } = await load('./shared/utils/keywordMarkets.ts', 'markets')

const US = { country: 'US', language: 'en' }
assert.equal(keywordLocationCode('HK'), 2344)
assert.equal(keywordLocationCode('TW'), 2158)
assert.equal(keywordLocationCode('JP'), 2392)
assert.equal(keywordLocationCode('SG'), 2702)
assert.equal(keywordLocationCode('US'), 2840)
assert.equal(keywordLocationCode('CN'), 2840, 'a country the provider does not cover falls back to the United States')
assert.equal(hasKeywordData('CN'), false, 'China is not covered by the keyword provider')
for (const code of MAIN_MARKETS.filter(c => c !== 'CN')) assert.ok(hasKeywordData(code), `${code} has keyword data`)
assert.equal(keywordLanguage('zh-Hant-HK'), 'zh-TW')
assert.equal(keywordLanguage('zh_CN'), 'zh-CN')
assert.equal(keywordLanguage('fr-CA'), 'fr')
assert.equal(keywordLanguage('fil'), 'tl')
assert.equal(keywordLanguage(''), '')

// Not asked yet (only Autopilot's check-ups of older websites): the old guess is used and marked as a guess.
assert.deepEqual(scanMarket('', { country: 'HK', language: 'zh-TW' }), { market: { country: 'HK', language: 'zh-TW', confirmed: false }, keywords: { country: 'HK', language: 'zh-TW' }, notice: null })
// A Hong Kong shop on a .com address in English: the guess said United States, the customer says Hong Kong.
assert.deepEqual(scanMarket('HK', US, 'en'), { market: { country: 'HK', language: 'en', confirmed: true }, keywords: { country: 'HK', language: 'en' }, notice: null })
// The same shop with a Chinese home page.
assert.deepEqual(scanMarket('HK', US, 'zh-Hant-HK').keywords, { country: 'HK', language: 'zh-TW' })
// Simplified Chinese is not offered for Hong Kong, so the other Chinese stands in.
assert.deepEqual(scanMarket('HK', US, 'zh-CN').keywords, { country: 'HK', language: 'zh-TW' })
// The guess already agreed.
assert.deepEqual(scanMarket('JP', { country: 'JP', language: 'ja' }, 'ja').market, { country: 'JP', language: 'ja', confirmed: true })
// An English website serving Thailand: the provider only has Thai there.
assert.deepEqual(scanMarket('TH', US, 'en').keywords, { country: 'TH', language: 'th' })
// A customer's answer beats a confident guess.
assert.deepEqual(scanMarket('SG', { country: 'MY', language: 'en' }, 'en').keywords, { country: 'SG', language: 'en' })
// China: asked for, but the provider has no numbers, so the report says whose numbers it shows.
const china = scanMarket('CN', US, 'zh-CN')
assert.deepEqual(china.market, { country: 'CN', language: 'zh-CN', confirmed: true }, 'the report and the AI questions still use China')
assert.deepEqual(china.keywords, US)
assert.match(china.notice, /not available for China/)
assert.match(china.notice, /United States/)
const chinaFromHk = scanMarket('CN', { country: 'HK', language: 'zh-TW' }, 'zh-Hant')
assert.deepEqual(chinaFromHk.keywords, { country: 'HK', language: 'zh-TW' }, 'the closest market the website looks like is used instead')
assert.match(chinaFromHk.notice, /Hong Kong/)
// Every country in the list gives a usable answer.
for (const c of COUNTRIES) {
  const m = scanMarket(c.code, US, 'en')
  assert.equal(m.market.country, c.code)
  assert.equal(m.market.confirmed, true)
  assert.ok(m.market.language && m.keywords.language, `${c.code} has a language`)
  assert.ok(hasKeywordData(m.keywords.country), `${c.code} asks for keyword data that exists`)
  assert.equal(m.notice === null, hasKeywordData(c.code), `${c.code}: a notice exactly when the country is not covered`)
}
console.log('✓ the chosen country decides the market')

// ---------- The page a keyword idea is meant for ----------
const { pagePathKey, isPageToMake } = await load('./shared/utils/keywordPages.ts', 'keywordPages')
assert.equal(pagePathKey('/pricing'), '/pricing')
assert.equal(pagePathKey('/Pricing/'), '/pricing')
assert.equal(pagePathKey('https://www.yourshop.com/pricing?ref=1#plans'), '/pricing')
assert.equal(pagePathKey('/pricing?ref=1'), '/pricing')
assert.equal(pagePathKey('/'), '/')
assert.equal(pagePathKey('https://www.yourshop.com'), '/')
assert.equal(pagePathKey('/ (homepage)'), '/', 'a note after the address is not part of it')
assert.equal(pagePathKey('/zh-tw/%E9%97%9C%E6%96%BC'), '/zh-tw/關於', 'an escaped address and a written one are the same page')
assert.equal(pagePathKey('/100%-cotton'), '/100%-cotton', 'a "%" that is no escape is kept as written')
assert.equal(pagePathKey('a new page about delivery'), null)
assert.equal(pagePathKey('New page: /guide/beginner-running-shoes'), null, 'a sentence with an address in it is not an address: the dashboard shows it as written')
assert.equal(pagePathKey('新頁面：/guide/running-shoe-size'), null)
assert.equal(pagePathKey(''), null)
assert.equal(pagePathKey(null), null)
// What the scan knows: the pages it read and the pages it found ranking on Google.
const knownPages = ['https://www.yourshop.com/', 'https://www.yourshop.com/pricing', 'https://www.yourshop.com/learn/what-is-geo/', null]
assert.equal(isPageToMake('/pricing', knownPages), false)
assert.equal(isPageToMake('/', knownPages), false)
assert.equal(isPageToMake('/learn/what-is-geo', knownPages), false)
assert.equal(isPageToMake('https://www.yourshop.com/Pricing/', knownPages), false)
assert.equal(isPageToMake('/hk/seo-software-for-small-business', knownPages), true, 'a page the scan never met is one to make')
assert.equal(isPageToMake('/learn', knownPages), true, 'a folder is not the page inside it')
assert.equal(isPageToMake('a new page about delivery', knownPages), false, 'not an address: nothing is said about it')
assert.equal(isPageToMake('/hk/seo-software-for-small-business', []), false, 'nothing to hold it against: never a guess')
assert.equal(isPageToMake('/hk/seo-software-for-small-business', ['lorem ipsum', null]), false, 'the filler of a locked report is nothing to hold it against')
console.log('✓ the page a keyword idea is meant for')

// ---------- Competitor gap: which competitors can be compared on Google, and the list made from what they are found for ----------
// In a block of its own: its names ("found", "gap", "hk") are everyday words the checks further down use too.
{
const { isWebsiteAddress, cleanCompetitors, MAX_COMPETITORS } = await load('./shared/utils/scanSurvey.ts', 'scanSurvey')
const { rivalSites, rivalGapRows, RIVAL_GAP_ROWS, RIVAL_GAP_MAX_RANK } = await load('./shared/utils/rivalGap.ts', 'rivalGap')
assert.deepEqual([RIVAL_GAP_ROWS, RIVAL_GAP_MAX_RANK, MAX_COMPETITORS], [20, 20, 4], 'at most 4 lookups of 20 rows in a scan: the provider charges by the row')
for (const address of ['shop.com', 'www.shop.com', 'https://www.shop.com/about?x=1', ' Shop.COM ', 'my-shop.com.hk', 'blog.shop.co.kr']) assert.equal(isWebsiteAddress(address), true, `${address} is a website address`)
for (const name of ['Olive Young', '萬寧', 'ドン・キホーテ', 'shop', 'shop .com', '']) assert.equal(isWebsiteAddress(name), false, `"${name}" is a name, not a website address`)
// What the survey sends is already tidied (see cleanCompetitors). The names cannot be compared; the website itself is not its own rival.
assert.deepEqual(rivalSites(cleanCompetitors(['https://www.Rival.com/shop', 'Olive Young', 'rival.com', 'other.com.hk']), 'www.yourshop.com'), { sites: ['rival.com', 'other.com.hk'], named: ['Olive Young'] })
assert.deepEqual(rivalSites(['www.yourshop.com', 'yourshop.com', '  '], 'yourshop.com'), { sites: [], named: [] })
assert.deepEqual(rivalSites(['萬寧', 'Combi'], 'yourshop.com'), { sites: [], named: ['萬寧', 'Combi'] }, 'names only: nothing to look up')
assert.deepEqual(rivalSites([], 'yourshop.com'), { sites: [], named: [] })
const found = (rival, ...rows) => ({ rival, rows: rows.map(([keyword, volume, rank]) => ({ keyword, volume, intent: 'commercial', rival, rank, url: `https://${rival}/${rank}` })) })
const gapList = rivalGapRows([
  found('rival.com', ['running shoes', 900, 12], ['rival', 5000, 1], ['Rival.com', 400, 1], ['rival shoes sale', 300, 2], ['香港 公園', 700, 9], ['no number', null, 3], ['not placed', 100, 0]),
  found('seo.ai', ['running shoes', 900, 4], ['seo', 8000, 6], ['seo tools', 2000, 5], ['香港公園', 700, 15], ['trail shoes', 900, 7])
])
assert.deepEqual(gapList.map(r => [r.keyword, r.rival, r.rank]), [
  ['seo tools', 'seo.ai', 5],
  ['running shoes', 'seo.ai', 4],
  ['trail shoes', 'seo.ai', 7],
  ['香港 公園', 'rival.com', 9],
  ['rival shoes sale', 'rival.com', 2],
  ['no number', 'rival.com', 3]
], 'the most searched first; a keyword two rivals are found for is listed once, with the one that stands best')
assert.ok(!gapList.some(r => ['rival', 'Rival.com', 'seo'].includes(r.keyword)), 'a search for exactly a rival’s own name is left out')
assert.ok(gapList.some(r => r.keyword === 'seo tools') && gapList.some(r => r.keyword === 'rival shoes sale'), 'a keyword that only holds the name stays: the name can be an everyday word')
assert.ok(!gapList.some(r => r.keyword === 'not placed'), 'a row without a position is not a ranking')
assert.equal(gapList.find(r => r.keyword === 'running shoes').url, 'https://seo.ai/4', 'with that rival’s own page')
assert.deepEqual(rivalGapRows([]), [])
assert.deepEqual(rivalGapRows([found('rival.com')]), [], 'a rival the keyword database knows nothing about')

// The lookup itself, as a scan makes it (server/services/scan/dataforseo.ts). The provider is a stand-in: nothing is paid for.
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)
const gapAsked = []
const gapUsage = []
/** What the stand-in provider knows about each rival: rows of [keyword, searches, the rival's position], or an error. */
let gapKnown = {}
Object.assign(globalThis, {
  keywordLocationCode, rivalSites, rivalGapRows, RIVAL_GAP_ROWS, RIVAL_GAP_MAX_RANK,
  useRuntimeConfig: () => ({ dataforseo: { login: 'offline', password: 'fixture' } }),
  recordUsage: async call => { gapUsage.push(call) },
  async loggedFetch(provider, url, init) {
    const body = JSON.parse(init.body)[0]
    gapAsked.push({ provider, url, body })
    const known = gapKnown[body.target1]
    if (typeof known === 'string') return { status: 200, json: async () => ({ status_code: 20000, status_message: 'Ok.', cost: 0, tasks: [{ status_code: 40501, status_message: known, result: null }] }) }
    const items = known?.map(([keyword, volume, rank]) => ({
      keyword_data: { keyword, keyword_info: { search_volume: volume }, search_intent_info: { main_intent: 'commercial' } },
      first_domain_serp_element: { rank_absolute: rank, url: `https://${body.target1}/${rank}` },
      second_domain_serp_element: null
    })) ?? null
    return { status: 200, json: async () => ({ status_code: 20000, status_message: 'Ok.', cost: 0.012 + 0.00012 * (items?.length ?? 0), tasks: [{ status_code: 20000, status_message: 'Ok.', result: [{ total_count: items?.length ?? 0, items }] }] }) }
  }
})
const { getRivalGap } = await load('./server/services/scan/dataforseo.ts', 'dataforseo-gap')
const hk = { country: 'HK', language: 'zh-TW' }
gapKnown = { 'rival.com': [['running shoes', 900, 12], ['rival', 5000, 1]], 'other.com.hk': [['running shoes', 900, 4], ['trail shoes', 300, 7]] }
let gap = await getRivalGap('www.yourshop.com', hk, ['rival.com', 'Olive Young', 'other.com.hk', 'yourshop.com'])
assert.equal(gapAsked.length, 2, 'one request for each competitor given as a website address: not for a name, not for the website itself')
assert.deepEqual(gapAsked[0], {
  provider: 'dataforseo', url: 'https://api.dataforseo.com/v3/dataforseo_labs/google/domain_intersection/live',
  body: {
    target1: 'rival.com', target2: 'yourshop.com', location_code: 2344, language_code: 'zh-TW', intersections: false, item_types: ['organic'], limit: 20,
    filters: [['first_domain_serp_element.rank_absolute', '<=', 20]], order_by: ['keyword_data.keyword_info.search_volume,desc']
  }
}, 'what the rival is found for and the website is not, in the scan’s market, top 20 only, 20 rows')
assert.deepEqual([gap.data.available, gap.data.rivals, gap.data.skipped], [true, ['rival.com', 'other.com.hk'], ['Olive Young']])
assert.deepEqual(gap.data.rows, [
  { keyword: 'running shoes', volume: 900, intent: 'commercial', rival: 'other.com.hk', rank: 4, url: 'https://other.com.hk/4' },
  { keyword: 'trail shoes', volume: 300, intent: 'commercial', rival: 'other.com.hk', rank: 7, url: 'https://other.com.hk/7' }
])
assert.ok(!Number.isNaN(new Date(gap.data.measuredAt).getTime()), 'it says when it was measured')
near(gap.cost, 0.012 * 2 + 0.00012 * 4)
assert.deepEqual(gapUsage.map(u => [u.section, u.step, u.provider, u.model, u.ok]), Array(2).fill(['seo', 'rival_gap', 'dataforseo', 'dataforseo_labs/google/domain_intersection/live', true]), 'every request is on the Costs page under its own step')
near(gapUsage.reduce((sum, u) => sum + u.costUsd, 0), gap.cost)
// Names only, or nobody named: nothing is asked and nothing is paid.
gapAsked.length = 0
gap = await getRivalGap('yourshop.com', hk, ['萬寧', 'Combi'])
assert.deepEqual([gapAsked.length, gap.cost, gap.data.available, gap.data.rivals, gap.data.skipped, gap.data.rows], [0, 0, true, [], ['萬寧', 'Combi'], []])
gap = await getRivalGap('yourshop.com', hk, [])
assert.deepEqual([gapAsked.length, gap.cost, gap.data.available, gap.data.rivals, gap.data.skipped, gap.data.rows], [0, 0, true, [], [], []])
// One address the provider refuses: the others are still compared, and that one is listed as not compared.
gapKnown = { 'rival.com': [['running shoes', 900, 12]], 'dr.martens': 'Invalid Field: \'target1\'.' }
gap = await getRivalGap('yourshop.com', hk, ['rival.com', 'dr.martens'])
assert.deepEqual([gap.data.available, gap.data.rivals, gap.data.skipped, gap.data.rows.length], [true, ['rival.com'], ['dr.martens'], 1])
// Every lookup fails: no list, and the provider's words for the health log.
gapKnown = { 'rival.com': 'Invalid Field: \'target1\'.' }
gap = await getRivalGap('yourshop.com', hk, ['rival.com', 'A name'])
assert.deepEqual([gap.data.available, gap.data.reason, gap.data.rivals, gap.data.skipped, gap.data.rows, gap.cost], [false, 'Invalid Field: \'target1\'.', [], ['A name', 'rival.com'], [], 0])
// A rival the keyword database knows nothing about: compared, with an empty list.
gapKnown = {}
gap = await getRivalGap('yourshop.com', hk, ['rival.com'])
assert.deepEqual([gap.data.available, gap.data.rivals, gap.data.rows], [true, ['rival.com'], []])
console.log('✓ competitor gap')
}

// ---------- "Your best chances on Google": search words near the top, with the page Google shows ----------
const { bestChances, CHANCE_POSITION, CHANCE_MIN_SHOWN, CHANCE_ROWS } = await load('./shared/utils/searchChances.ts', 'searchChances')
assert.deepEqual(CHANCE_POSITION, { from: 5, to: 30 })
const shown = (query, page, impressions, position, clicks = 0) => ({ query, page: `https://www.yourshop.com${page}`, clicks, impressions, position })
const fromGoogle = [
  shown('yourshop', '/', 37, 6.5, 8),
  shown('yourshop', '/integrations', 8, 41.6),
  shown('what is seo', '/learn/what-is-seo', 27, 14.2),
  shown('seo', '/zh-tw/learn/what-is-seo', 16, 32.1),
  shown('seo', '/learn/what-is-seo', 19, 89.3),
  shown('seo pricing', '/pricing', 19, 7.5),
  shown('best seo tool', '/', 40, 2.1),
  shown('seo checker', '/free-check', 4, 8),
  shown('seo agency', '/pricing', 27, 20),
  shown('seo audit', '/free-check', 5, 30),
  shown('seo report', '/free-check', 5, 30.1),
  shown('seo score', '/free-check', 6, 4.9)
]
const chances = bestChances(fromGoogle)
assert.deepEqual(chances.map(c => c.query), ['yourshop', 'what is seo', 'seo agency', 'seo pricing', 'seo audit'], 'the most shown first, and of two shown equally the one nearer the top')
assert.equal(chances[0].page, 'https://www.yourshop.com/', 'a word is judged by the page Google shows most for it')
assert.equal(chances[0].impressions, 37, 'with that page\'s own numbers')
assert.ok(!chances.some(c => c.query === 'seo'), 'the page shown most is far down: another page nearer the top does not make it a chance')
assert.ok(!chances.some(c => c.query === 'best seo tool'), 'already near the top')
assert.ok(!chances.some(c => c.query === 'seo score'), 'position 4.9 is above the range')
assert.ok(!chances.some(c => c.query === 'seo report'), 'position 30.1 is below the range')
assert.ok(!chances.some(c => c.query === 'seo checker'), `shown fewer than ${CHANCE_MIN_SHOWN} times`)
assert.deepEqual(bestChances([shown('a', '/one', 9, 12), shown('a', '/two', 9, 8)]).map(c => c.page), ['https://www.yourshop.com/two'], 'two pages shown equally: the better placed one')
assert.equal(bestChances(Array.from({ length: 40 }, (_, i) => shown(`word ${i}`, '/', 50 + i, 12))).length, CHANCE_ROWS)
assert.deepEqual(bestChances(fromGoogle, 2).map(c => c.query), ['yourshop', 'what is seo'])
assert.deepEqual(bestChances([shown('no position', '/', 90, 0)]), [], 'Google gave no position')
assert.deepEqual(bestChances([]), [])
assert.equal(fromGoogle[0].query, 'yourshop', 'the list handed over is left as it was')
console.log('✓ the best chances on Google')

// ---------- Website categories ----------
const { SITE_CATEGORIES, SELLING_MODELS, SITE_CATEGORY_IDS, SELLING_MODEL_IDS, siteCategoryLabel, sellingModelLabel } = await load('./shared/utils/siteCategories.ts', 'categories')
assert.equal(SITE_CATEGORIES.length, 20)
assert.equal(new Set(SITE_CATEGORY_IDS).size, 20, 'no category twice')
assert.equal(SITE_CATEGORY_IDS.at(-1), 'other', '"other" is the last resort')
assert.deepEqual([...SELLING_MODEL_IDS], ['online_shop', 'local', 'services', 'b2b', 'content'])
for (const c of [...SITE_CATEGORIES, ...SELLING_MODELS]) {
  assert.match(c.id, /^[a-z0-9_]+$/)
  assert.ok(c.label && c.hint, `${c.id} has a label and a hint for the AI`)
}
assert.equal(siteCategoryLabel('baby_kids'), SITE_CATEGORIES.find(c => c.id === 'baby_kids').label)
assert.equal(siteCategoryLabel('made_up'), 'made_up', 'an unknown id is shown as it is')
assert.equal(sellingModelLabel('online_shop'), SELLING_MODELS[0].label)
console.log('✓ website categories')

// ---------- How a visitor found us ----------
const { firstVisit, parseFirstVisit, sourceText, CANCEL_REASONS, CANCEL_REASON_IDS, cancelReasonLabel, countryBox, sumCountryRows } = await load('./shared/utils/insights.ts', 'insights')
const now = new Date('2026-12-08T03:00:00Z')
const ad = firstVisit({ query: { utm_source: 'Google', utm_medium: 'CPC', utm_campaign: 'Spring-Sale' }, referrer: 'https://www.google.com/search?q=x', path: '/pricing?utm_source=Google', host: 'www.postingexpress.ai', now })
assert.deepEqual(ad, { source: 'google', medium: 'cpc', campaign: 'spring-sale', referrer: 'google.com', landing: '/pricing', at: '2026-12-08T03:00:00.000Z' })
assert.equal(sourceText(ad), 'google / cpc (spring-sale)')
const link = firstVisit({ query: {}, referrer: 'https://m.facebook.com/some/post', path: '/', host: 'www.postingexpress.ai', now })
assert.equal(sourceText(link), 'from m.facebook.com')
const own = firstVisit({ query: {}, referrer: 'https://postingexpress.ai/pricing', path: '/scan', host: 'www.postingexpress.ai:443', now })
assert.equal(own.referrer, '', 'coming from our own website is not a referrer')
assert.match(sourceText(own), /^Direct/)
assert.equal(firstVisit({ query: { utm_source: ['a', 'b'] }, referrer: 'not a link', path: '', now }).source, 'a', 'a repeated tag uses the first value')
assert.equal(firstVisit({ query: { utm_source: 'x'.repeat(500) }, path: `/${'p'.repeat(500)}`, now }).source.length, 100, 'long values are cut')
assert.deepEqual(parseFirstVisit(JSON.stringify(ad)), ad, 'the cookie reads back the same')
assert.equal(parseFirstVisit('not json'), null)
assert.equal(parseFirstVisit(JSON.stringify({ source: 'x' })), null, 'a cookie without a date is not ours')
assert.equal(parseFirstVisit(''), null)
assert.deepEqual(parseFirstVisit(JSON.stringify({ at: now.toISOString(), source: 5, landing: {} })), { source: '', medium: '', campaign: '', referrer: '', landing: '/', at: now.toISOString() }, 'anything that is not text is dropped')
assert.equal(sourceText(null), '')
assert.equal(new Set(CANCEL_REASON_IDS).size, CANCEL_REASONS.length)
assert.equal(CANCEL_REASON_IDS.at(-1), 'other')
assert.equal(cancelReasonLabel('too_expensive'), CANCEL_REASONS[0].label)
console.log('✓ first visit and cancel reasons')

// ---------- Counting visits to the website ----------
const { visitStep, isRobotAgent, VISIT_GAP_MS } = await load('./shared/utils/insights.ts', 'visits')
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const at = now.getTime()
const step = (over = {}) => visitStep({ page: true, method: 'GET', path: '/pricing?x=1', last: undefined, now: at, userAgent: CHROME, accept: 'text/html,application/xhtml+xml', fetchDest: 'document', ...over })
assert.equal(VISIT_GAP_MS, 30 * 60_000)
assert.equal(step(), 'count', 'a person opening a page for the first time')
assert.equal(step({ userAgent: SAFARI, fetchDest: undefined }), 'count', 'an older browser that does not say what the page is for')
assert.equal(step({ last: String(at - 60_000) }), 'skip', 'the same visit a minute later is not counted again')
assert.equal(step({ last: String(at - 10 * 60_000) }), 'keep', 'ten minutes later the visit goes on')
assert.equal(step({ last: String(at - 10 * 60_000), page: false, method: 'POST', path: '/api/scans' }), 'keep', 'working in the app keeps the visit going too')
assert.equal(step({ last: String(at - 31 * 60_000) }), 'count', 'back after more than 30 minutes is a new visit')
assert.equal(step({ last: String(at + 60_000) }), 'count', 'a time in the future is not ours')
assert.equal(step({ last: 'abc' }), 'count')
assert.equal(step({ last: '' }), 'count')
assert.equal(step({ page: false, path: '/api/learn', accept: 'application/json' }), 'skip', 'data requests never begin a visit')
assert.equal(step({ method: 'POST' }), 'skip')
assert.equal(step({ path: '/admin' }), 'skip', 'the staff admin area is not website traffic')
assert.equal(step({ path: '/admin/costs?x=1' }), 'skip')
assert.equal(step({ path: '/admin-login' }), 'skip', 'and neither is the staff login page')
assert.equal(step({ path: '/admin-login/reset?token=x' }), 'skip')
assert.equal(step({ path: '/administrators-guide' }), 'count', 'a page that only starts with the same letters is')
assert.equal(step({ accept: '*/*' }), 'skip', 'not asking for a page')
assert.equal(step({ fetchDest: 'iframe' }), 'skip')
assert.equal(step({ purpose: 'prefetch;prerender' }), 'skip', 'a page loaded ahead of time was not seen by anyone')
for (const robot of ['', undefined, 'curl/8.4.0', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', `${CHROME} HeadlessChrome/131.0.0.0`, 'Mozilla/5.0 (compatible; UptimeRobot/2.0; http://www.uptimerobot.com/)', 'python-requests/2.32.3 with a longer name']) {
  assert.equal(isRobotAgent(robot), true, `${robot} is not a person`)
  assert.equal(step({ userAgent: robot }), 'skip')
}
assert.equal(isRobotAgent(CHROME), false)
assert.equal(isRobotAgent(SAFARI), false)
console.log('✓ counting visits')

// ---------- Customers by country ----------
const empty = countryBox([])
assert.deepEqual(empty.main.map(r => r.code), [...MAIN_MARKETS], 'the 11 main markets are always listed, even with no customers')
assert.ok(empty.main.every(r => r.accounts === 0))
assert.deepEqual([empty.other.length, empty.unknown.accounts, empty.total, empty.confirmed, empty.estimated], [0, 0, 0, 0, 0])

const box = countryBox([
  { country: 'HK', confirmed: true, accounts: 5, paying: 3, newAccounts: 2 },
  { country: 'HK', confirmed: false, accounts: 2, paying: 0, newAccounts: 2 },
  { country: 'JP', confirmed: false, accounts: 1, paying: 1, newAccounts: 0 },
  { country: 'US', confirmed: true, accounts: 4, paying: 1, newAccounts: 1 },
  { country: 'AU', confirmed: false, accounts: 4, paying: 0, newAccounts: 0 },
  { country: 'GB', confirmed: true, accounts: 6, paying: 2, newAccounts: 3 },
  { country: '', confirmed: false, accounts: 3, paying: 0, newAccounts: 1 }
])
assert.deepEqual(box.main.map(r => r.code), [...MAIN_MARKETS], 'the order of the main markets never changes')
assert.deepEqual(box.main[0], { code: 'HK', name: 'Hong Kong', accounts: 7, paying: 3, newAccounts: 4, confirmed: 5 }, 'confirmed and estimated accounts of one country are added up')
assert.deepEqual(box.main.find(r => r.code === 'JP'), { code: 'JP', name: 'Japan', accounts: 1, paying: 1, newAccounts: 0, confirmed: 0 })
assert.deepEqual(box.other.map(r => r.name), ['United Kingdom', 'Australia', 'United States'], 'other countries: biggest first, then A to Z')
assert.deepEqual(box.unknown, { code: '', name: 'Not known yet', accounts: 3, paying: 0, newAccounts: 1, confirmed: 0 })
assert.equal(box.total, 25, 'every account is counted exactly once')
assert.equal(box.confirmed, 15)
assert.equal(box.estimated, 7)
assert.equal(box.confirmed + box.estimated + box.unknown.accounts, box.total)
assert.equal([...box.main, ...box.other, box.unknown].reduce((n, r) => n + r.accounts, 0), box.total)
assert.deepEqual(sumCountryRows(box.other, 'Other countries'), { code: 'other', name: 'Other countries', accounts: 14, paying: 3, newAccounts: 4, confirmed: 10 })
assert.equal(sumCountryRows([], 'Other countries').accounts, 0)
console.log('✓ customers by country')

// ---------- Marketing: which channel and source a visit belongs to ----------
const {
  MARKETING_CHANNELS, MARKETING_CHANNEL_IDS, SPEND_CHANNEL_IDS, isMarketingChannel, channelLabel, channelSources, sourceName,
  classifyVisit, clickTag, deviceOf, landingKey, isFreeCheckLanding, monthOfDay, spendInRange, buildMarketing, buildCohorts, sumCohorts, cohortAverage
} = await load('./shared/utils/marketing.ts', 'marketing')

assert.equal(new Set(MARKETING_CHANNEL_IDS).size, MARKETING_CHANNELS.length, 'no channel twice')
assert.deepEqual([...SPEND_CHANNEL_IDS], ['organic_search', 'paid_search', 'organic_social', 'paid_social', 'ai', 'email', 'referral', 'other'], 'money cannot be spent on Direct or Not recorded')
assert.equal(isMarketingChannel('paid_search'), true)
assert.equal(isMarketingChannel('tv'), false)
assert.equal(channelLabel('ai'), 'AI assistants')
assert.equal(channelLabel('made_up'), 'made_up')
assert.ok(channelSources('paid_search').includes('Yahoo Japan') && channelSources('paid_search').includes('Naver'))
assert.ok(channelSources('paid_social').includes('Meta') && channelSources('paid_social').includes('LINE'))
assert.deepEqual(channelSources('email'), [])

const from = (source, medium, referrer) => { const c = classifyVisit({ source, medium, referrer }); return `${c.channel} / ${c.source}` }
// Search engines, unpaid.
assert.equal(from('', '', 'google.com'), 'organic_search / Google')
assert.equal(from('', '', 'google.com.hk'), 'organic_search / Google')
assert.equal(from('', '', 'google.co.jp'), 'organic_search / Google')
assert.equal(from('', '', 'search.yahoo.co.jp'), 'organic_search / Yahoo Japan', 'Yahoo Japan is its own source')
assert.equal(from('', '', 'hk.search.yahoo.com'), 'organic_search / Yahoo')
assert.equal(from('', '', 'm.search.naver.com'), 'organic_search / Naver')
assert.equal(from('', '', 'bing.com'), 'organic_search / Bing')
assert.equal(from('', '', 'm.baidu.com'), 'organic_search / Baidu')
assert.equal(from('', '', 'duckduckgo.com'), 'organic_search / DuckDuckGo')
assert.equal(from('google', 'organic', ''), 'organic_search / Google')
// Ads on search engines.
assert.equal(from('google', 'cpc', 'google.com'), 'paid_search / Google')
assert.equal(from('Naver', 'CPC', ''), 'paid_search / Naver', 'tags are read whatever their case')
assert.equal(from('yahoo-japan', 'cpc', ''), 'paid_search / Yahoo Japan')
assert.equal(from('', '', 'googleadservices.com'), 'paid_search / Google', 'a click from an ad network is paid')
assert.equal(from('', 'cpc', 'google.com'), 'paid_search / Google', 'a paid tag without a source uses the referrer')
// Social apps.
assert.equal(from('', '', 'm.facebook.com'), 'organic_social / Meta')
assert.equal(from('', '', 'l.instagram.com'), 'organic_social / Meta', 'Facebook, Instagram and Threads are all Meta')
assert.equal(from('', '', 't.co'), 'organic_social / X')
assert.equal(from('', '', 'line.me'), 'organic_social / LINE')
assert.equal(from('', '', 'youtube.com'), 'organic_social / YouTube')
assert.equal(from('fb', 'paid_social', ''), 'paid_social / Meta')
assert.equal(from('instagram', 'cpm', 'l.instagram.com'), 'paid_social / Meta')
assert.equal(from('line', 'cpc', ''), 'paid_social / LINE')
assert.equal(from('tiktok', 'paid', ''), 'paid_social / TikTok')
assert.equal(from('some-app', 'social', ''), 'organic_social / some-app', 'an unknown source tagged as social')
// AI assistants.
assert.equal(from('chatgpt.com', '', ''), 'ai / ChatGPT', 'ChatGPT tags its links with its address')
assert.equal(from('', '', 'chatgpt.com'), 'ai / ChatGPT')
assert.equal(from('', '', 'perplexity.ai'), 'ai / Perplexity')
assert.equal(from('', '', 'gemini.google.com'), 'ai / Gemini', 'Gemini is not Google search')
assert.equal(from('', '', 'copilot.microsoft.com'), 'ai / Copilot')
assert.equal(from('', '', 'claude.ai'), 'ai / Claude')
// Email.
assert.equal(from('newsletter', 'email', ''), 'email / Email')
assert.equal(from('december-promo', 'email', ''), 'email / december-promo')
assert.equal(from('', '', 'mail.google.com'), 'email / Email', 'Gmail is email, not Google search')
assert.equal(from('', '', 'mail.naver.com'), 'email / Email')
// Other websites and tagged links.
assert.equal(from('', '', 'someblog.com'), 'referral / someblog.com')
assert.equal(from('partner-x', 'referral', ''), 'referral / partner-x')
assert.equal(from('podcast', '', 'someblog.com'), 'other / podcast', 'a tag wins over the referrer')
assert.equal(from('billboard', 'display', ''), 'other / billboard')
assert.equal(from('', 'cpc', ''), 'other / Unnamed campaign')
// Direct, and pages people only pass through.
assert.equal(from('', '', ''), 'direct / Direct')
assert.equal(from(null, undefined, null), 'direct / Direct')
assert.equal(from('', '', 'accounts.google.com'), 'direct / Direct', 'coming back from the Google login is not a click from Google')
assert.equal(from('', '', 'access.line.me'), 'direct / Direct')
assert.equal(from('', '', 'nid.naver.com'), 'direct / Direct')
assert.equal(from('', '', 'checkout.stripe.com'), 'direct / Direct')
assert.equal(from('google', 'cpc', 'accounts.google.com'), 'paid_search / Google', 'the tags still count')

assert.equal(sourceName('fb'), 'Meta')
assert.equal(sourceName('Facebook.com'), 'Meta')
assert.equal(sourceName('YJ'), 'Yahoo Japan')
assert.equal(sourceName(' Some Blog '), 'some blog', 'an unknown name stays as typed, in lower case')
assert.equal(sourceName(''), '')
assert.equal(sourceName(null), '')

// Ad click ids: an ad without campaign tags is still filed under the right platform.
assert.deepEqual(clickTag({ gclid: 'abc' }), { source: 'google', medium: 'cpc' })
assert.deepEqual(clickTag({ msclkid: 'abc' }), { source: 'bing', medium: 'cpc' })
assert.deepEqual(clickTag({ yclid: 'abc' }, 'search.yahoo.co.jp'), { source: 'yahoo-japan', medium: 'cpc' })
assert.deepEqual(clickTag({ yclid: 'abc' }, 'yandex.ru'), { source: 'yandex', medium: 'cpc' }, 'Yandex uses the same id as Yahoo Japan')
assert.deepEqual(clickTag({ fbclid: 'abc' }), { source: 'facebook', medium: '' }, 'Facebook adds its id to unpaid links too')
assert.deepEqual(clickTag({ gclid: ['a', 'b'] }), { source: 'google', medium: 'cpc' })
assert.equal(clickTag({ gclid: '' }), null)
assert.equal(clickTag({ page: '2' }), null)
const seen = query => classifyVisit(firstVisit({ query, referrer: '', path: '/', host: 'www.postingexpress.ai', now }))
assert.deepEqual(seen({ gclid: 'abc' }), { channel: 'paid_search', source: 'Google' })
assert.deepEqual(seen({ yclid: 'abc' }), { channel: 'paid_search', source: 'Yahoo Japan' })
assert.deepEqual(seen({ fbclid: 'abc' }), { channel: 'organic_social', source: 'Meta' })
assert.deepEqual(seen({ fbclid: 'abc', utm_source: 'ig', utm_medium: 'paid_social' }), { channel: 'paid_social', source: 'Meta' })
assert.deepEqual(seen({ ttclid: 'abc' }), { channel: 'paid_social', source: 'TikTok' })
assert.deepEqual(seen({ utm_source: 'naver', utm_medium: 'cpc', gclid: 'abc' }), { channel: 'paid_search', source: 'Naver' }, 'the marketer\'s own tags win over a click id')
assert.deepEqual(seen({}), { channel: 'direct', source: 'Direct' })

const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const ANDROID_PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const ANDROID_TABLET = 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
assert.deepEqual([CHROME, SAFARI, IPAD, ANDROID_PHONE, ANDROID_TABLET, '', null].map(deviceOf), ['desktop', 'mobile', 'tablet', 'mobile', 'tablet', 'desktop', 'desktop'])

assert.equal(landingKey('/Pricing/?x=1#top'), '/pricing')
assert.equal(landingKey('/'), '/')
assert.equal(landingKey(''), '/')
assert.equal(landingKey(null), '/')
assert.equal(landingKey('pricing'), '/pricing')
assert.equal(landingKey('/a//b/'), '/a/b')
assert.equal(landingKey('/app/report/3F2504E0-4F89-41D3-9A0C-0305E82C3301'), '/app/report/:id', 'every report page is one line')
assert.equal(landingKey('/learn/123456/edit'), '/learn/:id/edit')
assert.equal(landingKey('/learn/2026-seo-guide'), '/learn/2026-seo-guide', 'a year in a title is not an id')
assert.equal(landingKey(`/${'p'.repeat(400)}`).length, 150)
assert.equal(isFreeCheckLanding('/scan'), true)
assert.equal(isFreeCheckLanding('/free-check'), true)
assert.equal(isFreeCheckLanding('/zh-hk/scan'), true)
assert.equal(isFreeCheckLanding('/jp/free-check?x=1'), true)
assert.equal(isFreeCheckLanding('/login'), false)
assert.equal(isFreeCheckLanding('/pricing'), false)
assert.equal(isFreeCheckLanding('/zh-hk'), false)
console.log('✓ marketing channels, sources, devices and landing pages')

// ---------- Marketing: ad spend in a period ----------
assert.equal(monthOfDay('2026-12-08'), '2026-12-01')
const november = { from: '2026-11-01', to: '2026-11-30' }
assert.equal(spendInRange('2026-11-01', 3000, november), 3000, 'the whole month')
assert.equal(spendInRange('2026-11-01', 3000, { from: '2026-11-01', to: '2026-11-10' }), 1000, '10 of 30 days are a third')
assert.equal(spendInRange('2026-11-01', 3000, { from: '2026-10-22', to: '2026-11-10' }), 1000, 'only the days in the month count')
assert.equal(spendInRange('2026-11-01', 3000, { from: '2026-01-01', to: '2026-12-31' }), 3000)
assert.equal(spendInRange('2026-11-01', 3000, { from: '2026-12-01', to: '2026-12-31' }), 0)
assert.equal(spendInRange('2026-11-01', 3000, { from: '2026-10-01', to: '2026-10-31' }), 0)
assert.equal(spendInRange('2028-02-01', 2900, { from: '2028-02-29', to: '2028-03-05' }), 100, 'February in a leap year has 29 days')
assert.equal(spendInRange('2026-12-01', 3100, { from: '2026-12-31', to: '2027-01-31' }), 100, 'December runs into the next year')

// ---------- Marketing: the report ----------
const [B1, B2] = ['2026-11-01T00:00:00', '2026-11-16T00:00:00']
const facts = {
  buckets: [B1, B2],
  series: [
    { bucket: B1, channel: 'organic_search', visits: 60 }, { bucket: B1, channel: 'paid_social', visits: 30 },
    { bucket: B2, channel: 'organic_search', visits: 40 }, { bucket: B2, channel: 'direct', visits: 20 },
    { bucket: B2, channel: 'unknown', visits: 10 }, { bucket: '1999-01-01T00:00:00', channel: 'direct', visits: 999 }
  ],
  countrySeries: [
    { bucket: B1, country: 'HK', visits: 70 }, { bucket: B2, country: 'HK', visits: 30 },
    { bucket: B1, country: 'JP', visits: 20 }, { bucket: B2, country: 'JP', visits: 30 }
  ],
  countries: [
    { country: 'HK', channel: 'organic_search', visits: 70 }, { country: 'HK', channel: 'paid_social', visits: 30 },
    { country: 'JP', channel: 'organic_search', visits: 30 }, { country: 'JP', channel: 'direct', visits: 20 },
    { country: '', channel: 'unknown', visits: 10 }
  ],
  topSources: [{ country: 'HK', source: 'Google', visits: 70 }, { country: 'JP', source: 'Yahoo Japan', visits: 30 }],
  sources: [
    { country: 'HK', channel: 'organic_search', source: 'Google', visits: 70 }, { country: 'HK', channel: 'paid_social', source: 'Meta', visits: 30 },
    { country: 'JP', channel: 'organic_search', source: 'Yahoo Japan', visits: 30 }, { country: 'JP', channel: 'direct', source: 'Direct', visits: 20 },
    { country: '', channel: 'unknown', source: '', visits: 10 }
  ],
  landings: [
    { country: 'HK', path: '/', visits: 60, external: 60 }, { country: 'HK', path: '/pricing', visits: 40, external: 40 },
    { country: 'JP', path: '/', visits: 50, external: 30 }
  ],
  campaigns: [{ country: 'HK', campaign: 'spring', channel: 'paid_social', source: 'Meta', visits: 30 }],
  devices: [{ country: 'HK', device: 'mobile', visits: 60 }, { country: 'HK', device: 'desktop', visits: 40 }, { country: 'JP', device: 'desktop', visits: 50 }],
  firstVisit: '2026-10-01T00:00:00+00:00', firstSource: '2026-11-01T00:00:00+00:00'
}
const account = (o) => ({ country: '', source: '', medium: '', campaign: '', referrer: '', landing: '', recorded: true, signups: 0, trials: 0, newPaying: 0, netCents: 0, ...o })
const accounts = [
  account({ country: 'HK', referrer: 'google.com', landing: '/Pricing', signups: 4, trials: 3, newPaying: 2, netCents: 19800 }),
  account({ country: 'HK', source: 'facebook', medium: 'paid_social', campaign: 'Spring', referrer: 'm.facebook.com', landing: '/', signups: 2, trials: 1, newPaying: 1, netCents: 9900 }),
  account({ country: 'JP', referrer: 'search.yahoo.co.jp', landing: '/', signups: 1, trials: 1 }),
  // An account from before sources were saved, refunded in this period. Its landing page is not counted either.
  account({ recorded: false, landing: '/old', netCents: -500 })
]
const spend = [
  { month: '2026-11-01', channel: 'paid_social', source: 'Meta', country: 'HK', amountCents: 30000 },
  { month: '2026-11-01', channel: 'paid_search', source: 'Google', country: '', amountCents: 10000 },
  { month: '2026-11-01', channel: 'paid_search', source: '', country: 'JP', amountCents: 5000 },
  { month: '2026-10-01', channel: 'paid_social', source: 'Meta', country: 'HK', amountCents: 99900 }
]
const report = (countries = [], money = true, range = november) => buildMarketing({ visits: facts, accounts, spend, range, countries, money })
const numbers = r => [r.visits, r.signups, r.trials, r.newPaying, r.netCents, r.spendCents]

const all = report()
assert.deepEqual(numbers(all.totals), [160, 7, 5, 3, 29200, 45000], 'revenue is net of refunds; only the month\'s own spend counts')
assert.deepEqual(all.channels.map(c => c.channel), [...MARKETING_CHANNEL_IDS], 'every channel is listed, "Not recorded" only because it has numbers')
const channel = (r, id) => numbers(r.channels.find(c => c.channel === id))
assert.deepEqual(channel(all, 'organic_search'), [100, 5, 4, 2, 19800, 0], 'a visit and the sign-up it led to are in the same channel')
assert.deepEqual(channel(all, 'paid_social'), [30, 2, 1, 1, 9900, 30000])
assert.deepEqual(channel(all, 'paid_search'), [0, 0, 0, 0, 0, 15000])
assert.deepEqual(channel(all, 'direct'), [20, 0, 0, 0, 0, 0])
assert.deepEqual(channel(all, 'unknown'), [10, 0, 0, 0, -500, 0])
assert.deepEqual(channel(all, 'ai'), [0, 0, 0, 0, 0, 0])
assert.deepEqual(all.channels.reduce((n, c) => n + c.visits, 0), all.totals.visits)
assert.deepEqual(all.sources.map(s => [s.source, s.channel, ...numbers(s)]), [
  ['Google', 'organic_search', 70, 4, 3, 2, 19800, 0],
  ['Meta', 'paid_social', 30, 2, 1, 1, 9900, 30000],
  ['Yahoo Japan', 'organic_search', 30, 1, 1, 0, 0, 0],
  ['Direct', 'direct', 20, 0, 0, 0, 0, 0],
  ['Not recorded', 'unknown', 10, 0, 0, 0, -500, 0],
  ['Google', 'paid_search', 0, 0, 0, 0, 0, 10000]
], 'sources: most visits first; spend on a platform is on its line')
assert.deepEqual(all.landings, [
  { path: '/', visits: 110, external: 90, signups: 3, newPaying: 1 },
  { path: '/pricing', visits: 40, external: 40, signups: 4, newPaying: 2 }
], 'landing pages: most visits from outside first, and /Pricing is /pricing')
assert.deepEqual(all.campaigns.map(c => [c.campaign, c.channel, c.source, ...numbers(c)]), [['spring', 'paid_social', 'Meta', 30, 2, 1, 1, 9900, 0]])
assert.deepEqual(all.devices, [{ device: 'desktop', visits: 90 }, { device: 'mobile', visits: 60 }])
assert.deepEqual(all.byCountry.map(c => [c.code, c.name, c.topSource, ...numbers(c)]), [
  ['HK', 'Hong Kong', 'Google', 100, 6, 4, 3, 29700, 30000],
  ['JP', 'Japan', 'Yahoo Japan', 50, 1, 1, 0, 0, 5000],
  ['unknown', 'Not known', null, 10, 0, 0, 0, -500, 0]
])
assert.deepEqual(all.series, [
  { channel: 'organic_search', values: [60, 40] }, { channel: 'paid_social', values: [30, 0] },
  { channel: 'direct', values: [0, 20] }, { channel: 'unknown', values: [0, 10] }
], 'one line per channel that had visits, zeros where it had none')
assert.deepEqual([all.compare, all.untiedSpendCents, all.visitsSince, all.sourcesSince], [null, 0, facts.firstVisit, facts.firstSource])

// One country picked. (The database has already narrowed the visit lists down; here only `countries` matters.)
const hk = report(['HK'])
assert.deepEqual(numbers(hk.totals), [100, 6, 4, 3, 29700, 30000], 'accounts and spend of other countries are left out')
assert.equal(hk.untiedSpendCents, 10000, 'spend not tied to a country is left out and reported')
assert.equal(hk.compare, null, 'one country is not a comparison')
assert.equal(hk.byCountry.length, 3, 'the country list always holds every country')
assert.deepEqual(channel(hk, 'paid_search'), [0, 0, 0, 0, 0, 0])
assert.deepEqual(numbers(report(['']).totals), [10, 0, 0, 0, -500, 0], '"not known" can be picked as a country')

// Two countries side by side, for a role that may not see revenue.
const two = report(['HK', 'JP'], false)
assert.deepEqual(numbers(two.totals), [150, 7, 5, 3, null, 35000])
assert.ok([...two.channels, ...two.sources, ...two.campaigns, ...two.byCountry, ...two.compare.map(c => c.numbers)].every(r => r.netCents === null), 'no revenue anywhere in the answer')
assert.equal(JSON.stringify(two).includes('19800'), false)
assert.deepEqual(two.compare.map(c => [c.code, c.name, ...numbers(c.numbers)]), [['HK', 'Hong Kong', 100, 6, 4, 3, null, 30000], ['JP', 'Japan', 50, 1, 1, 0, null, 5000]])
assert.deepEqual(two.compare.map(c => c.series), [[70, 30], [20, 30]])
assert.deepEqual(two.compare[0].channels, [{ channel: 'organic_search', visits: 70, signups: 4 }, { channel: 'paid_social', visits: 30, signups: 2 }])
assert.deepEqual(two.compare[1].sources, [{ channel: 'organic_search', source: 'Yahoo Japan', visits: 30, signups: 1 }, { channel: 'direct', source: 'Direct', visits: 20, signups: 0 }])
assert.deepEqual(two.compare[0].landings, [{ path: '/', visits: 60, external: 60 }, { path: '/pricing', visits: 40, external: 40 }])
assert.deepEqual(report(['HK', 'TH']).compare[1].numbers, { visits: 0, signups: 0, trials: 0, newPaying: 0, netCents: 0, spendCents: 0 }, 'a picked country with nothing yet is still shown')

// Ten days of November: a third of the month's spend.
assert.equal(report([], true, { from: '2026-11-01', to: '2026-11-10' }).totals.spendCents, 15000)
assert.equal(report([], true, { from: '2026-10-01', to: '2026-11-30' }).totals.spendCents, 144900)
const nothing = buildMarketing({ visits: { ...facts, buckets: [], series: [], countrySeries: [], countries: [], topSources: [], sources: [], landings: [], campaigns: [], devices: [] }, accounts: [], spend: [], range: november, countries: [], money: true })
assert.deepEqual([nothing.channels.length, nothing.sources.length, nothing.byCountry.length, nothing.series.length], [9, 0, 0, 0], 'with no data the channels are still listed, without "Not recorded"')
console.log('✓ the marketing report, by country and with ad spend')

// ---------- Marketing: cohorts ----------
const months = ['2026-10-01', '2026-11-01', '2026-12-01']
const cohort = o => ({ source: '', medium: '', referrer: '', recorded: true, kept: {}, ...o })
const grids = buildCohorts(months, [
  cohort({ cohort: '2026-10-01', referrer: 'google.com', size: 10, kept: { 0: 2, 1: 4, 2: 3 } }),
  cohort({ cohort: '2026-10-01', source: 'google', medium: 'organic', size: 2, kept: { 1: 1, 9: 5 } }),
  cohort({ cohort: '2026-11-01', source: 'facebook', medium: 'cpc', size: 4, kept: { 0: 1, 1: 1 } }),
  cohort({ cohort: '2026-12-01', recorded: false, referrer: 'google.com', size: 3 }),
  cohort({ cohort: '2020-01-01', size: 9 })
])
assert.deepEqual(grids, [
  { channel: 'organic_search', rows: [{ cohort: '2026-10-01', size: 12, kept: [2, 5, 3] }, { cohort: '2026-11-01', size: 0, kept: [0, 0] }, { cohort: '2026-12-01', size: 0, kept: [0] }] },
  { channel: 'paid_social', rows: [{ cohort: '2026-10-01', size: 0, kept: [0, 0, 0] }, { cohort: '2026-11-01', size: 4, kept: [1, 1] }, { cohort: '2026-12-01', size: 0, kept: [0] }] },
  { channel: 'unknown', rows: [{ cohort: '2026-10-01', size: 0, kept: [0, 0, 0] }, { cohort: '2026-11-01', size: 0, kept: [0, 0] }, { cohort: '2026-12-01', size: 3, kept: [0] }] }
], 'a newer cohort has fewer months behind it; months that have not come yet are not in the grid')
const whole = sumCohorts(months, grids.map(g => g.rows))
assert.deepEqual(whole, [{ cohort: '2026-10-01', size: 12, kept: [2, 5, 3] }, { cohort: '2026-11-01', size: 4, kept: [1, 1] }, { cohort: '2026-12-01', size: 3, kept: [0] }])
const average = cohortAverage(whole)
assert.equal(average.size, 19)
assert.deepEqual(average.kept.map(n => Math.round(n * 100) / 100), [15.79, 37.5, 25], 'each month only averages the cohorts old enough to have reached it')
assert.deepEqual(cohortAverage([{ cohort: '2026-12-01', size: 0, kept: [0] }]), { size: 0, kept: [null] })
assert.deepEqual(cohortAverage([]), { size: 0, kept: [] })
assert.deepEqual(sumCohorts(months, []).map(r => r.size), [0, 0, 0])
console.log('✓ cohorts')

console.log('insights ok')
