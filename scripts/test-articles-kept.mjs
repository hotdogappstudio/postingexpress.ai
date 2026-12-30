// Every article already written stays readable and copyable after AI Content is removed (decided by the owner on
// 29 December 2026: "Keep every written article readable and copyable after removal"). The same on a website AI
// Content does not work on. Only an account sold in separate plans can be in that state.
//
// What is held here:
// - the reading routes (the list, one article, the month, the balance) answer without AI Content, and the plan is
//   not even looked at for the list and the article;
// - every writing, AI and publishing route refuses, with the sentence of the lock card, and nothing is written,
//   started or spent; taking something away (unmarking, taking off the embed, deleting) is not refused;
// - an account on a plan sold before the separate plans, an account in its trial, an account with no plan and an
//   account whose plan has ended are answered as before;
// - the Content tab lists the articles under the lock card, the article page shows the article and its copy and
//   download buttons, and every control that writes, changes or publishes is hidden or switched off;
// - the sentences: no exclamation mark, "plan" and never "module", in all nine languages.
//
// Nothing real is touched and nothing is spent: the database is a stand-in kept in memory, and everything that
// would call AI, a blog or the allowance is a stand-in that only notes that it was called. No network.
//   node scripts/test-articles-kept.mjs
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const dir = mkdtempSync(join(tmpdir(), 'articles-kept-'))
// Line ends are made the same, so a file saved on Windows is read like any other.
const read = file => readFileSync(join(root, file), 'utf8').replace(/\r\n/g, '\n')
const test = async (name, run) => { await run(); console.log(`✓ ${name}`) }

// ---------- Loading the code ----------
// What the article service does not need to do for real is swapped for a stand-in. Each one that would cost money
// or reach outside (AI, pictures, a blog, the allowance, a credit, a content reading) notes its name in `world.paid`.
const paid = name => `(...args) => { globalThis.__world.paid.push('${name}'); throw new Error('a paid job was started: ${name}') }`
const STAND_INS = {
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
    export const takeAction = ${paid('allowance')}
    export const tryTakeAction = ${paid('allowance')}
    export const giveBackAction = async () => {}
    export const requirePlanFor = async () => {}`,
  'connections.service': 'export const getConnection = async () => null\nexport const getLogin = async () => null',
  'credits.service': `export const creditBalances = async () => ({ article: 0, scan: 0 })\nexport const refundCredit = async () => {}\nexport const spendCredit = ${paid('credit')}`,
  'contentSetup.service': `
    export const AI_OFF_MESSAGE = 'AI is off.'
    export const accountSizes = async () => ({})
    export const contentSize = () => 'starter'
    export const setupForPlan = async () => null
    export const loadSetup = async () => null
    export const buildProfile = ${paid('brand-dna')}`,
  'scan/openrouter': 'export class AiUnavailableError extends Error {}',
  'content/reading': 'export const openReading = async () => { globalThis.__world.opened += 1; return { state: null } }',
  'content/readingStore': 'export const hasReading = async () => false\nexport const readingToUse = async () => null\nexport const siteReading = async () => null',
  'content/writer': `export const planTopics = ${paid('topics')}\nexport const writeArticleContent = ${paid('writing')}\nexport const writingLanguage = () => 'English'`,
  'content/html': 'export const sanitizeArticleHtml = html => html',
  'content/image': `export const generateImage = ${paid('picture')}\nexport const imageExtension = () => 'png'\nexport const newCoverIdea = ${paid('picture-idea')}`,
  'content/blog': 'export class BlogError extends Error {}\nexport const webLink = url => url',
  'content/cafe24': `export const publishCafe24 = ${paid('publish')}`,
  'content/shopify': `export const publishShopify = ${paid('publish')}`,
  'content/shopline': `export const publishShopline = ${paid('publish')}`,
  'content/wix': `export const publishWix = ${paid('publish')}`,
  'content/wordpress': `export const publishWordPress = ${paid('publish')}`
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

// ---------- The stand-in database ----------
let world
const asTime = v => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).getTime() : v)
const query = (table) => {
  if (!world.tables[table]) throw new Error(`a table this test does not expect: ${table}`)
  world.asked.push(table)
  const rowsOf = world.tables[table]
  const filters = []
  let patch = null
  let added = null
  let removing = false
  let sort = []
  let window = null
  let counting = false
  const run = () => {
    if (added) {
      for (const a of added) rowsOf.push({ ...a })
      world.writes.push({ table, what: 'insert', rows: added.length })
      return { data: added.map(a => ({ ...a })), error: null }
    }
    const hit = rowsOf.filter(r => filters.every(f => f(r)))
    if (removing) {
      world.tables[table] = rowsOf.filter(r => !hit.includes(r))
      world.writes.push({ table, what: 'delete', rows: hit.length })
      return { data: null, error: null }
    }
    if (patch) {
      for (const r of hit) Object.assign(r, patch)
      world.writes.push({ table, what: 'update', rows: hit.length })
      return { data: hit.map(r => ({ ...r })), error: null }
    }
    if (counting) return { data: null, count: hit.length, error: null }
    let found = hit.map(r => ({ ...r }))
    for (const { column, ascending } of [...sort].reverse()) {
      found.sort((a, b) => { const [x, y] = [asTime(a[column]), asTime(b[column])]; return (x < y ? -1 : x > y ? 1 : 0) * (ascending ? 1 : -1) })
    }
    if (window) found = found.slice(window[0], window[1])
    return { data: found, error: null }
  }
  const check = (column, ok) => { filters.push(r => ok(asTime(r[column]))); return q }
  const q = {
    select: (columns, options) => { if (options?.head) counting = true; return q },
    insert: (rows) => { added = [rows].flat(); return q },
    update: (p) => { patch = p; return q },
    delete: () => { removing = true; return q },
    eq: (c, v) => check(c, x => x === asTime(v)),
    neq: (c, v) => check(c, x => x !== asTime(v)),
    gte: (c, v) => check(c, x => x != null && x >= asTime(v)),
    lt: (c, v) => check(c, x => x != null && x < asTime(v)),
    in: (c, list) => check(c, x => list.includes(x)),
    is: (c, v) => { assert.equal(v, null); return check(c, x => x == null) },
    not: () => q,
    order: (column, options) => { sort.push({ column, ascending: options?.ascending !== false }); return q },
    limit: (n) => { window = [0, n]; return q },
    maybeSingle: async () => { const r = run(); return { data: r.data ? r.data[0] ?? null : null, error: r.error } },
    single: async () => { const r = run(); return r.data?.[0] ? { data: r.data[0], error: null } : { data: null, error: { message: 'no row' } } },
    then: (ok, fail) => Promise.resolve(run()).then(ok, fail)
  }
  return q
}
const storage = {
  from: () => ({
    getPublicUrl: path => ({ data: { publicUrl: `https://pictures.example/${path}` } }),
    remove: async (paths) => { world.removed.push(...paths); return { error: null } },
    upload: async () => { world.paid.push('upload'); return { error: { message: 'no uploads here' } } }
  })
}
const db = { from: query, storage, rpc: async () => ({ data: true, error: null }) }

