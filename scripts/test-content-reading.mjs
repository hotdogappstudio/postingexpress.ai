// Checks the content reading: what AI Content knows about a website that SEO & GEO Scan does not work on
// (shared/utils/contentReading.ts, server/services/content/reading.ts and readingStore.ts, the task content:read),
// and that the article writer, the topic ideas, the keyword picker and Brand DNA work from it.
//
// Nothing real is touched and nothing is spent: the database is a stand-in kept in memory, the crawler is a
// stand-in, and DataForSEO and OpenRouter are answered by this file. No website is opened and no AI is called.
// Run: npm run test:content-reading
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'

const root = process.cwd()
const dir = mkdtempSync(join(tmpdir(), 'content-reading-'))

// ---------- Loading the code ----------
// What the code under test does not need to do for real is swapped for a stand-in: the crawler above all, and the
// services around the article calendar that have nothing to do with where its knowledge comes from.
const STAND_INS = {
  'scan/crawl': `
    export const crawlSite = async (host, opts) => globalThis.__world.crawl(host, opts)
    export const parsePage = () => { throw new Error('the stand-in website cannot be fetched') }`,
  'scan/quota': 'export const scanMayUseAi = async () => true',
  'sites.service': `
    export const siteByDomain = async (event, accountId, domain) => {
      const site = globalThis.__world.tables.sites.find(s => s.user_id === accountId && s.domain === domain)
      if (!site) throw Object.assign(new Error('Website not found.'), { statusCode: 404 })
      return { ...site }
    }`,
  'account.service': 'export const getAccount = async (event, ws) => globalThis.__world.account(ws.accountId)',
  'allowance.service': `
    export const actionUsed = async () => 0
    export const actionWords = () => ({ say: text => text, dateTag: 'en' })
    export const takeAction = async () => ({ ok: true, period: null })
    export const tryTakeAction = async () => ({ ok: true, period: null })
    export const giveBackAction = async () => {}
    export const requirePlanFor = async () => {}`,
  'connections.service': 'export const getConnection = async () => null\nexport const getLogin = async () => null',
  'credits.service': 'export const creditBalances = async () => ({ article: 0, scan: 0 })\nexport const refundCredit = async () => {}\nexport const spendCredit = async () => false',
  'content/html': 'export const sanitizeArticleHtml = html => html',
  'content/image': 'export const generateImage = async () => { throw new Error("no pictures here") }\nexport const imageExtension = () => "png"\nexport const newCoverIdea = async () => ""',
  'content/blog': 'export class BlogError extends Error {}\nexport const webLink = url => url',
  'content/cafe24': 'export const publishCafe24 = async () => { throw new Error("not here") }',
  'content/shopify': 'export const publishShopify = async () => { throw new Error("not here") }',
  'content/shopline': 'export const publishShopline = async () => { throw new Error("not here") }',
  'content/wix': 'export const publishWix = async () => { throw new Error("not here") }',
  'content/wordpress': 'export const publishWordPress = async () => { throw new Error("not here") }'
}
const standIns = names => ({
  name: 'stand-ins',
  setup(b) {
    b.onResolve({ filter: /^~~\// }, args => ({ path: join(root, args.path.slice(3)) }))
    b.onResolve({ filter: /.*/ }, (args) => {
      const name = names.find(n => args.path.endsWith(`/${n}`))
      return name ? { path: name, namespace: 'stand-in' } : undefined
    })
    b.onLoad({ filter: /.*/, namespace: 'stand-in' }, args => ({ contents: STAND_INS[args.path], loader: 'js' }))
  }
})
const load = async (contents, name, swap = []) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', plugins: [standIns(swap)] })
  return import(pathToFileURL(out).href)
}

const HOUR = 3600_000
const DAY = 24 * HOUR
// The clock the code reads. The tests move it forward; it never goes back.
const realNow = Date.now
let ahead = 0
Date.now = () => realNow() + ahead
const ago = ms => new Date(Date.now() - ms).toISOString()

// =====================================================================================================================
// The rules, without a database
// =====================================================================================================================
const rules = await load("export * from './shared/utils/contentReading.ts'\nexport { entitlementsOf, isModuleAccount } from './shared/utils/entitlements.ts'", 'rules')
const {
  contentReadingSiteIds, needsContentReading, readingDue, readingStatus, readingStuck, entitlementsOf, isModuleAccount,
  READING_COST_CEILING, READING_MONTH_CEILING, READING_WEEKLY_DAYS, READING_MONTHLY_DAYS, READING_MAX_TRIES, READING_RETRY_MINUTES,
  READING_STUCK_MINUTES, READING_TIME_LIMIT_S, READINGS_PER_ROUND, SITE_COVER_COLUMNS,
  READING_RUNNING, READING_SITE_DOWN, READING_FAILED, READING_WAIT_TO_WRITE, READING_NEEDED_TO_WRITE, READING_WAIT_FOR_KEYWORDS, READING_TRIED_ENOUGH
} = rules

// ---------- Who gets a reading ----------
const account = (row, { paid = true, trial = false } = {}) => ({ ...entitlementsOf(row), modules: isModuleAccount(row), paid, trial })
const modules = (content, scan, more = {}) => ({ billing_model: 'modules', plan: content ?? scan, content_size: content, scan_size: scan, social_held: false, ...more })
const three = [{ id: 's1', created_at: '2027-01-01T00:00:00Z' }, { id: 's2', created_at: '2027-01-02T00:00:00Z' }, { id: 's3', created_at: '2027-01-03T00:00:00Z' }]
const who = (acc, sites = three, unlimited = false) => [...contentReadingSiteIds(acc, sites, unlimited)].sort()

// A plan sold before the modules holds SEO & GEO Scan on every website: never.
for (const plan of ['starter', 'growth', 'agency']) assert.deepEqual(who(account({ plan })), [], `the ${plan} plan works from its full scans`)
assert.deepEqual(who(account({ plan: 'agency', status: 'trialing' }, { paid: false, trial: true })), [])
assert.deepEqual(who(account(null)), [], 'no plan that can be read')
// AI Content alone: every website it works on (Growth works on 2).
assert.deepEqual(who(account(modules('growth', null))), ['s1', 's2'])
assert.deepEqual(who(account(modules('agency', null))), ['s1', 's2', 's3'])
// AI Content and SEO & GEO Scan on the same websites: none, they keep working from full scans.
assert.deepEqual(who(account(modules('growth', 'growth'))), [])
assert.deepEqual(who(account(modules('starter', 'agency'))), [])
// Scan works on fewer websites than AI Content: only the ones it leaves out.
assert.deepEqual(who(account(modules('agency', 'starter'))), ['s2', 's3'], 'Scan (Explore) has the oldest website, AI Content (Accelerate) all three')
assert.deepEqual(who(account(modules('growth', 'starter'))), ['s2'])
// The marks on the websites say which ones a module works on.
const marked = [{ ...three[0], scan_covered: false }, three[1], { ...three[2], content_covered: false }]
assert.deepEqual(who(account(modules('agency', 'starter')), marked), ['s1'], 'Scan is on s2, AI Content on s1 and s2')
// No AI Content: nothing to read for.
assert.deepEqual(who(account(modules(null, 'agency'))), [])
// A plan that ended, or was never started: no.
assert.deepEqual(who(account(modules('growth', null), { paid: false, trial: false })), [])
// A running free trial: yes.
assert.deepEqual(who(account(modules('growth', null), { paid: false, trial: true })), ['s1', 's2'])
// A testing account with no limits is read on every website it marks.
assert.deepEqual(who(account(modules('starter', null)), three, true), ['s1', 's2', 's3'])
assert.equal(needsContentReading('s2', account(modules('growth', 'starter')), three), true)
assert.equal(needsContentReading('s1', account(modules('growth', 'starter')), three), false)
// The websites are read with the marks that say which modules work on them (in the database since 29 December 2026).
assert.equal(SITE_COVER_COLUMNS, 'id, created_at, scan_covered, content_covered')
console.log('✓ who gets a reading: AI Content without SEO & GEO Scan on that website, paying or in a trial; never a plan sold before the modules')

// ---------- When ----------
const T = Date.parse('2027-03-01T12:00:00Z')
const at = ms => new Date(T - ms).toISOString()
const row = (more = {}) => ({ status: 'done', started_at: at(2 * DAY), finished_at: at(2 * DAY), attempts: 0, pages_read_at: at(2 * DAY), keywords_at: at(2 * DAY), ai_at: at(2 * DAY), ...more })
const never = { status: 'failed', started_at: at(HOUR), finished_at: at(HOUR), attempts: 1, pages_read_at: null, keywords_at: null, ai_at: null }
assert.equal(readingDue(null, T), 'first', 'never read')
assert.equal(readingDue(undefined, T, false), 'first', 'a trial gets its first reading')
assert.equal(readingDue(row(), T), null, 'two days old: nothing to do')
// Weekly: the pages and the keyword numbers.
assert.equal(readingDue(row({ pages_read_at: at(READING_WEEKLY_DAYS * DAY - HOUR), keywords_at: at(READING_WEEKLY_DAYS * DAY - HOUR) }), T), null)
assert.equal(readingDue(row({ pages_read_at: at(READING_WEEKLY_DAYS * DAY), keywords_at: at(READING_WEEKLY_DAYS * DAY) }), T), 'weekly')
assert.equal(readingDue(row({ keywords_at: null }), T), 'weekly', 'keyword numbers that could not be measured are asked for again')
// Monthly: the AI part (and Brand DNA). It comes before the weekly one, which it includes.
assert.equal(readingDue(row({ pages_read_at: at(8 * DAY), keywords_at: at(8 * DAY), ai_at: at(READING_MONTHLY_DAYS * DAY - HOUR) }), T), 'weekly')
assert.equal(readingDue(row({ pages_read_at: at(8 * DAY), keywords_at: at(8 * DAY), ai_at: at(READING_MONTHLY_DAYS * DAY) }), T), 'monthly')
assert.equal(readingDue(row({ ai_at: at(45 * DAY) }), T), 'monthly')
// A free trial: the first reading and nothing after it.
assert.equal(readingDue(row({ pages_read_at: at(20 * DAY), keywords_at: at(20 * DAY), ai_at: at(40 * DAY) }), T, false), null)
assert.equal(readingDue(never, T + HOUR, false), 'first', 'and a first reading that failed is tried again')
// A run that is going on is left alone.
assert.equal(readingDue({ ...never, status: 'running', started_at: at(5 * 60_000), finished_at: null }, T), null)
assert.equal(readingDue(row({ status: 'running', started_at: at(60_000), ai_at: at(40 * DAY) }), T), null)
// A run that failed waits before its next try, and gives up hourly tries after a few.
assert.equal(readingDue({ ...never, finished_at: at((READING_RETRY_MINUTES - 1) * 60_000) }, T), null)
assert.equal(readingDue({ ...never, finished_at: at(READING_RETRY_MINUTES * 60_000) }, T), 'first')
assert.equal(readingDue({ ...never, attempts: READING_MAX_TRIES, finished_at: at(6 * DAY) }, T), null, 'after three failed tries, once a week')
assert.equal(readingDue({ ...never, attempts: READING_MAX_TRIES, finished_at: at(7 * DAY) }, T), 'first')
assert.equal(readingDue(row({ status: 'failed', attempts: 1, finished_at: at(10 * 60_000), pages_read_at: at(8 * DAY), keywords_at: at(8 * DAY) }), T), null, 'a failed refresh waits too')
assert.equal(readingDue(row({ status: 'failed', attempts: 1, finished_at: at(61 * 60_000), pages_read_at: at(8 * DAY), keywords_at: at(8 * DAY) }), T), 'weekly')
// A run the server cut off: it is not alive any more, and counts as a failed try.
const cutOff = mins => ({ ...never, status: 'running', attempts: 0, started_at: at(mins * 60_000), finished_at: null })
assert.equal(readingStuck(cutOff(READING_STUCK_MINUTES - 1), T), false)
assert.equal(readingStuck(cutOff(READING_STUCK_MINUTES + 1), T), true)
assert.equal(readingDue(cutOff(READING_STUCK_MINUTES + 30), T), null, 'it waits like any failed try')
assert.equal(readingDue(cutOff(READING_STUCK_MINUTES + READING_RETRY_MINUTES), T), 'first')
assert.ok(READING_STUCK_MINUTES * 60 > READING_TIME_LIMIT_S, 'a run that is still inside its own time limit is never taken for dead')
assert.ok(READING_TIME_LIMIT_S < 800, 'and that limit is under the server\'s own (maxDuration in nuxt.config.ts)')
// What the page is told.
assert.equal(readingStatus(null, T), 'reading', 'about to start')
assert.equal(readingStatus(cutOff(2), T), 'reading')
assert.equal(readingStatus(never, T), 'failed')
assert.equal(readingStatus(cutOff(READING_STUCK_MINUTES + 1), T), 'failed')
assert.equal(readingStatus(row(), T), 'ready')
assert.equal(readingStatus(row({ status: 'failed' }), T), 'ready', 'a refresh that fails does not take the reading away')
assert.equal(readingStatus(row({ status: 'running' }), T), 'ready')
console.log('✓ when: the first reading at once, the pages and keyword numbers weekly, the AI part monthly; a trial gets the first one only')

// =====================================================================================================================
// The reading itself, with stand-ins
// =====================================================================================================================

// ---------- The stand-in database ----------
let world
const asTime = v => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).getTime() : v)
/** A column, or a path into a JSON column ("report->analysis->>seo"). */
const valueOf = (r, column) => column.split(/->>?/).reduce((v, key) => (v == null ? undefined : v[key.trim()]), r)
const KEYS = { content_readings: 'site_id', site_content_profiles: 'site_id' }
/** What the database fills in on a new row of `content_readings` (see the migration). */
const NEW_READING = {
  status: 'running', mode: 'first', attempts: 0, error: null, error_detail: null, size: null, host: null, brand: null, market: null, pages: [], keywords: null, analysis: null,
  cost_usd: 0, month: null, month_cost_usd: 0, finished_at: null, pages_read_at: null, keywords_at: null, ai_at: null
}
const query = (table) => {
  world.tables[table] ??= []
  world.asked.push(table)
  const rowsOf = world.tables[table]
  const filters = []
  let patch = null
  let added = null
  let sort = null
  let window = null
  let counting = false
  let extra = []
  const shown = (r) => {
    const out = { ...r }
    // "title:data->>title" and "report->facts->market": the value is handed over under the new name, or its last key.
    for (const { name, path } of extra) out[name] = valueOf(r, path) ?? null
    return out
  }
  const run = () => {
    if (world.broken.has(table)) return { data: null, error: { message: 'database is away' } }
    if (added) {
      const key = KEYS[table]
      for (const a of added.rows) {
        const old = key ? rowsOf.find(r => r[key] === a[key]) : null
        if (old && !added.merge) return { data: null, error: { code: '23505', message: `duplicate key value violates unique constraint "${table}_pkey"` } }
        if (old) Object.assign(old, a)
        else rowsOf.push({ id: randomUUID(), created_at: new Date().toISOString(), ...(table === 'content_readings' ? NEW_READING : {}), ...a })
      }
      world.writes.push({ table, rows: added.rows.length })
      return { data: added.rows.map(a => ({ ...a })), error: null }
    }
    const hit = rowsOf.filter(r => filters.every(f => f(r)))
    if (patch) {
      for (const r of hit) Object.assign(r, patch)
      world.writes.push({ table, rows: hit.length })
      return { data: hit.map(shown), error: null }
    }
    if (counting) return { data: null, count: hit.length, error: null }
    let found = hit.map(shown)
    if (sort) found.sort((a, b) => { const [x, y] = [asTime(a[sort.column]), asTime(b[sort.column])]; return (x < y ? -1 : x > y ? 1 : 0) * (sort.ascending ? 1 : -1) })
    if (window) found = found.slice(window[0], window[1])
    return { data: found, error: null }
  }
  const test = (column, ok) => { filters.push(r => ok(asTime(valueOf(r, column)))); return q }
  const q = {
    select: (columns = '*', options) => {
      if (options?.head) counting = true
      extra = String(columns).split(',').map(c => c.trim()).filter(c => /:|->/.test(c)).map((c) => {
        const [name, path] = c.includes(':') ? c.split(':') : [c.split(/->>?/).at(-1), c]
        return { name: name.trim(), path: path.trim() }
      })
      return q
    },
    insert: (rows) => { added = { rows: [rows].flat(), merge: false }; return q },
    upsert: (rows) => { added = { rows: [rows].flat(), merge: true }; return q },
    update: (p) => { patch = p; return q },
    eq: (c, v) => test(c, x => x === asTime(v)),
    neq: (c, v) => test(c, x => x !== asTime(v)),
    gt: (c, v) => test(c, x => x != null && x > asTime(v)),
    gte: (c, v) => test(c, x => x != null && x >= asTime(v)),
    lt: (c, v) => test(c, x => x != null && x < asTime(v)),
    lte: (c, v) => test(c, x => x != null && x <= asTime(v)),
    in: (c, list) => test(c, x => list.includes(x)),
    is: (c, v) => { assert.equal(v, null); return test(c, x => x == null) },
    // As text (->>) an empty JSON value counts as missing; as JSON (->) it is a value like any other.
    not: (c, op, v) => { assert.deepEqual([op, v], ['is', null]); return test(c, x => (/->[^>][^>]*$/.test(c) && !/->>[^>]*$/.test(c) ? x !== undefined : x != null)) },
    order: (column, options) => { sort = { column, ascending: options?.ascending !== false }; return q },
    limit: (n) => { window = [0, n]; return q },
    range: (from, to) => { window = [from, to + 1]; return q },
    maybeSingle: async () => { const r = run(); return { data: r.data ? r.data[0] ?? null : null, error: r.error } },
    single: async () => { const r = run(); return r.data?.[0] ? { data: r.data[0], error: null } : { data: null, error: r.error ?? { message: 'no row' } } },
    then: (ok, fail) => Promise.resolve(run()).then(ok, fail)
  }
  return q
}
const db = { from: query, rpc: async () => ({ data: true, error: null }), auth: { admin: { getUserById: async () => ({ data: { user: null } }) } } }