// ---------- What the code finds around it ----------
// Every shared helper is in reach, as it is on the server, and so are the helpers a route uses.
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
  isUnlimitedAccount: async () => false,
  getCookie: () => undefined,
  logActivity: async (event, ws, action) => { world.log.push(action) },
  logSecurity: () => {},
  loggedFetch: async (name) => { world.paid.push(`fetch:${name}`); throw new Error('no network in this test') },
  safeFetch: async () => { world.paid.push('fetch'); throw new Error('no network in this test') },
  // A route: the person the request was let in as, and what they sent.
  defineEventHandler: handler => handler,
  requireMember: async (event, permission) => { world.permissions.push(permission ?? null); return event.context.workspace },
  validateQuery: event => event.query,
  validateBody: async event => event.body,
  getRouterParam: event => event.id,
  readMultipartFormData: async event => event.parts,
  setResponseHeader: () => {},
  setResponseStatus: () => {},
  rateLimit: () => {},
  accountLimit: async () => {}
})
Object.assign(globalThis, await load("export * from './server/utils/usage.ts'", 'server-usage'))
Object.assign(globalThis, await load("export * from './server/utils/phrases.ts'", 'server-phrases'))
const { standingOf } = await load("export * from './server/utils/standing.ts'", 'server-standing')

// Every route under server/api/articles, loaded as the server runs it.
const ROUTES = {
  list: 'all.get', article: '[id].get', month: 'index.get', usage: 'usage.get', room: 'room.get',
  create: 'index.post', fromKeywords: 'from-keywords.post', plan: 'plan.post', share: 'share.put', suggest: 'suggest.post',
  save: '[id].patch', remove: '[id].delete', topic: '[id]/topic.patch', move: '[id]/move.post', posted: '[id]/posted.post',
  cover: '[id]/cover.post', embed: '[id]/embed.post', picture: '[id]/image.post', upload: '[id]/upload.post', write: '[id]/write.post', publish: '[id]/publish.post'
}
const routeFiles = []
const walk = (folder) => {
  for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
    if (entry.isDirectory()) walk(`${folder}/${entry.name}`)
    else routeFiles.push(`${folder}/${entry.name}`.replace('server/api/articles/', '').replace(/\.ts$/, ''))
  }
}
walk('server/api/articles')
assert.deepEqual([...routeFiles].sort(), Object.values(ROUTES).sort(), 'every route under server/api/articles is checked here: a new one is given its place below')
const routes = await load(
  Object.entries(ROUTES).map(([name, file]) => `export { default as ${name} } from './server/api/articles/${file}.ts'`).join('\n'),
  'routes', Object.keys(STAND_INS)
)

// ---------- The accounts ----------
const DAY = 86400_000
const FAR = '2099-01-01T00:00:00.000Z'
const day = n => new Date(Date.now() + n * DAY).toISOString().slice(0, 10)
const sub = (user_id, more) => ({ user_id, plan: 'growth', status: 'active', current_period_end: FAR, grace_until: null, billing_model: 'plan', scan_size: null, content_size: null, social_held: false, trial_articles_used: 0, trial_ideas_used: 0, ...more })
const modules = (content, scan) => ({ billing_model: 'modules', plan: content ?? scan, content_size: content, scan_size: scan, social_held: false })
const site = (id, user_id, domain, n) => ({ id, user_id, domain, created_at: `2026-01-0${n}T00:00:00.000Z`, scan_covered: true, content_covered: true, autopilot: true, article_schedule: null, articles_per_month: null, embed_token: null })
const article = (user_id, site_id, domain, status, more = {}) => {
  const written = status !== 'planned'
  return {
    id: randomUUID(), user_id, site_id, sites: { domain }, planned_for: day(10), topic: `A topic for ${domain}`, keyword: 'carrier', language: 'English', tone: 'friendly',
    source: 'manual', reason: null, status, title: written ? `An article of ${domain}` : null, meta_description: written ? 'What the article is about.' : null, slug: written ? 'an-article' : null,
    html: written ? '<h2>Heading</h2><p>The whole text of the article.</p>' : null,
    image_path: written ? `${site_id}/cover-1.png` : null, image_alt: written ? 'A carrier' : null, image_options: written ? [`${site_id}/cover-1.png`, `${site_id}/cover-2.png`] : [],
    image_prompt: null, image_ideas: null, image_uploads: null, error: null, cost_usd: 0, published_url: null, published_at: status === 'published' ? '2026-03-01T00:00:00.000Z' : null,
    writing_started_at: null, updated_at: '2026-03-01T00:00:00.000Z', created_at: '2026-02-01T00:00:00.000Z', keywords: ['carrier'], seo_score: null, embed_published_at: null,
    paid_with: 'credit', writes: written ? 1 : 0, write_period: null, ...more
  }
}
/** Each website gets an article that is written, one that was pasted by hand and is in the embed, and one that was only planned. */
const ACCOUNTS = {
  'scan-only': { row: sub('scan-only', modules(null, 'growth')), sites: ['kept.example'] },
  // AI Content at the smallest size works on one website: the older one. SEO & GEO Scan works on both.
  'two-sites': { row: sub('two-sites', modules('starter', 'growth')), sites: ['first.example', 'second.example'] },
  'old': { row: sub('old'), sites: ['old.example'] },
  'old-trial': { row: sub('old-trial', { plan: 'starter', status: 'trialing' }), sites: ['oldtrial.example'] },
  'new-trial': { row: sub('new-trial', { ...modules('starter', 'starter'), status: 'trialing' }), sites: ['newtrial.example'] },
  'none': { row: null, sites: ['none.example'] },
  'ended': { row: sub('ended', { ...modules(null, 'growth'), current_period_end: new Date(Date.now() - 3 * DAY).toISOString() }), sites: ['ended.example'] }
}
const fresh = () => {
  world = {
    tables: { subscriptions: [], sites: [], account_members: [], articles: [], scans: [] },
    asked: [], writes: [], removed: [], paid: [], jobs: [], log: [], permissions: [], opened: 0,
    account: (id) => {
      const s = standingOf(world.tables.subscriptions.find(r => r.user_id === id))
      return { modules: { scan: s.scan, content: s.content, social: s.social }, status: s.status, access: s.access }
    }
  }
  globalThis.__world = world
  for (const [id, account] of Object.entries(ACCOUNTS)) {
    if (account.row) world.tables.subscriptions.push({ ...account.row })
    account.sites.forEach((domain, i) => {
      const siteId = `${id}-${i + 1}`
      world.tables.sites.push(site(siteId, id, domain, i + 1))
      world.tables.articles.push(
        article(id, siteId, domain, 'draft'),
        article(id, siteId, domain, 'published', { embed_published_at: '2026-03-02T00:00:00.000Z' }),
        article(id, siteId, domain, 'planned')
      )
    })
  }
  // A person of the team. The smallest size of AI Content has one seat, the owner's: this person has none.
  world.tables.account_members.push(
    { id: 'm-owner', account_id: 'two-sites', user_id: 'u-two-sites', role: 'owner', status: 'active', created_at: '2026-01-01T00:00:00.000Z', use_scan: true, use_content: true, use_social: true },
    { id: 'm-editor', account_id: 'two-sites', user_id: 'u-editor', role: 'editor', status: 'active', created_at: '2026-01-02T00:00:00.000Z', use_scan: true, use_content: true, use_social: true }
  )
}
const owner = accountId => ({ accountId, userId: `u-${accountId}`, isOwner: true, role: 'owner', user: { id: `u-${accountId}`, email: `${accountId}@example.com` } })
const editor = { accountId: 'two-sites', userId: 'u-editor', isOwner: false, role: 'editor', user: { id: 'u-editor', email: 'editor@example.com' } }
const call = (name, ws, input = {}) => routes[name]({ path: '/api/articles', context: { workspace: ws }, waitUntil: job => world.jobs.push(job), ...input })
const of = (domain, status) => world.tables.articles.find(a => a.sites.domain === domain && a.status === status)
const refusal = async (promise) => {
  const err = await promise.then(() => null, e => e)
  assert.ok(err, 'expected a refusal')
  return err
}
const quiet = async (job) => {
  const { error, warn, info } = console
  console.error = console.warn = console.info = () => {}
  try { return await job() } finally { Object.assign(console, { error, warn, info }) }
}
const written = () => world.writes.filter(w => w.rows > 0)

/** Every request that writes, changes, publishes or plans, as the pages send it, for one website of an account. */
const changes = (ws, domain) => {
  const draft = of(domain, 'draft')
  const planned = of(domain, 'planned')
  const schedule = { kind: 'weekly', days: [1] }
  return {
    create: () => call('create', ws, { body: { domain, topic: 'A new topic', plannedFor: day(20), language: 'English', tone: 'friendly', writeNow: true } }),
    fromKeywords: () => call('fromKeywords', ws, { body: { domain, keywords: ['carrier'], schedule, remember: false } }),
    plan: () => call('plan', ws, { body: { domain, keywords: [] } }),
    share: () => call('share', ws, { body: { domain, articles: 2, schedule } }),
    suggest: () => call('suggest', ws, { body: { domain, keywords: [] } }),
    room: () => call('room', ws, { query: { domain } }),
    save: () => call('save', ws, { id: draft.id, body: { title: 'Changed', metaDescription: 'Changed.', html: '<p>Changed.</p>', plannedFor: draft.planned_for } }),
    topic: () => call('topic', ws, { id: planned.id, body: { topic: 'Another topic', keyword: 'sling' } }),
    move: () => call('move', ws, { id: planned.id, body: { plannedFor: day(12) } }),
    posted: () => call('posted', ws, { id: draft.id, body: { posted: true } }),
    cover: () => call('cover', ws, { id: draft.id, body: { index: 1 } }),
    embed: () => call('embed', ws, { id: draft.id, body: { enabled: true } }),
    picture: () => call('picture', ws, { id: draft.id }),
    upload: () => call('upload', ws, { id: draft.id, parts: [{ name: 'file', data: Buffer.from('not a picture') }] }),
    write: () => call('write', ws, { id: planned.id }),
    publish: () => call('publish', ws, { id: draft.id })
  }
}
const CHANGES = ['create', 'fromKeywords', 'plan', 'share', 'suggest', 'room', 'save', 'topic', 'move', 'posted', 'cover', 'embed', 'picture', 'upload', 'write', 'publish']
const NOT_HELD = 'AI Content is not part of your plan. Add it in Plan & billing.'

// =====================================================================================================================
// The server
// =====================================================================================================================