// ---------- The stand-in website, keyword provider and AI ----------
const page = (host, path, title, more = {}) => ({
  url: `https://${host}${path}`, path, status: 200, depth: path === '/' ? 0 : 1, redirects: [], loadMs: 120, bytes: 20_000,
  title, metaDescription: `${title}: described on the page itself.`, canonical: null, lang: 'en', hreflang: [], robotsMeta: null, viewport: true, ogSiteName: null,
  headings: [{ level: 1, text: title }, { level: 2, text: `More about ${title}` }, { level: 4, text: 'Small print' }], images: [], internalLinks: [], externalLinks: 0,
  schemaTypes: [], hasFaq: false, hasToc: false, tables: 0, lists: 0, words: 420, longParagraphs: 0, modified: null, hasRating: false, hasAddress: false, hasPhone: false,
  text: `${title}. `.repeat(200), ...more
})
const crawlOf = host => ({
  host, origin: `https://${host}`,
  pages: [page(host, '/', 'Little Carriers', { ogSiteName: 'Little Carriers' }), page(host, '/products', 'Baby carriers'), page(host, '/about', 'About us'), page(host, '/gone', 'Gone', { status: 404 }), page(host, '/blog', 'Blog')],
  facts: { https: true, httpToHttps: true, robotsTxt: true, aiBots: [], sitemap: { found: true, urls: 5 }, llmsTxt: false, brokenLinks: [], checkedLinks: 0, lang: 'en', platform: 'Shopify', market: { country: 'HK', language: 'en' } },
  sitemapLatest: null, passages: new Map()
})
const rankedItem = (keyword, volume, rank, host) => ({
  keyword_data: { keyword, keyword_info: { search_volume: volume }, keyword_properties: { keyword_difficulty: 30 }, search_intent_info: { main_intent: 'commercial' } },
  ranked_serp_element: { serp_item: { rank_absolute: rank, url: `https://${host}/products` } }
})
const ideaItem = (keyword, volume) => ({ keyword, keyword_info: { search_volume: volume }, keyword_properties: { keyword_difficulty: 45 }, search_intent_info: { main_intent: 'informational' } })
const planKeyword = (keyword, volume) => ({ keyword, volume, intent: 'commercial', language: 'en', landingPage: '/products', action: 'Write a buying guide.' })
const ANSWERS = {
  content_reading: () => ({
    keywords: [planKeyword(world.planWord, 1900), planKeyword('  ', null), ...Array.from({ length: 30 }, (_, i) => planKeyword(`carrier idea ${i + 1}`, 100 - i))],
    contentIntent: [{ intent: 'Choosing a carrier', whatUsersWant: 'A clear comparison.', contentToCreate: 'Buying guides.' }],
    contentGuidelines: { tone: ' Warm and practical ', structure: ['Answer first', ' '], mustInclude: ['An FAQ'] },
    questions: ['Which carrier suits a newborn?', '', 'How do I wash a carrier?'],
    localKeywords: ['揹帶 邊隻好']
  }),
  business_profile: () => ({
    summary: 'Sells baby carriers online.', businessType: 'online baby shop', offerings: [{ name: 'Carriers', kind: 'product', detail: 'Soft carriers.' }],
    audience: 'New parents.', sellingPoints: ['Free delivery'], suggestedCoreProduct: 'Baby carriers', voice: 'Caring.', serviceArea: 'Hong Kong',
    themes: ['Carrier guides'], language: 'English'
  }),
  article_topics: () => ({ topics: Array.from({ length: 6 }, (_, i) => ({ topic: `Topic ${i + 1}`, keyword: `keyword ${i + 1}`, language: 'English', reason: 'It sells carriers.' })) })
}
const COSTS = { content_reading: 0.12, business_profile: 0.08, article_topics: 0.02 }
const answer = (status, body) => ({ status, ok: status < 400, json: async () => body, text: async () => JSON.stringify(body) })
const loggedFetch = async (name, url, init) => {
  const body = JSON.parse(init.body)
  if (name === 'dataforseo') {
    const asked = body[0]
    world.calls.push({ name, url, asked })
    if (world.keywordsDown) return answer(200, { status_code: 20000, status_message: 'Ok.', cost: 0, tasks: [{ status_code: 50000, status_message: 'Internal error.', result: null }] })
    const items = url.includes('ranked_keywords')
      ? Array.from({ length: 60 }, (_, i) => rankedItem(i ? `ranked keyword ${i + 1}` : world.rankedWord, 5000 - i * 10, i + 1, asked.target)).slice(0, asked.limit)
      : [ideaItem('how to wear a baby carrier', 880), ideaItem('baby carrier for hiking', 320)]
    return answer(200, { status_code: 20000, status_message: 'Ok.', cost: world.keywordCost, tasks: [{ status_code: 20000, status_message: 'Ok.', result: [{ items }] }] })
  }
  assert.equal(name, 'openrouter')
  const schema = body.response_format?.json_schema?.name
  world.calls.push({ name, schema, model: body.model, prompt: body.messages.at(-1).content })
  if (world.aiOff) return answer(402, { error: { message: 'no credit' } })
  if (world.aiSlow) await new Promise(r => setTimeout(r, world.aiSlow))
  assert.ok(ANSWERS[schema], `an AI request this test does not expect: ${schema}`)
  return answer(200, { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(ANSWERS[schema]()) } }], usage: { cost: COSTS[schema], prompt_tokens: 7000, completion_tokens: 1800 } })
}
const ai = schema => world.calls.filter(c => c.name === 'openrouter' && (!schema || c.schema === schema))
const keywordCalls = () => world.calls.filter(c => c.name === 'dataforseo')

// ---------- What the code finds around it ----------
// Every shared helper is in reach, as it is on the server.
const sharedNames = readdirSync(join(root, 'shared/utils')).filter(f => f.endsWith('.ts'))
await build({ entryPoints: sharedNames.map(f => join(root, 'shared/utils', f)), outdir: join(dir, 'shared'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error', outExtension: { '.js': '.mjs' } })
const shared = await Promise.all(sharedNames.map(f => import(pathToFileURL(join(dir, 'shared', f.replace(/\.ts$/, '.mjs'))).href)))
Object.assign(globalThis, ...shared, {
  __world: null,
  UNLIMITED: 9999,
  useAdminSupabase: () => db,
  useRuntimeConfig: () => ({ openrouterApiKey: 'test-key', dataforseo: { login: 'test-login', password: 'test-password' }, unlimitedEmails: '' }),
  createError: ({ statusCode, message, data }) => Object.assign(new Error(message), { statusCode, data }),
  dbError: (error, context) => { throw Object.assign(new Error(`${context}: ${error?.message}`), { statusCode: 500 }) },
  isUnlimitedAccount: async id => world.unlimited.has(id),
  getCookie: () => undefined,
  logActivity: async () => {},
  loggedFetch,
  // Brand DNA fetches the home page again and looks for a shop's catalogue: here the website does not answer that.
  safeFetch: async () => { throw new Error('the stand-in website cannot be fetched') }
})
Object.assign(globalThis, await load("export * from './server/utils/usage.ts'", 'server-usage'))
Object.assign(globalThis, await load("export * from './server/utils/phrases.ts'", 'server-phrases'))
const { standingOf } = await load("export * from './server/utils/standing.ts'", 'server-standing')
const SWAP = Object.keys(STAND_INS)
const code = await load(`
  export { runContentReading, runContentReadings, openReading, retryReading } from './server/services/content/reading.ts'
  export { siteReading, readingState, readingToUse, hasReading } from './server/services/content/readingStore.ts'
  export { listContentKeywords, setCustomKeyword } from './server/services/contentKeywords.service.ts'
  export { getArticleMonth, suggestTopics, createArticle, planNow } from './server/services/articles.service.ts'
  export { buildProfile, loadSetup, AI_OFF_MESSAGE } from './server/services/contentSetup.service.ts'
  export { MODELS } from './server/services/scan/models.ts'`, 'code', SWAP)
const { runContentReading, runContentReadings, openReading, retryReading, listContentKeywords, setCustomKeyword, getArticleMonth, suggestTopics, createArticle, planNow, loadSetup, AI_OFF_MESSAGE, MODELS } = code

// ---------- The accounts ----------
const FAR = '2099-01-01T00:00:00.000Z'
const sub = (user_id, more) => ({ user_id, status: 'active', current_period_end: FAR, grace_until: null, trial_articles_used: 0, trial_ideas_used: 0, ...more })
const site = (id, user_id, domain, day) => ({ id, user_id, domain, created_at: `2027-01-${String(day).padStart(2, '0')}T00:00:00.000Z`, autopilot: false, article_schedule: null, articles_per_month: null })
/** A full scan's report, with only what the readers take from it. */
const scanReport = (host, word) => ({
  host, brand: 'Scanned Brand', level: 'full', facts: { market: { country: 'HK', language: 'en', confirmed: true } },
  keywords: { available: true, ranked: [{ keyword: `${word} ranked`, volume: 2400, difficulty: 20, intent: 'commercial', rank: 3, url: `https://${host}/scanned` }], ideas: [], rankedLimit: 25 },
  analysis: {
    summary: 'A summary.', topFixes: [],
    seo: { keywords: [planKeyword(`${word} plan`, 700)], contentIntent: [{ intent: 'Scanned intent', whatUsersWant: 'x', contentToCreate: 'y' }], contentGuidelines: { tone: 'Scanned tone', wordCount: '1500', structure: [], mustInclude: [] } },
    geo: { faqs: [{ question: 'A scanned question?', answer: 'Yes.' }], localKeywords: [{ keyword: 'scanned phrase', language: 'en', note: '' }] }
  }
})
const addScan = (user_id, domain, word, created_at) => {
  const id = randomUUID()
  world.tables.scans.push({ id, user_id, domain, status: 'done', level: 'full', created_at, report: scanReport(domain, word) })
  world.tables.scan_pages.push(
    { id: 1, scan_id: id, url: `https://${domain}/`, status_code: 200, data: { title: 'Scanned home', metaDescription: 'The scanned home page.', headings: [], text: 'Scanned home text.' } },
    { id: 2, scan_id: id, url: `https://${domain}/scanned`, status_code: 200, data: { title: 'Scanned products', metaDescription: 'Scanned.', headings: [], text: 'Scanned products text.' } },
    { id: 3, scan_id: id, url: `https://${domain}/scanned-about`, status_code: 200, data: { title: 'Scanned about', metaDescription: 'Scanned.', headings: [], text: 'Scanned about text.' } }
  )
  return id
}
const brief = { coreProduct: 'Baby carriers', focus: '', audience: '', avoid: '', language: '', voice: '', serviceArea: '', themes: [], createImages: false }
const fresh = () => {
  ahead += 400 * DAY // every part of the test starts on a day of its own
  world = {
    tables: { subscriptions: [], sites: [], content_readings: [], scans: [], scan_pages: [], site_content_profiles: [], account_settings: [], ai_usage: [], articles: [] },
    asked: [], writes: [], calls: [], crawled: [], jobs: [], broken: new Set(), unlimited: new Set(), down: new Set(),
    keywordCost: 0.015, keywordsDown: false, aiOff: false, aiSlow: 0, planWord: 'best baby carrier', rankedWord: 'baby carrier',
    crawl: (host, opts) => {
      world.crawled.push({ host, opts })
      if (world.down.has(host)) throw new Error(`We couldn't open ${host}. Please check the address and that the website is online.`)
      return crawlOf(host)
    },
    account: (id) => {
      const s = standingOf(world.tables.subscriptions.find(r => r.user_id === id))
      return { modules: { scan: s.scan, content: s.content, social: s.social }, status: s.status, access: s.access }
    }
  }
  globalThis.__world = world
  world.tables.subscriptions.push(
    sub('old', { plan: 'growth' }),
    sub('content', modules('growth', null)),
    sub('both', modules('growth', 'growth')),
    sub('mixed', modules('growth', 'starter')),
    sub('trial', { ...modules('starter', null), status: 'trialing' }),
    sub('ended', { ...modules('growth', null), current_period_end: ago(3 * DAY) }),
    sub('scanner', modules(null, 'growth'))
  )
  world.tables.sites.push(
    site('old-1', 'old', 'oldshop.example', 1),
    site('c-1', 'content', 'cshop.example', 1), site('c-2', 'content', 'cshop2.example', 2),
    site('b-1', 'both', 'bothshop.example', 1),
    site('m-1', 'mixed', 'mixed1.example', 1), site('m-2', 'mixed', 'mixed2.example', 2),
    site('t-1', 'trial', 'trialshop.example', 1),
    site('e-1', 'ended', 'endedshop.example', 1),
    site('s-1', 'scanner', 'scanner.example', 1)
  )
  for (const s of world.tables.sites) world.tables.site_content_profiles.push({ site_id: s.id, user_id: s.user_id, profile: null, profiled_at: null, brief, brief_updated_at: null, business_info: { country: 'HK', city: '' }, dismissed_keywords: [], custom_keywords: [] })
  addScan('old', 'oldshop.example', 'old', ago(30 * DAY))
  addScan('both', 'bothshop.example', 'both', ago(30 * DAY))
  addScan('mixed', 'mixed1.example', 'mixed', ago(30 * DAY))
}
const reading = id => world.tables.content_readings.find(r => r.site_id === id)
const usage = (id, feature) => world.tables.ai_usage.filter(r => r.site_id === id && (!feature || r.feature === feature))
const ws = accountId => ({ accountId, userId: accountId, role: 'owner' })
const event = (language) => ({ path: '/api/articles', context: language ? { uiLanguage: language } : {}, waitUntil: job => world.jobs.push(job) })
const settle = async () => { while (world.jobs.length) await world.jobs.shift() }
const quiet = async (job) => {
  const { error, warn, info } = console
  console.error = console.warn = console.info = () => {}
  try { return await job() } finally { Object.assign(console, { error, warn, info }) }
}
const refused = async (promise, statusCode, message) => {
  const err = await promise.then(() => null, e => e)
  assert.ok(err, 'expected a refusal')
  assert.deepEqual([err.statusCode, err.message], [statusCode, message])
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what ?? 'cost'}: ${a} is not ${b}`)
const MONTH = '2099-06'

// ---------- A plan sold before the modules: nothing changes ----------
fresh()
let run = await quiet(() => runContentReading('old-1'))
assert.deepEqual([run.ran, run.cost], [false, 0])
assert.match(run.note, /works from its full scans/)
const oldKeywords = await listContentKeywords(event(), ws('old'), 'oldshop.example')
assert.deepEqual([oldKeywords.available, oldKeywords.reading], [true, null])
assert.deepEqual(oldKeywords.keywords.map(k => [k.keyword, k.source, k.volume, k.rank, k.landingPage]), [
  ['old ranked', 'ranked', 2400, 3, 'https://oldshop.example/scanned'], ['old plan', 'plan', 700, null, '/products']
], 'the picker shows the full scan, as before')
const oldMonth = await getArticleMonth(event(), ws('old'), 'oldshop.example', MONTH)
assert.deepEqual([oldMonth.hasAnalysis, oldMonth.reading, oldMonth.canWrite], [true, null, true])
await quiet(() => suggestTopics(event(), ws('old'), 'oldshop.example'))
let prompt = ai('article_topics')[0].prompt
assert.match(prompt, /old plan/)
assert.match(prompt, /Scanned intent/)
assert.match(prompt, /A scanned question\?/)
assert.match(prompt, /Website: oldshop\.example \(Scanned Brand\)/)
assert.match(ai('business_profile')[0].prompt, /https:\/\/oldshop\.example\/scanned/, 'Brand DNA is read from the scan\'s pages')
// A website of that account without a scan is asked for one, in the same words as before.
world.tables.sites.push(site('old-2', 'old', 'oldshop2.example', 2))
world.tables.site_content_profiles.push({ site_id: 'old-2', user_id: 'old', brief, business_info: null })
const oldEmpty = await getArticleMonth(event(), ws('old'), 'oldshop2.example', MONTH)
assert.deepEqual([oldEmpty.hasAnalysis, oldEmpty.reading], [false, null])
assert.deepEqual(await listContentKeywords(event(), ws('old'), 'oldshop2.example'), { available: false, keywords: [], dismissed: [], reading: null })
await refused(suggestTopics(event(), ws('old'), 'oldshop2.example'), 409, 'Run a full scan of this website first, so we know what to write about.')
await refused(planNow(event(), ws('old'), 'oldshop2.example'), 409, 'Run a full scan of this website first, so we know what to write about.')
await refused(setCustomKeyword(event(), ws('old'), 'oldshop2.example', 'my keyword', false), 409, 'Run a full scan of this website first. Then you can add your own keywords.')
assert.equal(world.asked.includes('content_readings'), false, 'the table of readings is never asked for such an account')
assert.deepEqual([world.jobs.length, world.crawled.length, keywordCalls().length, ai('content_reading').length], [0, 0, 0, 0], 'and nothing is read')
console.log('✓ a plan sold before the modules: no reading, the table is not asked, every answer as before')

// ---------- The first reading ----------
fresh()
// Opening the article calendar is what starts it.
let month = await getArticleMonth(event(), ws('content'), 'cshop.example', MONTH)
assert.equal(month.hasAnalysis, false)
assert.deepEqual([month.reading.status, month.reading.message, month.reading.canRetry, month.reading.readAt], ['reading', READING_RUNNING, false, null])
assert.equal(world.jobs.length, 1, 'started behind the request')
await quiet(settle)
let r = reading('c-1')
assert.deepEqual([r.status, r.mode, r.attempts, r.error, r.size, r.host, r.brand], ['done', 'first', 0, null, 'growth', 'cshop.example', 'Little Carriers'])
assert.deepEqual(r.market, { country: 'HK', language: 'en', confirmed: true }, 'the country the owner chose for the website')
assert.ok(r.pages_read_at && r.keywords_at && r.ai_at && r.finished_at)
// The pages: what the writer links to and what Brand DNA reads, without the page that is gone.
assert.deepEqual(r.pages.map(p => p.url), ['https://cshop.example/', 'https://cshop.example/products', 'https://cshop.example/about', 'https://cshop.example/blog'])
assert.deepEqual(Object.keys(r.pages[0]), ['url', 'title', 'description', 'headings', 'text'])
assert.deepEqual([r.pages[0].text.length, r.pages[1].text.length, r.pages[0].headings.length], [1500, 500, 2])
assert.deepEqual(world.crawled, [{ host: 'cshop.example', opts: { maxPages: 40, maxLinkChecks: 0 } }], 'read once, with the scan\'s crawler, without checking links')
// The keyword numbers: as a scan report keeps them, at the size of AI Content (Growth measures 25 ranked keywords).
assert.deepEqual(keywordCalls().map(c => [c.url.split('/google/')[1], c.asked.target, c.asked.location_code, c.asked.limit]), [['ranked_keywords/live', 'cshop.example', 2344, 25], ['keywords_for_site/live', 'cshop.example', 2344, 40]])
assert.deepEqual([r.keywords.available, r.keywords.ranked.length, r.keywords.ideas.length, r.keywords.rankedLimit], [true, 25, 2, 25])
assert.deepEqual(r.keywords.ranked[0], { keyword: 'baby carrier', volume: 5000, difficulty: 30, intent: 'commercial', rank: 1, url: 'https://cshop.example/products' })
// The AI part: one request, and only what the writer, the topic ideas and the keyword picker read.
assert.equal(ai('content_reading').length, 1, 'ONE AI request')
assert.equal(ai('content_reading')[0].model, MODELS.contentReading)
assert.match(ai('content_reading')[0].prompt, /10–20 keywords, the most valuable first, and never more than 20/)
assert.match(ai('content_reading')[0].prompt, /"site":"cshop\.example"/)
assert.deepEqual(Object.keys(r.analysis), ['seo', 'geo'])
assert.deepEqual(Object.keys(r.analysis.seo), ['keywords', 'contentIntent', 'contentGuidelines'])
assert.equal(r.analysis.seo.keywords.length, 20, 'the keyword plan is cut to the size\'s limit, and an empty keyword is left out')
assert.deepEqual(r.analysis.seo.keywords[0], planKeyword('best baby carrier', 1900))
assert.deepEqual(r.analysis.seo.contentGuidelines, { tone: 'Warm and practical', structure: ['Answer first'], mustInclude: ['An FAQ'] })
assert.deepEqual(r.analysis.geo, { faqs: [{ question: 'Which carrier suits a newborn?' }, { question: 'How do I wash a carrier?' }], localKeywords: [{ keyword: '揹帶 邊隻好' }] })
// Brand DNA: written because the website had none, from the pages just read.
assert.equal(ai('business_profile').length, 1)
assert.match(ai('business_profile')[0].prompt, /https:\/\/cshop\.example\/products/)
assert.equal((await loadSetup(db, 'c-1')).profile.summary, 'Sells baby carriers online.')
// The cost: every call is on the books, for this account and website, as "Content reading".
const firstCost = 0.015 * 2 + 0.12 + 0.08
near(Number(r.cost_usd), firstCost)
near(Number(r.month_cost_usd), firstCost)
let rows = usage('c-1')
assert.deepEqual(rows.map(u => [u.feature, u.section, u.step, u.provider, u.cost_usd, u.ok]).sort(), [
  ['content_reading', 'content', 'reading_keywords', 'dataforseo', 0.015, true],
  ['content_reading', 'content', 'reading_keywords', 'dataforseo', 0.015, true],
  ['content_reading', 'content', 'reading_plan', 'openrouter', 0.12, true],
  ['profile', 'content', 'profile', 'openrouter', 0.08, true]
].sort())
assert.ok(rows.every(u => u.account_id === 'content' && u.ref_kind === 'reading' && u.ref_id === r.run_id && u.trigger === 'customer' && u.paid_with === 'plan'))
near(rows.reduce((n, u) => n + u.cost_usd, 0), Number(r.cost_usd), 'the row says what the books say')
assert.equal(globalThis.usageFeatureLabel('content_reading'), 'Content reading', 'its own line on the admin Costs page')
assert.equal(globalThis.usageStepLabel('reading_plan'), 'Content reading: keyword plan and writing guide')
assert.equal(globalThis.usageStepLabel('reading_keywords'), 'Content reading: keyword data (DataForSEO)')
assert.ok(firstCost < READING_COST_CEILING.first)
console.log('✓ the first reading: the pages, the keyword numbers, one AI request, Brand DNA, and every call on the books')

// ---------- The readers work from it ----------
world.calls.length = 0
month = await getArticleMonth(event(), ws('content'), 'cshop.example', MONTH)
assert.equal(month.hasAnalysis, true)
assert.deepEqual([month.reading.status, month.reading.message, month.reading.canRetry, month.reading.readAt], ['ready', null, false, r.ai_at])
let list = await listContentKeywords(event(), ws('content'), 'cshop.example')
assert.deepEqual([list.available, list.reading.status, list.keywords.length], [true, 'ready', 45])
assert.deepEqual(list.keywords[0], { keyword: 'baby carrier', volume: 5000, difficulty: 30, level: 'easy', intent: 'commercial', rank: 1, language: null, landingPage: 'https://cshop.example/products', source: 'ranked', used: false })
assert.deepEqual(list.keywords.find(k => k.keyword === 'best baby carrier'), { keyword: 'best baby carrier', volume: 1900, difficulty: null, level: null, intent: 'commercial', rank: null, language: 'en', landingPage: '/products', source: 'plan', used: false })
const own = await setCustomKeyword(event(), ws('content'), 'cshop.example', 'organic cotton carrier', false)
assert.equal(own.list.keywords[0].keyword, 'organic cotton carrier')
assert.equal((await quiet(() => suggestTopics(event(), ws('content'), 'cshop.example'))).length, 6)
prompt = ai('article_topics')[0].prompt
assert.match(prompt, /Website: cshop\.example \(Little Carriers\)\. Market: HK\./)
assert.match(prompt, /"keyword":"best baby carrier","volume":1900,"intent":"commercial","language":"English","action":"Write a buying guide\."/)
assert.match(prompt, /Choosing a carrier/)
assert.match(prompt, /Which carrier suits a newborn\?/)
assert.match(prompt, /揹帶 邊隻好/)
assert.match(prompt, /Sells baby carriers online\./, 'with the Brand DNA the reading wrote')
assert.deepEqual([world.jobs.length, ai('content_reading').length, ai('business_profile').length, keywordCalls().length], [0, 0, 0, 0], 'reading it starts nothing and buys nothing')
// The account moves to a smaller AI Content: the lists are cut to that size on every read, like a scan report.
world.tables.subscriptions.find(s => s.user_id === 'content').content_size = 'starter'
list = await listContentKeywords(event(), ws('content'), 'cshop.example')
assert.deepEqual([list.keywords.filter(k => k.source === 'ranked').length, list.keywords.filter(k => k.source === 'plan').length], [10, 10])
world.tables.subscriptions.find(s => s.user_id === 'content').content_size = 'growth'
console.log('✓ the article calendar, the topic ideas, the keyword picker and Brand DNA work from the reading')

// ---------- When it is read again ----------
const firstRun = { ...r }
run = await runContentReading('c-1')
assert.deepEqual([run.ran, run.note], [false, 'No reading is due.'])
ahead += 6 * DAY
assert.equal((await runContentReading('c-1')).ran, false, 'six days later: still nothing')
// A week later: the pages again (free) and the keyword numbers. No AI.
ahead += DAY + HOUR
world.calls.length = 0
world.crawled.length = 0
world.rankedWord = 'baby sling'
run = await quiet(() => runContentReading('c-1'))
r = reading('c-1')
assert.deepEqual([run.ran, run.mode, run.ok], [true, 'weekly', true])
assert.deepEqual([world.crawled.length, keywordCalls().length, ai().length], [1, 2, 0], 'a weekly run asks no AI')
near(run.cost, 0.03)
assert.ok(run.cost < READING_COST_CEILING.weekly)
assert.deepEqual([r.status, r.mode, r.ai_at, r.keywords.ranked[0].keyword], ['done', 'weekly', firstRun.ai_at, 'baby sling'])
assert.ok(r.pages_read_at > firstRun.pages_read_at && r.keywords_at > firstRun.keywords_at)
assert.deepEqual(r.analysis, firstRun.analysis, 'the AI part is the one from the first reading')
near(Number(r.month_cost_usd), firstCost + 0.03, 'the month adds up')
assert.ok(usage('c-1').filter(u => u.ref_id === r.run_id).every(u => u.trigger === 'system' && u.step === 'reading_keywords'), 'started by the hourly round')
assert.equal((await listContentKeywords(event(), ws('content'), 'cshop.example')).keywords.some(k => k.keyword === 'baby sling'), true)
// A month after the first reading: everything again, Brand DNA included.
ahead += 23 * DAY
world.calls.length = 0
world.planWord = 'best baby sling'
run = await quiet(() => runContentReading('c-1'))
r = reading('c-1')
assert.deepEqual([run.ran, run.mode, run.ok], [true, 'monthly', true])
assert.deepEqual([keywordCalls().length, ai('content_reading').length, ai('business_profile').length], [2, 1, 1])
assert.ok(r.ai_at > firstRun.ai_at)
assert.equal(r.analysis.seo.keywords[0].keyword, 'best baby sling')
assert.equal((await runContentReading('c-1')).ran, false)
// A free trial gets its first reading and no refresh, however long it is made to last.
await quiet(() => runContentReading('t-1'))
assert.deepEqual([reading('t-1').status, reading('t-1').size, reading('t-1').analysis.seo.keywords.length, reading('t-1').keywords.ranked.length], ['done', 'starter', 10, 10], 'at the size of its AI Content')
assert.ok(usage('t-1').length === 4 && usage('t-1').every(u => u.paid_with === 'trial'))
ahead += 40 * DAY
assert.equal((await runContentReading('t-1')).ran, false)
console.log('✓ read again: the pages and keyword numbers weekly, the AI part and Brand DNA monthly, nothing for a trial')

// ---------- Who is read ----------
fresh()
for (const id of ['old-1', 'b-1', 'm-1', 'e-1', 's-1']) {
  run = await quiet(() => runContentReading(id))
  assert.equal(run.ran, false, id)
}
assert.equal((await quiet(() => runContentReading('nowhere'))).ran, false)
assert.deepEqual([world.tables.content_readings.length, world.crawled.length, world.calls.length], [0, 0, 0], 'Scan works on it, or the plan ended, or there is no AI Content: not read')
// AI Content on two websites, Scan on the older one: only the other is read.
await quiet(() => runContentReading('m-2'))
assert.deepEqual(world.tables.content_readings.map(x => [x.site_id, x.status]), [['m-2', 'done']])
const mixed1 = await listContentKeywords(event(), ws('mixed'), 'mixed1.example')
assert.deepEqual([mixed1.reading, mixed1.keywords.map(k => k.keyword)], [null, ['mixed ranked', 'mixed plan']], 'the website Scan works on shows its full scan')
const mixed2 = await listContentKeywords(event(), ws('mixed'), 'mixed2.example')
assert.deepEqual([mixed2.reading.status, mixed2.keywords[0].keyword], ['ready', 'baby carrier'])
// A website both modules work on: its full scan, exactly as on a plan sold before the modules.
const both = await listContentKeywords(event(), ws('both'), 'bothshop.example')
assert.deepEqual(both, { ...oldKeywords, keywords: oldKeywords.keywords.map(k => ({ ...k, keyword: k.keyword.replace('old', 'both'), landingPage: k.landingPage.replace('oldshop', 'bothshop') })) })
const bothMonth = await getArticleMonth(event(), ws('both'), 'bothshop.example', MONTH)
assert.deepEqual([bothMonth.hasAnalysis, bothMonth.reading, world.jobs.length], [true, null, 0])
// The newest of the two is used. A reading from before the account added Scan stays in use until a full scan is made.
world.tables.content_readings.push({ ...reading('m-2'), site_id: 'b-1', user_id: 'both', ai_at: ago(40 * DAY), pages_read_at: ago(40 * DAY), keywords_at: ago(40 * DAY) })
assert.equal((await listContentKeywords(event(), ws('both'), 'bothshop.example')).keywords[0].keyword, 'both ranked', 'the full scan is newer')
reading('b-1').ai_at = ago(DAY)
assert.equal((await listContentKeywords(event(), ws('both'), 'bothshop.example')).keywords[0].keyword, 'baby carrier', 'the reading is newer')
assert.equal((await listContentKeywords(event(), ws('both'), 'bothshop.example')).reading, null, 'and the page is not told about a reading it does not wait for')
assert.equal((await runContentReading('b-1')).ran, false, 'it is not refreshed: Scan works on the website now')
console.log('✓ who is read: only the websites AI Content works on without Scan; the newest of full scan and reading is used')

// ---------- Two runs at once ----------
fresh()
world.aiSlow = 20
let runs = await quiet(() => Promise.all([runContentReading('c-2'), runContentReading('c-2'), runContentReading('c-2')]))
assert.deepEqual(runs.map(x => x.ran).sort(), [false, false, true], 'one of the three reads the website')
assert.equal(runs.filter(x => !x.ran).every(x => x.note === 'Another run is reading this website.'), true)
assert.deepEqual([world.crawled.length, keywordCalls().length, ai('content_reading').length, world.tables.content_readings.length], [1, 2, 1, 1])
// The same through the pages: three of them opened together start one reading.
await Promise.all([getArticleMonth(event(), ws('content'), 'cshop.example', MONTH), listContentKeywords(event(), ws('content'), 'cshop.example'), openReading(event(), 'content', 'c-1')])
assert.equal(world.jobs.length, 3)
await quiet(settle)
assert.deepEqual([world.crawled.filter(c => c.host === 'cshop.example').length, ai('content_reading').length], [1, 2])
// A run that is going on is not started beside, and the pages say so.
Object.assign(reading('c-1'), { status: 'running', started_at: ago(60_000), ai_at: null, analysis: null })
world.calls.length = 0
assert.equal((await runContentReading('c-1')).ran, false)
month = await getArticleMonth(event(), ws('content'), 'cshop.example', MONTH)
assert.deepEqual([month.hasAnalysis, month.reading.status, month.reading.message, world.jobs.length], [false, 'reading', READING_RUNNING, 0])
await refused(suggestTopics(event(), ws('content'), 'cshop.example'), 409, READING_WAIT_TO_WRITE)
await refused(planNow(event(), ws('content'), 'cshop.example'), 409, READING_WAIT_TO_WRITE)
await refused(createArticle(event(), ws('content'), { domain: 'cshop.example', topic: 'A topic', plannedFor: '2099-12-01', language: 'English', tone: 'Friendly', writeNow: true }), 409, READING_WAIT_TO_WRITE)
await refused(setCustomKeyword(event(), ws('content'), 'cshop.example', 'my keyword', false), 409, READING_WAIT_FOR_KEYWORDS)
assert.equal((await retryReading(event(), ws('content'), 'cshop.example')).status, 'reading', '"Try again" while it runs starts nothing')
assert.deepEqual([world.jobs.length, world.calls.length], [0, 0])
// The server stopped in the middle of a run: it is taken over later, as a failed try.
Object.assign(reading('c-1'), { started_at: ago((READING_STUCK_MINUTES + READING_RETRY_MINUTES + 1) * 60_000) })
assert.equal((await getArticleMonth(event(), ws('content'), 'cshop.example', MONTH)).reading.status, 'reading', 'opening the page starts it again')
await quiet(settle)
assert.deepEqual([reading('c-1').status, reading('c-1').attempts, ai('content_reading').length], ['done', 0, 1])
console.log('✓ the claim: two runs at once do one reading, and a run that is going on is left alone')

// ---------- The spending stop ----------
fresh()
// Keyword numbers that cost far more than they should: the AI part is not started.
world.keywordCost = 0.35
run = await quiet(() => runContentReading('c-1'))
r = reading('c-1')
assert.deepEqual([run.ran, run.ok, ai().length], [true, false, 0], 'no AI request once the run has cost its most')
assert.match(run.note, /spending stop of \$0\.6 before the AI part/)
assert.deepEqual([r.status, r.error, r.attempts, r.ai_at], ['failed', READING_FAILED, 1, null])
assert.match(r.error_detail, /spending stop/)
near(Number(r.cost_usd), 0.7)
assert.ok(usage('c-1').length === 2 && usage('c-1').every(u => u.step === 'reading_keywords'), 'what it did spend is on the books')
assert.ok(r.pages.length && r.keywords.available, 'what was read is kept')
// An hour later it is tried again. The keyword numbers are a few minutes old: they are not bought twice.
assert.equal((await runContentReading('c-1')).ran, false, 'not before the hour is over')
ahead += READING_RETRY_MINUTES * 60_000 + 1000
world.calls.length = 0
run = await quiet(() => runContentReading('c-1'))
r = reading('c-1')
assert.deepEqual([run.ok, keywordCalls().length, ai('content_reading').length, r.status, r.attempts], [true, 0, 1, 'done', 0])
near(Number(r.month_cost_usd), 0.7 + 0.12 + 0.08, 'the month counts both runs')
// The month's stop: a website that has spent it is not read again until the next month.
Object.assign(reading('c-1'), { status: 'failed', ai_at: null, analysis: null, attempts: 1, finished_at: ago(2 * HOUR), month_cost_usd: READING_MONTH_CEILING })
world.calls.length = 0
run = await runContentReading('c-1')
assert.equal(run.ran, false)
assert.match(run.note, /this month's spending stop of \$1\.5/)
month = await getArticleMonth(event(), ws('content'), 'cshop.example', MONTH)
assert.deepEqual([month.reading.status, month.reading.message, month.reading.canRetry, world.jobs.length], ['failed', READING_TRIED_ENOUGH, false, 0])
await refused(retryReading(event(), ws('content'), 'cshop.example'), 429, READING_TRIED_ENOUGH)
const stopped = await runContentReadings({ dryRun: true })
assert.deepEqual([stopped.started.some(s => s.domain === 'cshop.example'), stopped.started.some(s => s.domain === 'cshop2.example')], [false, true], 'the hourly round leaves it alone too')
// A new month starts from zero.
reading('c-1').month = '2001-01'
assert.equal((await getArticleMonth(event(), ws('content'), 'cshop.example', MONTH)).reading.status, 'reading')
await quiet(settle)
assert.equal(reading('c-1').status, 'done')
console.log('✓ the spending stop: no paid step once a run has cost its most, and no run once the month has')

// ---------- A reading that fails ----------
fresh()
world.down.add('cshop.example')
month = await getArticleMonth(event(), ws('content'), 'cshop.example', MONTH)
assert.equal(month.reading.status, 'reading')
await quiet(settle)
r = reading('c-1')
assert.deepEqual([r.status, r.error, r.attempts, Number(r.cost_usd), r.ai_at, world.calls.length], ['failed', READING_SITE_DOWN, 1, 0, null, 0])
assert.match(r.error_detail, /couldn't open cshop\.example/, 'what really went wrong is kept for staff')
// The pages say so, in the reader's language, and offer "Try again".
month = await getArticleMonth(event(), ws('content'), 'cshop.example', MONTH)
assert.deepEqual([month.hasAnalysis, month.reading.status, month.reading.message, month.reading.canRetry], [false, 'failed', READING_SITE_DOWN, true])
const inChinese = (await getArticleMonth(event('zh-tw'), ws('content'), 'cshop.example', MONTH)).reading.message
assert.ok(inChinese && inChinese !== READING_SITE_DOWN && /[\u4e00-\u9fff]/.test(inChinese), 'translated for the reader')
list = await listContentKeywords(event(), ws('content'), 'cshop.example')
assert.deepEqual([list.available, list.reading.status, list.reading.canRetry], [false, 'failed', true])
await refused(suggestTopics(event(), ws('content'), 'cshop.example'), 409, READING_NEEDED_TO_WRITE)
await refused(setCustomKeyword(event(), ws('content'), 'cshop.example', 'my keyword', false), 409, READING_WAIT_FOR_KEYWORDS)
assert.equal(world.jobs.length, 0, 'opening the pages again does not start it again straight away')
// "Try again" does, at once. The website is back.
world.down.clear()
const again = await retryReading(event(), ws('content'), 'cshop.example')
assert.deepEqual([again.status, again.message, again.canRetry, world.jobs.length], ['reading', READING_RUNNING, false, 1])
await quiet(settle)
r = reading('c-1')
assert.deepEqual([r.status, r.error, r.error_detail, r.attempts], ['done', null, null, 0])
assert.equal((await getArticleMonth(event(), ws('content'), 'cshop.example', MONTH)).reading.status, 'ready')
assert.equal(await retryReading(event(), ws('content'), 'cshop.example').then(s => s.status), 'ready', '"Try again" on a website that has its reading starts nothing')
assert.equal(await retryReading(event(), ws('old'), 'oldshop.example'), null, 'and a website that works from full scans has nothing to try again')
assert.equal(world.jobs.length, 0)
// By itself it is tried again an hour later, three times in a row, then once a week.
world.down.add('cshop2.example')
for (let tries = 1; tries <= READING_MAX_TRIES; tries++) {
  assert.equal((await quiet(() => runContentReading('c-2'))).ran, true, `try ${tries}`)
  assert.equal(reading('c-2').attempts, tries)
  assert.equal((await runContentReading('c-2')).ran, false)
  ahead += READING_RETRY_MINUTES * 60_000 + 1000
}
assert.equal((await runContentReading('c-2')).ran, false, 'after three tries it waits a week')
ahead += 7 * DAY
assert.equal((await quiet(() => runContentReading('c-2'))).ran, true)
// Our AI account is off: the customer is told that, and nothing about our account.
fresh()
world.aiOff = true
await quiet(() => runContentReading('c-1'))
assert.deepEqual([reading('c-1').status, reading('c-1').error], ['failed', AI_OFF_MESSAGE])
assert.match(reading('c-1').error_detail, /no credit left/)
// The keyword provider is away: the reading is still written, from the pages, and the numbers are asked for again later.
fresh()
world.keywordsDown = true
run = await quiet(() => runContentReading('c-1'))
r = reading('c-1')
assert.deepEqual([run.ok, r.status, r.keywords.available, r.keywords_at, ai('content_reading').length], [true, 'done', false, null, 1])
assert.match(ai('content_reading')[0].prompt, /"keywords":\{"unavailable":/)
world.keywordsDown = false
run = await quiet(() => runContentReading('c-1'))
assert.deepEqual([run.mode, run.ok, reading('c-1').keywords.available, ai('content_reading').length], ['weekly', true, true, 1])
// A refresh that fails keeps what the website had.
ahead += 8 * DAY
world.keywordsDown = true
const before = { ...reading('c-1') }
run = await quiet(() => runContentReading('c-1'))
r = reading('c-1')
assert.deepEqual([run.mode, run.ok, r.status, r.attempts], ['weekly', false, 'failed', 1])
assert.deepEqual([r.keywords, r.keywords_at, r.analysis, r.ai_at], [before.keywords, before.keywords_at, before.analysis, before.ai_at])
assert.equal((await getArticleMonth(event(), ws('content'), 'cshop.example', MONTH)).reading.status, 'ready', 'and the pages go on working from it')
console.log('✓ a failed reading says so, is tried again by itself and on "Try again", and never takes away what was read')

// ---------- The hourly round ----------
fresh()
world.tables.subscriptions.push(sub('many', modules('agency', null)))
for (let i = 1; i <= 5; i++) world.tables.sites.push(site(`n-${i}`, 'many', `many${i}.example`, i))
// c-1 is due its weekly run, c-2 its monthly one; the trial's and the five new websites have never been read.
const readRow = (site_id, user_id, days) => ({
  site_id, user_id, status: 'done', mode: 'first', run_id: randomUUID(), attempts: 0, error: null, error_detail: null, size: 'growth', host: 'x', brand: 'x', market: { country: 'HK', language: 'en' },
  pages: [], keywords: { available: true, ranked: [], ideas: [] }, analysis: { seo: { keywords: [], contentIntent: [], contentGuidelines: { tone: '', structure: [], mustInclude: [] } }, geo: { faqs: [], localKeywords: [] } },
  cost_usd: 0.2, month: '2001-01', month_cost_usd: 0.2, started_at: ago(days * DAY), finished_at: ago(days * DAY), pages_read_at: ago(days * DAY), keywords_at: ago(days * DAY), ai_at: ago(days * DAY)
})
world.tables.content_readings.push(readRow('c-1', 'content', 8), readRow('c-2', 'content', 31), readRow('m-2', 'mixed', 2))
// A trial run: what would be started, and nothing else.
const snapshot = JSON.stringify(world.tables)
world.writes.length = 0
let round = await runContentReadings({ dryRun: true })
assert.deepEqual([round.dryRun, round.accounts, round.sites, round.due], [true, 4, 9, { first: 6, weekly: 1, monthly: 1 }])
assert.deepEqual(round.started.map(s => `${s.mode} ${s.domain}`), ['first many1.example', 'first many2.example', 'first many3.example', 'first many4.example', 'weekly cshop.example'],
  'the first readings come first, and no more than a round may start')
assert.deepEqual([round.done, round.failed, round.cost], [0, 0, 0])
assert.deepEqual([world.writes.length, world.calls.length, world.crawled.length, JSON.stringify(world.tables) === snapshot], [0, 0, 0, true], 'a trial run reads nothing, spends nothing and writes nothing')
assert.equal(READINGS_PER_ROUND.full, 4)
// A real round does them, side by side, and the next one goes on where it stopped.
round = await quiet(() => runContentReadings())
assert.deepEqual([round.dryRun, round.started.length, round.done, round.failed], [false, 5, 5, 0])
near(round.cost, 4 * firstCost + 0.03)
assert.deepEqual([ai('content_reading').length, ai('business_profile').length, keywordCalls().length], [4, 4, 10])
round = await quiet(() => runContentReadings())
assert.deepEqual(round.started.map(s => `${s.mode} ${s.domain}`), ['first many5.example', 'first trialshop.example', 'monthly cshop2.example'])
round = await runContentReadings()
assert.deepEqual([round.due, round.started], [{ first: 0, weekly: 0, monthly: 0 }, []], 'then there is nothing left to do')
// Two servers doing the same round read each website once.
ahead += 8 * DAY
world.calls.length = 0
world.aiSlow = 10
const [one, two] = await quiet(() => Promise.all([runContentReadings(), runContentReadings()]))
assert.equal(one.started.length + two.started.length, 8, 'every paid website is due its weekly run, once')
assert.equal(keywordCalls().length, 16)
assert.equal(reading('t-1').mode, 'first', 'the trial is not refreshed')
// An account on a plan sold before the modules is passed over after its plan is read.
world.tables.subscriptions = world.tables.subscriptions.filter(s => s.user_id === 'old')
world.asked.length = 0
round = await runContentReadings()
assert.deepEqual([round.accounts, round.sites, world.asked], [0, 0, ['subscriptions']])
console.log('✓ the hourly round: first readings, then monthly, then weekly, a few at a time; a trial run does nothing')

// ---------- The timed job ----------
const crons = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).crons
const mine = crons.filter(c => c.path === '/api/cron/content-read')
assert.equal(mine.length, 1)
assert.match(mine[0].schedule, /^\d+ \* \* \* \*$/, 'every hour')
const minute = Number(mine[0].schedule.split(' ')[0])
const taken = (schedule) => {
  const [m, h] = schedule.split(' ')
  if (h !== '*' || m === '*') return [] // once a day, or every minute: no hourly job can keep clear of those
  return m.startsWith('*/') ? Array.from({ length: 60 }, (_, i) => i).filter(i => i % Number(m.slice(2)) === 0) : [Number(m)]
}
assert.equal(crons.filter(c => c !== mine[0]).some(c => taken(c.schedule).includes(minute)), false, 'on a minute no other timed job starts on')
assert.match(readFileSync(join(root, 'server/api/cron/[task].get.ts'), 'utf8'), /'content-read': 'content:read'/)
const ran = []
globalThis.defineTask = task => task
globalThis.__ran = ran
const taskCode = readFileSync(join(root, 'server/tasks/content/read.ts'), 'utf8')
  .replace(/^import .*$/m, 'const runContentReadings = options => { globalThis.__ran.push(options); return { dryRun: !!options.dryRun, accounts: 0, sites: 0, due: { first: 0, weekly: 0, monthly: 0 }, started: [], done: 0, failed: 0, cost: 0 } }')
const task = async (dev) => {
  const out = join(dir, `task-${dev}.mjs`)
  await build({ stdin: { contents: taskCode, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', define: { 'import.meta.dev': String(dev) } })
  return (await import(pathToFileURL(out).href)).default
}
const liveTask = await task(false)
const devTask = await task(true)
assert.equal(liveTask.meta.name, 'content:read')
await liveTask.run({ payload: {} })
assert.deepEqual(ran, [{ dryRun: false }], 'the live timer hands over nothing, and that is a real round')
ran.length = 0
// On a developer's computer the database and the AI account are the live ones: nothing runs unless it is asked for.
assert.ok((await devTask.run({ payload: {} })).result.skipped)
assert.equal(ran.length, 0)
assert.equal((await devTask.run({ payload: { dryRun: 'true' } })).result.dryRun, true)
assert.deepEqual(ran, [{ dryRun: true }])
await liveTask.run({ payload: { dryRun: true } })
assert.deepEqual(ran.at(-1), { dryRun: true })
// The table is written down, and not put into the database by this work.
const migration = readFileSync(join(root, 'supabase/migrations/20270210000100_content_readings.sql'), 'utf8')
assert.match(migration, /create table public\.content_readings/)
assert.match(migration, /alter table public\.content_readings enable row level security/)
assert.doesNotMatch(migration, /create policy/, 'server-only: nobody but the server reads it')
for (const column of Object.keys(readRow('x', 'y', 1))) assert.match(migration, new RegExp(`\\n  ${column}\\s`), `the table has the column ${column}`)
console.log('✓ the job: every hour on the live website, a trial run on request, and quiet on a developer\'s computer')

Date.now = realNow
console.log('content reading ok')