await test('without AI Content the list, the article and its pictures are answered, and the plan is not even looked at', async () => {
  fresh()
  const ws = owner('scan-only')
  assert.deepEqual(world.account('scan-only').modules, { scan: 'growth', content: null, social: null }, 'SEO & GEO Scan alone')
  const { articles } = await call('list', ws, { query: { domain: 'kept.example' } })
  assert.equal(articles.length, 3)
  assert.deepEqual(articles.map(a => a.status).sort(), ['draft', 'planned', 'published'])
  for (const a of articles) assert.deepEqual([a.domain, a.plannedFor, typeof a.topic], ['kept.example', day(10), 'string'], 'which website, the date, what it is about')
  const draft = articles.find(a => a.status === 'draft')
  assert.deepEqual([draft.title, draft.imageUrl], ['An article of kept.example', 'https://pictures.example/scan-only-1/cover-1.png'], 'the title and the cover picture')

  const one = await call('article', ws, { id: draft.id })
  assert.equal(one.html, '<h2>Heading</h2><p>The whole text of the article.</p>', 'all of the text')
  assert.deepEqual([one.title, one.metaDescription, one.slug, one.imageAlt, one.keywords], ['An article of kept.example', 'What the article is about.', 'an-article', 'A carrier', ['carrier']])
  assert.deepEqual(one.imageOptions, ['https://pictures.example/scan-only-1/cover-1.png', 'https://pictures.example/scan-only-1/cover-2.png'], 'every picture made for it, at a public address')
  assert.deepEqual([...new Set(world.asked)], ['articles'], 'the articles are read and nothing else: not the plan, not the team')
  assert.deepEqual(world.permissions, [null, null], 'open to every person of the account, as before: no other right is asked for')

  // The month and the balance answer too. They say that nothing can be written, and why, and start nothing.
  const month = await call('month', ws, { query: { domain: 'kept.example', month: day(10).slice(0, 7) } })
  assert.deepEqual([month.canWrite, month.reason, month.articles.length], [false, NOT_HELD, 3])
  const usage = await call('usage', ws)
  assert.equal(usage.paid, false)
  assert.deepEqual([written(), world.paid, world.jobs], [[], [], []], 'reading writes nothing and starts nothing')
})

await test('without AI Content every request that writes, changes, publishes or plans is refused with the sentence of the lock card', async () => {
  fresh()
  const ws = owner('scan-only')
  const before = JSON.stringify(world.tables.articles)
  const requests = changes(ws, 'kept.example')
  assert.deepEqual(Object.keys(requests), CHANGES)
  for (const name of CHANGES) {
    const err = await refusal(quiet(requests[name]))
    assert.deepEqual([name, err.statusCode, err.message], [name, 402, NOT_HELD])
    assert.deepEqual(err.data.say, { english: '{module} is not part of your plan. Add it in Plan & billing.', values: { module: 'AI Content' } }, 'put in the reader\'s language on its way out')
  }
  assert.equal(JSON.stringify(world.tables.articles), before, 'no article was changed')
  assert.deepEqual([written(), world.paid, world.jobs, world.removed], [[], [], [], []], 'nothing written, nothing paid for, no job started')
  assert.deepEqual(world.permissions, CHANGES.map(name => (name === 'room' ? null : 'content.publish')), 'and each of them asks for the right to publish first (only reading the room of the months does not)')
})

await test('taking something away is never refused: unmarking, taking off the embed, deleting', async () => {
  fresh()
  const ws = owner('scan-only')
  const pasted = of('kept.example', 'published')
  const off = await call('embed', ws, { id: pasted.id, body: { enabled: false } })
  assert.equal(off.embedPublishedAt, null)
  const unmarked = await call('posted', ws, { id: pasted.id, body: { posted: false } })
  assert.equal(unmarked.status, 'draft')
  assert.equal(await call('remove', ws, { id: pasted.id }), null)
  assert.equal(world.tables.articles.some(a => a.id === pasted.id), false)
  assert.deepEqual(world.paid, [])
})

await test('AI Content is held and does not work on this website: read as before, and every change is refused by the website\'s name', async () => {
  fresh()
  const ws = owner('two-sites')
  const NOT_HERE = 'AI Content does not work on second.example in your plan. Choose the websites it works on in Plan & billing, or move up a size.'
  const { articles } = await call('list', ws, { query: { domain: 'second.example' } })
  assert.equal(articles.length, 3)
  const one = await call('article', ws, { id: of('second.example', 'draft').id })
  assert.equal(one.html, '<h2>Heading</h2><p>The whole text of the article.</p>')
  assert.deepEqual([...new Set(world.asked)], ['articles'])

  const before = JSON.stringify(world.tables.articles)
  const requests = changes(ws, 'second.example')
  for (const name of CHANGES) {
    const err = await refusal(quiet(requests[name]))
    assert.deepEqual([name, err.statusCode, err.message], [name, 403, NOT_HERE])
  }
  assert.equal(JSON.stringify(world.tables.articles), before)
  assert.deepEqual([written(), world.paid, world.jobs], [[], [], []])

  // On the website the plan works on, the same account changes its articles as before.
  const first = changes(ws, 'first.example')
  assert.equal((await first.save()).title, 'Changed')
  assert.equal((await first.topic()).topic, 'Another topic')
  assert.equal((await first.move()).plannedFor, day(12))
  assert.equal((await first.cover()).imageUrl, 'https://pictures.example/two-sites-1/cover-2.png')
  assert.ok((await first.embed()).embedPublishedAt)
  assert.equal((await first.posted()).status, 'published')
})

await test('a person with no seat in AI Content changes nothing; who may read is as it was', async () => {
  fresh()
  const requests = changes(editor, 'first.example')
  for (const name of CHANGES) {
    const err = await refusal(quiet(requests[name]))
    assert.deepEqual([name, err.statusCode, err.message], [name, 403, 'You do not have a seat for AI Content. Ask the account owner to give you a seat.'])
  }
  assert.deepEqual([written(), world.paid, world.jobs], [[], [], []])
  // The reading routes ask for no right and no seat, today as before. (The pages show this person the lock card.)
  assert.equal((await call('list', editor, { query: { domain: 'first.example' } })).articles.length, 3)
})

await test('an old plan, a trial, no plan at all and a plan that has ended are answered as before', async () => {
  fresh()
  assert.deepEqual(['old', 'old-trial', 'new-trial', 'none', 'ended'].map(id => world.account(id).access), ['full', 'full', 'full', 'free', 'expired'])
  assert.deepEqual(['old-trial', 'new-trial'].map(id => world.account(id).status), ['trialing', 'trialing'])
  // The five requests that had no check of the plan before still have none for these accounts.
  for (const id of ['old', 'old-trial', 'new-trial', 'none', 'ended']) {
    const domain = ACCOUNTS[id].sites[0]
    const requests = changes(owner(id), domain)
    assert.equal((await requests.save()).title, 'Changed', id)
    assert.equal((await requests.topic()).topic, 'Another topic', id)
    assert.equal((await requests.move()).plannedFor, day(12), id)
    assert.equal((await requests.cover()).imageUrl, `https://pictures.example/${id}-1/cover-2.png`, id)
    assert.ok((await requests.embed()).embedPublishedAt, id)
    assert.equal((await requests.posted()).status, 'published', id)
    assert.equal((await call('list', owner(id), { query: { domain } })).articles.length, 3, id)
  }
  assert.ok(!world.asked.includes('account_members'), 'the team is never read for them')
  assert.deepEqual(world.paid, [])
  // The requests that were always checked answer an account without a plan in the words they always used.
  for (const id of ['none', 'ended']) {
    const err = await refusal(quiet(changes(owner(id), ACCOUNTS[id].sites[0]).write))
    assert.deepEqual([err.statusCode, err.message], [402, 'Choose a plan to get articles written for you every month.'], id)
  }
  // An old plan's month says it can write, and a trial's too.
  for (const id of ['old', 'old-trial', 'new-trial']) {
    const month = await call('month', owner(id), { query: { domain: ACCOUNTS[id].sites[0], month: day(10).slice(0, 7) } })
    assert.deepEqual([month.canWrite, month.reason], [true, null], id)
  }
})

await test('the service: reading has no check of the plan, every change has one', () => {
  const service = read('server/services/articles.service.ts')
  const body = (name) => {
    const start = service.indexOf(`export async function ${name}(`)
    assert.ok(start >= 0, name)
    return service.slice(start, service.indexOf('\n}\n', start))
  }
  const GATE = /require(?:Paid|Writer|Cover|ArticleChange|PlanUse)\(|moduleNotHeld\(/
  for (const name of ['getArticle', 'listAllArticles']) assert.doesNotMatch(body(name), GATE, `${name} only reads`)
  for (const name of ['updateArticle', 'updateTopic', 'moveArticle', 'chooseCover']) {
    assert.match(body(name), /const row = await loadOwned\([^\n]+\n  await requireArticleChange\(event, ws\.accountId, row\.site_id\)\n/, `${name}: checked as soon as the article is known, before anything else`)
  }
  assert.match(body('setPostedByHand'), /if \(posted\) await requireArticleChange\(event, ws\.accountId, row\.site_id\)/)
  assert.match(read('server/api/articles/[id]/embed.post.ts'), /if \(enabled\) await requireArticleChangeOf\(event, ws, id\.data\)\n  await setEmbedPublish\(event, ws, id\.data, enabled\)/)
  for (const name of ['saveArticleShare', 'getArticleRoom', 'planNow', 'addFromKeywords']) assert.match(body(name), /await requirePaid\(db, ws\.accountId, \{ event, siteId: site\.id \}\)/, name)
  for (const name of ['createArticle', 'suggestTopics', 'uploadCover', 'regenerateCover', 'startWriting', 'publishNow']) assert.match(body(name), /await requireWriter\(db, /, name)
  // The check itself: only an account sold in separate plans, and only one that has a running plan or trial.
  assert.match(body('requireArticleChange'), /const plan = await loadPlan\(useAdminSupabase\(event\), accountId\)\n  if \(!plan\.modules\) return\n  if \(plan\.missing\) throw moduleNotHeld\('content'\)\n  await requirePlanUse\(event, accountId, 'content', \{ id: siteId \}\)/)
})

// =====================================================================================================================
// The pages
// =====================================================================================================================

const rules = await load("export { moduleLockWhy } from './shared/utils/moduleTabs.ts'\nexport { entitlementsOf } from './shared/utils/entitlements.ts'", 'rules')
/** What the two pages work out: `kept` (the articles to read and copy), `shut` (the lock card alone), or neither. */
const pageState = (row, seats = { scan: true, content: true, social: true }, cover = { scan: true, content: true }) => {
  const { scan, content, social } = rules.entitlementsOf(row)
  const why = rules.moduleLockWhy('content', { scan, content, social }, seats, cover)
  return why === null ? 'open' : why === 'seat' ? 'shut' : 'kept'
}
/** The element that starts with `marker`, to its own closing tag. */
const block = (template, marker) => {
  const start = template.indexOf(marker)
  assert.ok(start >= 0, `not found: ${marker}`)
  const name = /^<([\w-]+)/.exec(marker)[1]
  const tags = new RegExp(`<(/?)${name}\\b(?:"[^"]*"|'[^']*'|[^'">])*?(/?)>`, 'g')
  tags.lastIndex = start
  let depth = 0
  for (let m = tags.exec(template); m; m = tags.exec(template)) {
    if (m[2]) continue
    depth += m[1] ? -1 : 1
    if (!depth) return { start, end: m.index + m[0].length, text: template.slice(start, m.index + m[0].length) }
  }
  assert.fail(`no end of: ${marker}`)
}
/** The opening tag an attribute sits in. */
const tagAround = (template, index) => {
  const start = template.lastIndexOf('<', index)
  const end = /^<[\w-]+(?:"[^"]*"|'[^']*'|[^'">])*>/.exec(template.slice(start))
  assert.ok(end, 'a tag')
  return end[0]
}
const templateOf = page => page.slice(page.indexOf('\n<template>'))
const scriptOf = page => page.slice(0, page.indexOf('\n<template>'))

await test('who sees the articles to read and copy: an account without AI Content, and a website it does not work on; nobody else', () => {
  assert.equal(pageState(ACCOUNTS['scan-only'].row), 'kept')
  assert.equal(pageState(ACCOUNTS['two-sites'].row, undefined, { scan: true, content: false }), 'kept', 'the website AI Content does not work on')
  assert.equal(pageState(ACCOUNTS['two-sites'].row), 'open', 'the website it works on')
  assert.equal(pageState(ACCOUNTS['two-sites'].row, { scan: true, content: false, social: false }), 'shut', 'no seat: the lock card alone, as before')
  // An old plan and a trial see the page they always saw. Whatever is marked on their websites and people, they are
  // told "every plan, every website, every seat" (getMe), which is what the pages read.
  for (const plan of ['starter', 'growth', 'agency']) {
    assert.equal(pageState({ plan }), 'open', plan)
    assert.equal(pageState({ plan, status: 'trialing' }), 'open', `${plan} in its trial`)
  }
  const me = read('server/services/account.service.ts')
  assert.match(me, /const cover = account\.billingModel === 'modules' \? await coverView\(event, ws\) : null/)
  assert.match(me, /cover: cover\?\.sites\.get\(s\.id\) \?\? \{ scan: true, content: true \}/)
  assert.match(me, /seats: cover\?\.seats \?\? \{ scan: true, content: true, social: true \}/)
  assert.equal(pageState(ACCOUNTS['new-trial'].row), 'open', 'a trial of the separate plans that holds AI Content')
  // Both pages work it out the same way, from what the lock card itself reads.
  const KEPT = 'const kept = computed(() => !!lock.value && planCover.whyNot(\'content\') !== \'seat\')'
  for (const file of ['app/pages/app/content/index.vue', 'app/pages/app/content/[id].vue']) {
    const script = scriptOf(read(file))
    assert.ok(script.includes('const lock = useTabLock(\'content\')'), file)
    assert.ok(script.includes(KEPT), file)
  }
  // An account with no plan, or whose plan has ended, never reaches these pages: only Plan & billing opens.
  const guard = read('app/middleware/auth.ts')
  assert.match(guard, /expired/)
  assert.match(guard, /\/app\/billing/)
})

await test('the Content tab: the lock card and its offer stay, the articles are listed under it, and nothing else is asked for', () => {
  const page = read('app/pages/app/content/index.vue')
  const template = templateOf(page)
  const locked = block(template, '<div v-if="lock">')
  assert.equal(locked.text.replace(/\s+/g, ' '), '<div v-if="lock"> <DashModuleLocked v-if="lock" :module="lock" hub="content" /> <DashArticlesKept v-if="kept && selected" class="mt-6" :domain="selected" /> </div>')
  assert.equal(template.slice(locked.end).trimStart().startsWith('<div v-else>'), true, 'everything the page showed before is in the other branch, untouched by the lock')
  assert.equal(template.match(/DashArticlesKept/g).length, 1)
  // The month (which can start a content reading) and the Brand DNA setup are still not asked for while locked.
  const script = scriptOf(page)
  assert.match(script, /selected\.value && !lock\.value \? request<ArticleMonth>\('\/api\/articles'/)
  assert.match(script, /useSiteScan\(\{ off: !!lock\.value \}\)/)

  const list = read('app/components/dash/ArticlesKept.vue')
  assert.equal(list.match(/request<[^>]*>>?\('([^']+)'/g)?.length, 1)
  assert.match(list, /request<\{ articles: Article\[\] \}>\('\/api\/articles\/all', \{ query: \{ domain: props\.domain \} \}\)/, 'the list, and only the list')
  assert.doesNotMatch(list, /\$fetch|method:|useFetch\(/, 'it sends nothing')
  const rows = templateOf(list)
  assert.deepEqual([...rows.matchAll(/@[\w.]+="([^"]*)"/g)].map(m => m[1]), ['expanded = true'], 'the only button shows the rest of the list')
  assert.equal(rows.match(/:to="`\/app\/content\/\$\{a\.id\}`"/g).length, 3, 'the picture, the title and the button open the article')
  assert.match(rows, /\{\{ a\.title \|\| a\.topic \}\}/, 'the title')
  assert.match(rows, /\{\{ stateOf\(a\)\.label \}\}/, 'the state')
  assert.match(rows, /\{\{ dateLabel\(a\.plannedFor\) \}\}/, 'the date')
  assert.match(rows, /\{\{ a\.domain \}\}/, 'which website')
  assert.match(list, /toLocaleDateString\(uiTag\(\), /, 'the date in the reader\'s language')
  assert.match(rows, /<DashCard v-else-if="all\.length" id="articles"/, 'a website without articles shows the lock card alone, as before')
  assert.match(rows, /<DashArticlesKeptNote \/>/)
  // Not loading is a failure (red); nothing else here is.
  assert.match(rows, /<p v-if="!data && status === 'error'" role="alert" class="text-sm font-semibold text-rose-600">\{\{ tx\('We could not load your articles\. Please refresh the page\.'\) \}\}<\/p>/)
  assert.equal(list.match(/rose-/g).length, 1)

  const note = read('app/components/dash/ArticlesKeptNote.vue')
  assert.match(note, /border-amber-200 bg-amber-50 [^"]*text-amber-900/, 'a heads-up: amber')
  assert.doesNotMatch(note, /rose-|role="alert"/, 'never red: it is not a failure')
  assert.match(note, /<DashModuleOffer v-if="offer" module="content"/, 'the offer of the lock card')
  assert.match(note, /const onSite = computed\(\(\) => planCover\.whyNot\('content'\) === 'site'\)/)
  // The offer itself is as it was.
  assert.match(read('app/components/dash/ModuleOffer.vue'), /:to="`\/app\/billing\?add=\$\{module\}`"[^>]*>\{\{ tx\('Add \{module\}', \{ module: name \}\) \}\}/)
})

await test('the article page: the article and its copy and download buttons; every control that writes, changes or publishes is hidden or switched off', () => {
  const page = read('app/pages/app/content/[id].vue')
  const script = scriptOf(page)
  const template = templateOf(page)

  // ---- What is asked of the server ----
  assert.match(script, /const shut = computed\(\(\) => !!lock\.value && !kept\.value\)/)
  assert.match(script, /async function load\(quiet = false\) \{\n  if \(shut\.value\) return\n/, 'the article is asked for unless the page is shut')
  assert.match(script, /const a = await \$fetch<Article>\(`\/api\/articles\/\$\{current\}`\)/)
  const monthAsked = script.indexOf('$fetch<ArticleMonth>(\'/api/articles\'')
  const followed = script.lastIndexOf('follow(domain)', monthAsked)
  assert.ok(followed > 0 && monthAsked > followed)
  assert.match(script.slice(followed, monthAsked), /\n  if \(lock\.value\) return\n/, 'the month, the blog connection and the credits are not asked for without the plan')
  assert.match(script, /useFetch<\{ available: boolean \}>\('\/api\/social\/available', \{[^\n]*immediate: !lock\.value \}\)/)

  // ---- The plan as well as the role ----
  assert.match(script, /const canEdit = computed\(\(\) => can\('content\.publish'\) && !lock\.value\)/)
  assert.match(script, /const canMakeImage = computed\(\(\) => canEdit\.value && /)
  assert.match(script, /const canSwitchPosted = computed\(\(\) => canEdit\.value && /)
  assert.match(script, /const canGenerate = computed\(\(\) => canMakeImage\.value && /)

  // ---- The lock card alone for a person with no seat; the article for everyone else ----
  const shutBlock = block(template, '<div v-if="shut">')
  assert.equal(shutBlock.text.replace(/\s+/g, ' '), '<div v-if="shut"> <DashModuleLocked v-if="lock" :module="lock" hub="content" /> </div>')
  assert.equal(template.slice(shutBlock.end).trimStart().startsWith('<div v-else>'), true)
  assert.match(template, /<DashArticlesKeptNote v-if="kept" offer :jump="hasText \? 'export' : undefined" class="mb-4" \/>/, 'where the customer stands, with the offer to add AI Content')

  // ---- Every control of the page ----
  // What only reads: the score's groups, and copying and downloading. (The Preview and Edit tabs are checked below.)
  const READS = ['openGroup = openGroup === g.id ? \'\' : g.id', 'copy(\'md\')', 'copy(\'html\')', 'download(\'md\')', 'download(\'html\')']
  // Parts of the page that are only there with the right and the plan (canEdit), or only with the plan (!kept).
  const regions = {
    bar: block(template, '<div v-if="article && canEdit"'),
    topic: block(template, '<template v-if="(article.status === \'planned\' || article.status === \'failed\') && canEdit">'),
    tabs: block(template, '<div v-if="!kept" class="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="tablist">'),
    keyword: block(template, '<form v-if="canEdit"'),
    pictures: block(template, '<div v-if="canEdit" class="mt-3 grid grid-cols-2 gap-2">'),
    publishing: block(template, '<section v-if="!kept" class="rounded-3xl border border-border bg-white p-5 shadow-soft">')
  }
  assert.match(regions.publishing.text, /tx\('Publishing'\)/)
  const inside = (index, ...names) => names.some(n => index >= regions[n].start && index < regions[n].end)
  const own = (index, guard) => tagAround(template, index).includes(guard)
  // Taking something away needs the role and never the plan (decided by the owner on 29 December 2026): without AI
  // Content an article can be deleted, and taken off the embed. Both are only there for who may publish.
  assert.match(script, /const canTakeAway = computed\(\(\) => kept\.value && can\('content\.publish'\)\)/)
  const takeAway = block(template, '<section v-if="canTakeAway && article.embedPublishedAt"')
  const GUARDS = {
    'save': i => inside(i, 'bar'),
    'write': i => inside(i, 'bar'),
    'publish': i => inside(i, 'bar'),
    'remove': i => inside(i, 'bar') || own(i, 'v-else-if="article && canTakeAway && !working"'),
    'takeOffEmbed': i => i >= takeAway.start && i < takeAway.end,
    'sub.subscribe()': i => inside(i, 'bar', 'pictures'),
    'saveTopic': i => inside(i, 'topic'),
    'tab = \'preview\'': i => inside(i, 'tabs'),
    'tab = \'edit\'': i => inside(i, 'tabs'),
    'addKeyword': i => inside(i, 'keyword'),
    'removeKeyword(k)': i => own(i, 'v-if="canEdit"'),
    'makeMain(k)': i => own(i, ':disabled="!canEdit || '),
    'chooseCover(i)': i => own(i, ':disabled="!canEdit || '),
    'regenerate': i => inside(i, 'pictures'),
    'fileInput?.click()': i => inside(i, 'pictures'),
    'onFile': i => inside(i, 'pictures'),
    'togglePosted': i => inside(i, 'publishing') && own(i, ':disabled="!canSwitchPosted || '),
    'toggleEmbed': i => inside(i, 'publishing') && own(i, ':disabled="!canEdit || ')
  }
  const handlers = [...template.matchAll(/@[\w.]+="([^"]*)"/g)]
  assert.equal(handlers.length, 25, 'every button, switch and file box of the page')
  assert.equal(handlers.filter(m => m[1] === 'remove').length, 2, 'Delete: once with the plan, once without it')
  // The embed without the plan: only off, asked first, and the customer is told what putting it back takes.
  const offEmbed = script.slice(script.indexOf('const takeOffEmbed = () => {'), script.indexOf('const statusLabel'))
  assert.match(offEmbed, /^const takeOffEmbed = \(\) => \{\n  if \(!article\.value\?\.embedPublishedAt\) return\n  if \(!window\.confirm\(tx\('Take this article off your embed and your RSS feed\? To show it there again you need \{module\}\.', \{ module: MODULES\.content\.name \}\)\)\) return\n  return toggleEmbed\(\)\n\}/)
  assert.doesNotMatch(takeAway.text, /toggleEmbed|role="switch"/, 'no switch that could be pressed to put an article on the embed')
  // Deleting without the plan: asked in words that fit, and back to the list (there is no calendar).
  assert.match(script, /const ask = kept\.value\n    \? tx\('Delete this article\? This cannot be undone\.'\)\n/)
  assert.match(script, /await navigateTo\(kept\.value \? '\/app\/content#articles' : '\/app\/content#calendar'\)/)
  for (const m of handlers) {
    if (READS.includes(m[1])) continue
    assert.ok(GUARDS[m[1]], `a control this test does not know: ${m[1]}. Without AI Content it must be hidden or switched off`)
    assert.ok(GUARDS[m[1]](m.index), `${m[1]} is hidden or switched off without AI Content`)
  }
  for (const name of Object.keys(GUARDS)) assert.ok(handlers.some(m => m[1] === name), `${name} is still on the page`)
  // Every box that can be typed in.
  const fields = [...template.matchAll(/v-model="([^"]*)"/g)]
  assert.equal(fields.length, 10)
  for (const m of fields) {
    assert.ok(own(m.index, ':disabled="!canEdit') || inside(m.index, 'topic', 'keyword'), `${m[1]} cannot be typed in without AI Content`)
  }
  assert.match(template, /<div v-if="tab === 'preview' \|\| kept" class="article-body[^>]* v-html="form\.html" \/>/, 'the text to read, never the editor')
  assert.match(template, /<h1 v-if="kept" [^>]*>\{\{ form\.title \}\}<\/h1>/, 'the title as text')
  // Links that lead to a paid or publishing action are in the bar.
  for (const link of ['/app/social', '"/app/apps"', '"/app/apps#blog"']) {
    const at = template.indexOf(link)
    assert.ok(at > 0 && inside(at, 'bar', 'publishing'), `${link} is not offered without AI Content`)
  }

  // ---- Reading and copying ----
  const exportBox = block(template, '<section id="export"')
  for (const name of READS.slice(1)) {
    const at = exportBox.text.indexOf(`@click="${name}"`)
    assert.ok(at > 0, `${name} is in the Export box`)
    assert.doesNotMatch(tagAround(exportBox.text, at), /v-if|disabled/, `${name} is open to everyone who can read the article`)
  }
  assert.ok(!inside(exportBox.start, ...Object.keys(regions)), 'the Export box does not need the plan')
  assert.equal(exportBox.text.match(/tx\('Copied'\)/g).length, 2)
  assert.equal(exportBox.text.match(/:class="kept && copied === '(?:md|html)' \? 'text-emerald-700' : ''"/g).length, 2, '"Copied" in green')
  const copy = script.slice(script.indexOf('async function copy('), script.indexOf('function download('))
  assert.match(copy, /await navigator\.clipboard\.writeText\(kind === 'html' \? fullHtml\.value : markdown\.value\)/)
  assert.doesNotMatch(copy + script.slice(script.indexOf('function download('), script.indexOf('// ---------- Pasted by hand')), /\$fetch|useFetch/, 'copying and downloading ask the server for nothing')
  // The rest of the finished article is shown: the score, the settings, the picture, the details.
  for (const part of ['SEO score', 'SEO settings', 'Featured image', 'Article info', 'Export']) {
    const at = template.indexOf(`tx('${part}')`)
    assert.ok(at > 0 && !inside(at, ...Object.keys(regions)), part)
  }
  assert.match(template, /<img v-if="article\.imageUrl" :src="article\.imageUrl" :alt="form\.imageAlt"/)

  // ---- What an old plan and a trial see is as it was ----
  for (const old of [
    '{{ kept ? tx(\'Back to your articles\') : tx(\'Back to calendar\') }}',
    '<label v-else class="block text-xs font-bold text-muted-foreground">{{ tx(\'Title\') }}',
    '<p v-else class="text-sm text-muted-foreground">{{ article.status === \'planned\' ? (autopilotOn ? tx(\'Autopilot writes this about two days before its date, so you have time to read it. Or write it now.\')',
    '<p v-if="article.error && !working && !kept" role="alert"',
    '<p v-if="!kept" class="mt-1 text-[11px] text-muted-foreground">{{ tx(\'The first one is the main keyword. Changes apply when you save.\') }}</p>'
  ]) assert.ok(template.includes(old), old)
})

// =====================================================================================================================
// The words
// =====================================================================================================================

await test('the sentences: plain, no exclamation mark, "plan" and never "module", in all nine languages', () => {
  const SENTENCES = [
    'Your articles',
    'The articles of {site}, newest first. Open one to read it and copy it.',
    'To see the articles of another website, choose that website first.',
    'Read and copy',
    'Your articles are still here to read and copy. To write, edit or publish articles, add {module} to your plan.',
    'Your articles for {domain} are still here to read and copy. To write, edit or publish articles for this website, choose it for {module} in Plan & billing, or move up a size.',
    'Copy or download',
    'Back to your articles',
    'This article was planned, and it was not written. There is no text to read or copy.',
    'Delete this article? This cannot be undone.',
    'Take this article off your embed and your RSS feed? To show it there again you need {module}.',
    'Take it off the embed'
  ]
  const files = ['app/components/dash/ArticlesKept.vue', 'app/components/dash/ArticlesKeptNote.vue', 'app/pages/app/content/[id].vue'].map(read).join('\n')
  for (const english of SENTENCES) {
    assert.ok(files.includes(`tx('${english}'`), `on a page: ${english}`)
    assert.doesNotMatch(english, /[!<>*]/, english)
    assert.doesNotMatch(english.replace(/\{module\}/g, ''), /module/i, `"plan", never "module": ${english}`)
  }
  // Every sentence of the two new files is one of these, or one the website already had.
  const said = [...(read('app/components/dash/ArticlesKept.vue') + read('app/components/dash/ArticlesKeptNote.vue')).matchAll(/tx\('((?:[^'\\]|\\.)*)'/g)].map(m => m[1])
  const HAD = ['We could not load your articles. Please refresh the page.', 'Published', 'Ready to read', 'Not written yet', 'Open {title}', 'View', 'Open article', 'Show {count} earlier article', 'Show {count} earlier articles']
  assert.deepEqual([...new Set(said)].filter(s => !SENTENCES.includes(s) && !HAD.includes(s)), [])
  for (const s of said) assert.doesNotMatch(s, /!/, s)
  // A price or a plan never carries "Beta" or "New", and this view is about what the plan still gives.
  assert.doesNotMatch(read('app/components/dash/ArticlesKept.vue') + read('app/components/dash/ArticlesKeptNote.vue'), /tx\('(?:Beta|New)'\)/)

  const valuesIn = text => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',')
  for (const language of ['zh-tw', 'zh-cn', 'jp', 'kr', 'th', 'ms', 'vi', 'id', 'tl']) {
    const phrases = JSON.parse(read(`i18n/phrases/${language}.json`))
    for (const english of [...SENTENCES, ...HAD]) {
      const own = phrases[english]
      assert.ok(typeof own === 'string' && own.trim(), `${language}: ${english}`)
      assert.equal(valuesIn(own), valuesIn(english), `${language}: the same values in "${english}"`)
      if (SENTENCES.includes(english)) assert.doesNotMatch(own, /[!！]/, `${language}: ${english}`)
    }
  }
})

console.log('\nAll checks of the kept articles passed.')
