// Checks the removal of an ended account's data after 90 days (shared/utils/dataRemoval.ts and
// server/services/dataRemoval.service.ts), which the Cancellation Policy promises and which is SWITCHED OFF:
//  - the days: 89 dates is not due, 90 is, counted by dates in UTC;
//  - every kind of account that is never due, and that coming back starts the count again;
//  - switched off, a real run removes nothing and says why, and the list never writes;
//  - switched on (only inside this test, in a copy of the code), a removal writes to exactly the tables of the
//    chosen level, never to a kept one, never to another account, and never to an account that is not due;
//  - the job is in no timer, the admin page has no button, and no database change was written;
//  - the warning email 14 days before: nothing is ever due without it, who is due it and who never is, that it is
//    sent before it is written down, that none goes out while the removal is switched off, on a developer's
//    computer or in a trial run, and what it says at each level and in each language.
//
// Nothing real is touched: the database, the storage, the logins and the mail service are stand-ins kept in memory.
// No network, no AI, no real email, no Stripe. Nothing here can remove anything real.
// Run: node scripts/test-data-removal.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

process.env.TZ = 'UTC'
const root = process.cwd()
const dir = mkdtempSync(join(tmpdir(), 'data-removal-'))
const read = file => readFileSync(join(root, file), 'utf8')

let passed = 0
const test = async (name, job) => {
  try {
    await job()
    passed++
    console.log(`  ok  ${name}`)
  } catch (err) {
    console.error(`FAIL  ${name}`)
    throw err
  }
}

// ---------- Loading the code ----------
// `rewrite` changes a constant in the copy that is loaded, never in the file: it is how this test switches the
// removal on for the stand-in database without the real switch ever being touched.
const SWITCH = /export const DATA_REMOVAL_ON: boolean = false/
const LEVEL = /export const DATA_REMOVAL_LEVEL: DataRemovalLevel = 'work'/
const load = async (contents, name, { on = false, all = false, dev = false } = {}) => {
  const out = join(dir, `${name}.mjs`)
  const swap = (filter, from, to) => b => b.onLoad({ filter }, (args) => {
    const source = readFileSync(args.path, 'utf8')
    assert.match(source, from, `${args.path} no longer reads as this test expects`)
    return { contents: source.replace(from, to), loader: 'ts' }
  })
  const rewrites = [
    ...(on ? [swap(/server[\\/]utils[\\/]standing\.ts$/, SWITCH, 'export const DATA_REMOVAL_ON: boolean = true')] : []),
    ...(all ? [swap(/shared[\\/]utils[\\/]dataRemoval\.ts$/, LEVEL, 'export const DATA_REMOVAL_LEVEL: DataRemovalLevel = \'all\'')] : [])
  ]
  await build({
    stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error',
    define: { 'import.meta.dev': dev ? 'true' : 'false' },
    plugins: [{
      name: 'copy',
      setup(b) {
        b.onResolve({ filter: /^~~\// }, args => ({ path: join(root, args.path.slice(3)) }))
        for (const r of rewrites) r(b)
      }
    }]
  })
  return import(pathToFileURL(out).href)
}

// ---------- The clock ----------
const DAY = 86_400_000
const NOW = Date.parse('2027-03-01T00:30:00.000Z')
Date.now = () => NOW
const ago = (days, hour = 12) => new Date(Date.UTC(2027, 2, 1 - days, hour)).toISOString()

// ---------- The stand-in database ----------
let world
const asNumber = v => (typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v) ? Date.parse(v) : v)
const query = (table) => {
  if (world.sealed) throw new Error(`the database was asked for ${table}`)
  const rows = world.tables[table]
  if (!rows) throw new Error(`unexpected table ${table}`)
  const filters = []
  let op = 'select', patch = null, headOnly = false, span = null, most = null, sort = null
  const write = () => {
    if (world.readOnly) throw new Error(`a write reached the database: ${op} ${table}`)
    const problem = world.onWrite?.(table, op)
    world.writes.push(`${op} ${table}`)
    return problem ? { data: null, error: { message: problem }, count: null } : null
  }
  const run = () => {
    if (op === 'insert') {
      const refused = write()
      if (refused) return refused
      for (const r of [].concat(patch)) rows.push({ id: ++world.seq, created_at: new Date(Date.now()).toISOString(), ...r })
      return { data: null, error: null, count: null }
    }
    let hit = rows.filter(r => filters.every(f => f(r)))
    if (op === 'delete' || op === 'update') {
      const refused = write()
      if (refused) return refused
      for (const r of hit) op === 'delete' ? rows.splice(rows.indexOf(r), 1) : Object.assign(r, patch)
      return { data: null, error: null, count: hit.length }
    }
    if (sort) hit = [...hit].sort((a, b) => (typeof a[sort] === 'number' ? a[sort] - b[sort] : String(a[sort]).localeCompare(String(b[sort]))))
    const total = hit.length
    if (span) hit = hit.slice(span[0], span[1] + 1)
    if (most !== null) hit = hit.slice(0, most)
    return headOnly ? { data: null, error: null, count: total } : { data: hit.map(r => ({ ...r })), error: null, count: total }
  }
  const where = (test) => { filters.push(test); return q }
  const q = {
    select: (_columns, opts) => { headOnly = opts?.head === true; return q },
    insert: (row) => { op = 'insert'; patch = row; return q },
    update: (p) => { op = 'update'; patch = p; return q },
    delete: () => { op = 'delete'; return q },
    eq: (c, v) => where(r => r[c] === v),
    neq: (c, v) => where(r => r[c] !== v),
    in: (c, list) => where(r => list.includes(r[c])),
    gt: (c, v) => where(r => r[c] != null && asNumber(r[c]) > asNumber(v)),
    lt: (c, v) => where(r => r[c] != null && asNumber(r[c]) < asNumber(v)),
    not: (c, how, v) => { assert.deepEqual([how, v], ['is', null]); return where(r => r[c] != null) },
    order: (c) => { sort = c; return q },
    range: (from, to) => { span = [from, to]; return q },
    limit: (n) => { most = n; return q },
    maybeSingle: async () => (world.away?.(table) ? { data: null, error: { message: 'the database is away' } } : { data: run().data?.[0] ?? null, error: null }),
    then: (ok, fail) => Promise.resolve().then(run).then(ok, fail)
  }
  return q
}
const storage = {
  from: (bucket) => {
    if (world.sealed) throw new Error(`the storage was asked for ${bucket}`)
    const files = world.files[bucket]
    if (!files) throw new Error(`unexpected bucket ${bucket}`)
    return {
      list: async (folder, opts = {}) => {
        const names = new Map()
        for (const path of files) {
          if (!path.startsWith(`${folder}/`)) continue
          const [first, ...deeper] = path.slice(folder.length + 1).split('/')
          names.set(first, deeper.length ? null : `file-${first}`)
        }
        const all = [...names].sort(([a], [b]) => a.localeCompare(b)).map(([name, id]) => ({ name, id }))
        return { data: all.slice(opts.offset ?? 0, (opts.offset ?? 0) + (opts.limit ?? 100)), error: null }
      },
      remove: async (paths) => {
        if (world.readOnly) throw new Error(`a write reached the storage: remove from ${bucket}`)
        world.writes.push(`remove-file ${bucket}`)
        return { data: paths.filter(p => files.delete(p)).map(name => ({ name })), error: null }
      }
    }
  }
}
const auth = {
  admin: {
    getUserById: async (id) => {
      if (world.sealed) throw new Error('the logins were asked')
      return world.users[id] ? { data: { user: { id, ...world.users[id] } }, error: null } : { data: { user: null }, error: { message: 'User not found' } }
    },
    deleteUser: async (id) => {
      if (world.readOnly || world.sealed) throw new Error(`a write reached the logins: delete ${id}`)
      world.writes.push(`delete-login ${id}`)
      delete world.users[id]
      // What the real database does by itself when a login goes.
      for (const [table, column] of [['account_members', 'user_id'], ['profiles', 'id']]) {
        const rows = world.tables[table]
        for (const r of rows.filter(r => r[column] === id)) rows.splice(rows.indexOf(r), 1)
      }
      return { data: {}, error: null }
    },
    updateUserById: async (id, attributes) => {
      if (world.readOnly || world.sealed) throw new Error(`a write reached the logins: update ${id}`)
      world.writes.push(`update-login ${id}`)
      Object.assign(world.users[id], attributes)
      return { data: { user: world.users[id] }, error: null }
    }
  }
}
const db = { from: query, storage, auth }

const config = { unlimitedEmails: ['hal@tester.hk'] }
/** What the mail code reads from the website's settings. The key is a stand-in: nothing here reaches a mail service. */
const runtime = { resend: { apiKey: 'test-key', from: 'PostingExpress.ai <hello@postingexpress.ai>' }, billingEmail: 'billing@postingexpress.ai', siteUrl: 'https://www.postingexpress.ai' }
const quiet = async (job) => {
  const { error, info } = console
  console.error = console.info = () => {}
  try { return await job() } finally { Object.assign(console, { error, info }) }
}
/** Runs a job and answers with what it wrote to the error log. */
const heard = async (job) => {
  const { error } = console
  const said = []
  console.error = (...words) => said.push(words.join(' '))
  try { return { result: await job(), said } } finally { console.error = error }
}
Object.assign(globalThis, {
  useAdminSupabase: () => db,
  stripeEnabled: () => world.realPayments,
  isUnlimitedEmail: email => !!email && config.unlimitedEmails.includes(email.toLowerCase()),
  defineTask: task => task,
  useRuntimeConfig: () => runtime,
  createError: ({ statusCode, message }) => Object.assign(new Error(message), { statusCode }),
  debugLog: () => {},
  debugError: () => {},
  getCookie: () => undefined,
  // The mail service. Every email that is asked for is counted, sent or not: while the database is sealed or may
  // only be read, an email is as much a failure as a write.
  $fetch: async (url, options) => {
    world.mailAsked++
    if (world.sealed || world.readOnly) throw new Error(`an email reached the mail service: ${options?.body?.subject}`)
    assert.equal(url, 'https://api.resend.com/emails')
    if (world.mailBroken) throw Object.assign(new Error('Resend is away'), { statusCode: 500 })
    world.writes.push(`send-email ${options.body.to[0]}`)
    world.sent.push(options.body)
    world.onMail?.(options.body.to[0])
  }
})

// The first build runs alone: on some computers esbuild refuses its working folder when its first builds start side by side.
const rules = await load("export * from './shared/utils/dataRemoval.ts'", 'rules')
// What the mail code finds around it on the server: the sentences in the nine languages.
Object.assign(globalThis, await load("export * from './shared/utils/phrases.ts'\nexport * from './shared/utils/uiLanguages.ts'", 'shared'))
Object.assign(globalThis, await load("export * from './server/utils/phrases.ts'", 'server-phrases'))
const { uiLanguageTag } = globalThis
const { sendDataRemovalWarningEmail } = await load("export { sendDataRemovalWarningEmail } from './server/services/email.service.ts'", 'email')
const SERVICE = "export * from './server/services/dataRemoval.service.ts'"
const TASK = "export { default } from './server/tasks/account/dataRemove.ts'"
const shipped = await load(SERVICE, 'service-shipped')
const switchedOn = await load(SERVICE, 'service-on', { on: true })
const switchedOnAll = await load(SERVICE, 'service-on-all', { on: true, all: true })
const switchedOnDev = await load(SERVICE, 'service-on-dev', { on: true, dev: true })
const task = (await load(TASK, 'task')).default
const taskDev = (await load(TASK, 'task-dev', { dev: true })).default
const taskDevOn = (await load(TASK, 'task-dev-on', { dev: true, on: true })).default

const {
  DATA_KEPT_DAYS, DATA_REMOVAL_WARNING_DAYS, DATA_REMOVAL_LEVEL, ACCOUNT_TABLES, OTHER_TABLES, ARTICLE_FILES_BUCKET, AVATAR_FILES_BUCKET, BRAND_PICTURES_BUCKET, UNTOUCHED_BUCKETS,
  HELD_REASONS, removalStanding, planEndedAt, daysSince, removalDay, tablesRemovedAt, removedEmail
} = rules

// ---------- The accounts ----------
// Every row carries `of`: whose it is. The real tables have no such column; here it lets the test ask what is left.
const ENDED = ['ann', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus', 'hal', 'ivy', 'lee', 'ned', 'oli']
const END_DAYS = { ann: 90, bob: 89, cat: 40 }
function newWorld() {
  const tables = Object.fromEntries([...ACCOUNT_TABLES.map(t => t.table), 'staff_accounts'].map(t => [t, []]))
  const add = (table, of, ...rows) => tables[table].push(...rows.map(r => ({ of, ...r })))
  const users = {}
  const files = { [ARTICLE_FILES_BUCKET]: new Set(), [AVATAR_FILES_BUCKET]: new Set(), [BRAND_PICTURES_BUCKET]: new Set() }
  let n = 0
  const id = () => `id-${String(++n).padStart(4, '0')}`

  const login = (who, email = `${who}@shop.hk`, more = {}) => {
    users[who] = { email, user_metadata: { full_name: who, ...more } }
    add('profiles', who, { id: who, full_name: who })
    files[AVATAR_FILES_BUCKET].add(who)
  }
  /** An account that owns itself, with a plan row and a billing history. */
  const account = (who, status, events, more = {}) => {
    login(who, more.email)
    add('subscriptions', who, { user_id: who, status, current_period_end: more.periodEnd ?? ago(10), grace_until: null, cancel_at_period_end: false, provider: more.provider ?? 'stripe' })
    add('account_members', who, { id: id(), account_id: who, user_id: who, email: users[who].email, name: who, role: 'owner', status: 'active' })
    add('account_settings', who, { account_id: who, business_name: `${who} Ltd`, brand_voice: 'warm', report_recipients: [`${who}@shop.hk`], country: 'HK', industry: 'retail', language: 'en', timezone: 'Asia/Hong_Kong' })
    for (const [type, days] of events) add('billing_events', who, { id: id(), user_id: who, type, amount_cents: type === 'trial_started' || type === 'canceled' ? 0 : 4900, created_at: ago(days) })
  }
  /** Something in every table a removal takes, and in every table it must leave. */
  const fill = (who) => {
    const [s1, s2] = [`${who}-site-1`, `${who}-site-2`]
    add('sites', who, { id: s1, user_id: who, domain: `${who}.hk` }, { id: s2, user_id: who, domain: `${who}.tw` })
    const scans = [`${who}-scan-1`, `${who}-scan-2`, `${who}-scan-3`]
    add('scans', who, { id: scans[0], user_id: who, site_id: s1, cost_usd: 0.4, created_at: ago(120) }, { id: scans[1], user_id: who, site_id: s2, cost_usd: 0.4, created_at: ago(110) }, { id: scans[2], user_id: who, site_id: null, cost_usd: 0, created_at: ago(100) })
    add('scan_pages', who, ...scans.flatMap(scan_id => [{ id: id(), scan_id }, { id: id(), scan_id }]))
    add('ai_mentions', who, { id: id(), scan_id: scans[0] }, { id: id(), scan_id: scans[1] })
    const [a1, a2] = [`${who}-art-1`, `${who}-art-2`]
    add('articles', who,
      { id: a1, user_id: who, site_id: s1, cost_usd: 0.2, writing_started_at: ago(115), image_path: `${who}/${a1}/x-1.jpg`, image_options: [`${who}/${a1}/x-1.jpg`, `${who}/${a1}/x-2.jpg`], image_uploads: [`${who}/${a1}/own.png`] },
      // A row that names a picture in another account's folder: it must never be followed.
      { id: a2, user_id: who, site_id: s2, cost_usd: 0, writing_started_at: null, image_path: `zed/${a2}/theirs.jpg`, image_options: [], image_uploads: [] })
    add('social_posts', who, { id: id(), user_id: who, site_id: s1, article_id: a1, image_path: `${who}/${a1}/social-facebook.jpg` }, { id: id(), user_id: who, site_id: s1, article_id: null, image_path: null })
    // Four pictures the rows name, and one no row names any more.
    for (const path of [`${who}/${a1}/x-1.jpg`, `${who}/${a1}/x-2.jpg`, `${who}/${a1}/own.png`, `${who}/${a1}/social-facebook.jpg`, `${who}/old-article/left-behind.jpg`]) files[ARTICLE_FILES_BUCKET].add(path)
    add('google_connections', who, { user_id: who, refresh_token: 'secret' })
    add('site_connections', who, { site_id: s1, user_id: who, secret: 'secret' }, { site_id: s2, user_id: who, secret: 'secret' })
    add('social_accounts', who, { id: id(), site_id: s1, user_id: who, secret: 'secret' })
    add('site_business_locations', who, { site_id: s1, user_id: who })
    add('content_readings', who, { site_id: s1, user_id: who })
    add('site_content_profiles', who, { site_id: s1, user_id: who }, { site_id: s2, user_id: who })
    const w1 = id()
    add('workspaces', who, { id: w1, account_id: who, name: `${who} Studio` })
    const [b1, b2] = [id(), id()]
    add('brands', who, { id: b1, workspace_id: w1, name: 'Lumi', archived_at: null }, { id: b2, workspace_id: w1, name: 'Old', archived_at: ago(200) })
    add('brand_profiles', who, { brand_id: b1, workspace_id: w1, audience: 'Young couples', samples: ['A post'] })
    add('brand_facts', who, { id: id(), brand_id: b1, workspace_id: w1, title: 'Candle' }, { id: id(), brand_id: b2, workspace_id: w1, title: 'Soap' })
    add('brand_suggestions', who, { id: id(), brand_id: b1, workspace_id: w1, title: 'Lamp' })
    add('brand_ai_jobs', who, { id: id(), brand_id: b1, workspace_id: w1, kind: 'website' }, { id: id(), brand_id: b2, workspace_id: w1, kind: 'website' })
    const g1 = id()
    const p1 = id()
    add('brand_pictures', who, { id: p1, brand_id: b1, workspace_id: w1, path: `${who}/${b1}/photo.jpg` })
    files[BRAND_PICTURES_BUCKET].add(`${who}/${b1}/photo.jpg`)
    add('campaigns', who, { id: g1, brand_id: b1, workspace_id: w1, title: 'Gift set' })
    add('campaign_photos', who, { campaign_id: g1, picture_id: p1, brand_id: b1, workspace_id: w1 })
    add('campaign_templates', who, { id: id(), brand_id: b1, workspace_id: w1, title: 'Gift set' })
    add('campaign_network_pictures', who, { campaign_id: g1, network: 'x', picture_id: p1, brand_id: b1, workspace_id: w1 })
    add('brand_posts', who, { id: id(), brand_id: b1, workspace_id: w1, campaign_id: g1, network: 'x' }, { id: id(), brand_id: b1, workspace_id: w1, campaign_id: g1, network: 'threads' })
    add('brand_rules', who, { id: id(), brand_id: b1, workspace_id: w1, text: 'cheap' })
    add('brand_markets', who, { id: id(), brand_id: b1, workspace_id: w1, country: 'HK', language: 'zh-TW' }, { id: id(), brand_id: b1, workspace_id: w1, country: 'TW', language: 'zh-TW' })
    const [c1, c2] = [id(), id()]
    add('ai_citation_sources', who, { id: c1, site_id: s1 }, { id: c2, site_id: s1 })
    const [o1, o2] = [id(), id()]
    add('pr_opportunities', who, { id: o1, site_id: s1, source_id: c1 }, { id: o2, site_id: s1, source_id: c2 })
    add('pr_outreach_drafts', who, { id: id(), opportunity_id: o1 })
    add('mention_checks', who, { id: id(), opportunity_id: o2 })
    add('site_fix_status', who, { user_id: who, domain: `${who}.hk`, fix_key: 'title' }, { user_id: who, domain: `${who}.hk`, fix_key: 'schema' })
    add('site_insights', who, { site_id: s1, account_id: who, category: 'shop' }, { site_id: s2, account_id: who, category: 'shop' })
    // The team: an invitation; Mia, whose login was made for this team; Max, whose login was too, and holds a review
    // of us; Moe, whose login does not say it was made for this team.
    add('account_members', who, { id: id(), account_id: who, user_id: null, email: 'invited@shop.hk', role: 'editor', status: 'invited' })
    for (const member of [`${who}-mia`, `${who}-max`, `${who}-moe`]) {
      login(member, undefined, member.endsWith('-moe') ? {} : { invited_to: who })
      add('account_members', who, { id: id(), account_id: who, user_id: member, email: users[member].email, role: 'editor', status: 'active' })
    }
    add('site_reviews', who, { id: id(), account_id: who, user_id: `${who}-max`, text: 'Great' })
    // What must stay.
    add('credit_ledger', who, { id: id(), user_id: who, kind: 'article', amount: 5 })
    add('credit_balances', who, { user_id: who, articles: 2 })
    add('plan_switches', who, { id: id(), user_id: who, agreed_by: who, agreed_email: users[who].email })
    add('discount_redemptions', who, { id: id(), user_id: who, email: users[who].email })
    add('stripe_balance_txns', who, { id: id(), user_id: who, amount: 4900 })
    add('ai_usage', who, { id: id(), account_id: who, cost_usd: 0.4, created_at: ago(120) })
    add('ai_usage_daily', who, { account_id: who, day: ago(120).slice(0, 10), cost_usd: 0.4 })
    add('ai_cost_alerts', who, { id: id(), account_id: who })
    add('cancel_feedback', who, { account_id: who, reason: 'price' })
    add('account_insights', who, { account_id: who, source: 'google' })
    add('plan_surveys', who, { id: id(), account_id: who })
    add('action_uses', who, { account_id: who, month: '2026-12', used: 3 })
    add('ai_pr_quota_uses', who, { id: id(), account_id: who })
    add('customer_remarks', who, { id: id(), account_id: who, text: 'called' })
    add('health_events', who, { id: id(), account_id: who, scan_id: scans[0] })
    add('email_optouts', who, { user_id: who })
    add('email_broadcast_recipients', who, { id: id(), user_id: who })
    const ticket = id()
    add('support_tickets', who, { id: ticket, user_id: who, email: users[who].email })
    for (const child of ['support_ticket_replies', 'support_ticket_forwards', 'support_ticket_translations', 'support_ticket_attachments']) add(child, who, { id: id(), ticket_id: ticket })
    add('site_code_consent', who, { user_id: who, agreed_by: who })
    add('audit_log', who, { id: id(), account_id: who, actor_id: who })
    add('signup_reminders', who, { account_id: who, domain: `${who}.hk` })
  }

  for (const who of ENDED) {
    const days = END_DAYS[who] ?? 200
    account(who, 'canceled', who === 'eve' ? [[`trial_started`, 400]] : [['trial_started', days + 60], ['subscribed', days + 53], ['renewed', days + 23], ['canceled', days]], {
      provider: who === 'ivy' ? 'simulated' : 'stripe',
      email: who === 'gus' ? 'Gus@PostingExpress.ai' : who === 'hal' ? 'hal@tester.hk' : undefined
    })
  }
  account('jon', 'free', [])
  account('kim', 'active', [['trial_started', 50], ['subscribed', 43], ['renewed', 13]], { periodEnd: ago(-17) })
  fill('ann')
  fill('bob')
  // The cost records begin 150 days ago (bob's and ann's were made after that).
  add('ai_usage', 'kim', { id: id(), account_id: 'kim', cost_usd: 0.1, created_at: ago(150) })
  add('ai_usage_daily', 'kim', { account_id: 'kim', day: ago(140).slice(0, 10), cost_usd: 0.1 })
  add('account_suspensions', 'dan', { account_id: 'dan', reason: 'dispute' })
  add('sites', 'fay', { id: 'fay-site', user_id: 'fay', domain: 'fay.hk' })
  add('scans', 'fay', { id: 'fay-scan', user_id: 'fay', site_id: 'fay-site', cost_usd: 0.5, created_at: ago(300) })
  add('articles', 'fay', { id: 'fay-art', user_id: 'fay', site_id: 'fay-site', cost_usd: 0.25, writing_started_at: ago(290), image_path: null, image_options: [], image_uploads: [] })
  tables.staff_accounts.push({ id: id(), email: 'gus@postingexpress.ai', role: 'support', status: 'active' })
  // Lee's own plan ended long ago, and Lee now sits in Kim's team.
  tables.account_members.find(r => r.user_id === 'lee').account_id = 'kim'
  // Ned's login cannot be read.
  delete users.ned
  tables.admin_audit_log.push({ of: 'oli', id: 1, action: 'data.removed', target_user_id: 'oli', detail: { level: 'work' }, created_at: ago(100) })
  // The warning emails that went out: Oli's before the removal, Ann's 14 dates ago (so her data is due today), Bob's
  // 13 dates ago. Nobody in this world is due a warning, until a test takes one of these lines away (`unwarn`).
  tables.admin_audit_log.push(
    { of: 'oli', id: 2, action: 'data.remove_warned', target_user_id: 'oli', detail: { level: 'work' }, created_at: ago(115) },
    { of: 'ann', id: 3, action: 'data.remove_warned', target_user_id: 'ann', detail: { level: 'work' }, created_at: ago(14) },
    { of: 'bob', id: 4, action: 'data.remove_warned', target_user_id: 'bob', detail: { level: 'work' }, created_at: ago(13) }
  )

  world = {
    tables, users, files, realPayments: true, writes: [], seq: 1000, readOnly: false, sealed: false, onWrite: null,
    // The mail service: what went out, how many emails were asked for, and whether it is away.
    sent: [], mailAsked: 0, mailBroken: false, onMail: null, away: null, account
  }
  return world
}
/** Takes away the warning emails an account has had, as if none had gone out. */
const unwarn = (...who) => {
  const log = world.tables.admin_audit_log
  for (const line of log.filter(r => r.action === 'data.remove_warned' && who.includes(r.target_user_id))) log.splice(log.indexOf(line), 1)
}
/** Writes a warning email into the log, as if it had gone out that many days ago. */
const warnedAgo = (who, days) => world.tables.admin_audit_log.push({ of: who, id: ++world.seq, action: 'data.remove_warned', target_user_id: who, detail: { level: 'work' }, created_at: ago(days) })
const rowsOf = (who, table) => world.tables[table].filter(r => r.of === who)
const shot = (tables, keep) => JSON.stringify(Object.fromEntries(tables.map(t => [t, world.tables[t].filter(keep)])))
const everyTable = () => Object.keys(world.tables)
const written = () => new Set(world.writes.filter(w => /^(insert|update|delete) /.test(w)).map(w => w.split(' ')[1]))

// ---------- The rules ----------
console.log('The rules')
const base = (more = {}) => ({
  email: 'ann@shop.hk', row: { status: 'canceled', current_period_end: ago(200), grace_until: null, cancel_at_period_end: false, provider: 'stripe' },
  events: [{ type: 'subscribed', created_at: ago(260) }, { type: 'canceled', created_at: ago(200) }],
  unlimited: false, staff: false, member: false, suspended: false, realPayments: true, earlyCostUsd: 0, removed: null,
  // The warning email went out 14 dates before the 90th date after the end.
  warned: { at: ago(124) }, ...more
})

await test('the numbers the policy names', () => {
  assert.equal(DATA_KEPT_DAYS, 90)
  assert.equal(DATA_REMOVAL_WARNING_DAYS, 14, 'the owner is written to 14 days before')
  assert.equal(DATA_REMOVAL_LEVEL, 'work', 'the level that keeps the login is the one that ships')
  // The sentence the customer was promised.
  assert.match(read('app/pages/cancellation-policy.vue'), /kept for 90 days in case you come back, then deleted/)
})

await test('89 dates is not due, 90 is, counted by dates in UTC', () => {
  const ended = '2026-12-01T23:59:00.000Z'
  // The warning email went out in time: 14 dates before the 90th date.
  const warnedAt = '2027-02-15T00:00:00.000Z'
  const at = (now, from = ended) => removalStanding(base({ events: [{ type: 'canceled', created_at: from }], warned: { at: warnedAt } }), Date.parse(now))
  assert.equal(removalDay(ended), '2027-03-01')
  // The last minute of the 89th date, and the first minute of the 90th: the hour of the end plays no part.
  assert.deepEqual(at('2027-02-28T23:59:00.000Z'), { due: false, reason: 'kept-days', endedAt: ended, removeOn: '2027-03-01', daysLeft: 1, warnedAt, warn: false })
  assert.deepEqual(at('2027-03-01T00:00:00.000Z'), { due: true, reason: 'due', endedAt: ended, removeOn: '2027-03-01', daysLeft: 0, warnedAt, warn: false })
  // An end in the first minute of a date is counted from that same date.
  assert.equal(at('2027-02-28T23:59:00.000Z', '2026-12-01T00:01:00.000Z').due, false)
  assert.equal(at('2027-03-01T00:00:00.000Z', '2026-12-01T00:01:00.000Z').due, true)
  assert.equal(daysSince('2026-12-01T23:59:00.000Z', Date.parse('2026-12-02T00:00:00.000Z')), 1)
  assert.equal(daysSince(null), null)
  assert.equal(daysSince('not a date'), null)
  // Long after: still due, and the day it became due does not move.
  assert.deepEqual(at('2028-01-01T00:00:00.000Z'), { due: true, reason: 'due', endedAt: ended, removeOn: '2027-03-01', daysLeft: -306, warnedAt, warn: false })
})

await test('never due without a warning email that is 14 dates old', () => {
  // Ended on 1 December: the 90th date is 1 March.
  const ended = '2026-12-01T10:00:00.000Z'
  const on = (now, warned) => removalStanding(base({ events: [{ type: 'canceled', created_at: ended }], warned }), Date.parse(now))
  // No warning: never due, however long ago the plan ended. The day it could go is always 14 dates away.
  for (const now of ['2027-03-01T00:00:00.000Z', '2027-06-01T12:00:00.000Z', '2030-01-01T00:00:00.000Z']) {
    const standing = on(now, null)
    assert.deepEqual([standing.due, standing.reason, standing.warnedAt, standing.daysLeft], [false, 'not-warned', null, 14], now)
  }
  assert.deepEqual(on('2027-03-10T08:00:00.000Z', null), { due: false, reason: 'not-warned', endedAt: ended, removeOn: '2027-03-24', daysLeft: 14, warnedAt: null, warn: true })
  // Warned on 10 March, late in the day: not due on the 23rd, due on the 24th. The hour of the warning plays no part.
  const late = { at: '2027-03-10T22:00:00.000Z' }
  assert.deepEqual(on('2027-03-23T23:59:00.000Z', late), { due: false, reason: 'warned', endedAt: ended, removeOn: '2027-03-24', daysLeft: 1, warnedAt: late.at, warn: false })
  assert.deepEqual(on('2027-03-24T00:00:00.000Z', late), { due: true, reason: 'due', endedAt: ended, removeOn: '2027-03-24', daysLeft: 0, warnedAt: late.at, warn: false })
  // Warned 13 dates before the 90th date: the 90th date is one day too early.
  const short = { at: '2027-02-16T09:00:00.000Z' }
  assert.deepEqual(on('2027-03-01T12:00:00.000Z', short), { due: false, reason: 'warned', endedAt: ended, removeOn: '2027-03-02', daysLeft: 1, warnedAt: short.at, warn: false })
  assert.equal(on('2027-03-02T00:00:00.000Z', short).due, true)
  // Warned 14 dates before the 90th date, or earlier: the 90 dates still stand.
  for (const at of ['2027-02-15T23:00:00.000Z', '2027-01-05T00:00:00.000Z']) {
    assert.deepEqual([on('2027-02-28T23:59:00.000Z', { at }).reason, on('2027-02-28T23:59:00.000Z', { at }).removeOn], ['kept-days', '2027-03-01'], at)
    assert.equal(on('2027-03-01T00:00:00.000Z', { at }).due, true, at)
  }
  // A warning nobody can read, and one dated after today (a clock that is wrong), never make an account due.
  assert.equal(on('2027-06-01T00:00:00.000Z', { at: 'not a date' }).reason, 'not-warned')
  assert.equal(on('2027-06-01T00:00:00.000Z', { at: '' }).reason, 'not-warned')
  assert.deepEqual([on('2027-06-01T00:00:00.000Z', { at: '2027-06-20T00:00:00.000Z' }).due, on('2027-06-01T00:00:00.000Z', { at: '2027-06-20T00:00:00.000Z' }).reason], [false, 'warned'])
})

await test('a warning from before the end of the plan counts for nothing', () => {
  // Ended 300 days ago, warned 200 days ago, came back 150 days ago, ended again 100 days ago.
  const events = [{ type: 'canceled', created_at: ago(300) }, { type: 'subscribed', created_at: ago(150) }, { type: 'canceled', created_at: ago(100) }]
  const old = removalStanding(base({ events, warned: { at: ago(200) } }), NOW)
  assert.deepEqual([old.due, old.reason, old.warnedAt, old.warn], [false, 'not-warned', null, true], 'it is written to again')
  // The moment just before the end does not count, the moment of the end does.
  const end = Date.parse(ago(100))
  assert.equal(removalStanding(base({ events, warned: { at: new Date(end - 1).toISOString() } }), NOW).reason, 'not-warned')
  assert.deepEqual(removalStanding(base({ events, warned: { at: ago(100) } }), NOW), { due: true, reason: 'due', endedAt: ago(100), removeOn: removalDay(ago(100)), daysLeft: -10, warnedAt: ago(100), warn: false })
  // A warning after the new end, 14 dates old: due.
  assert.equal(removalStanding(base({ events, warned: { at: ago(14) } }), NOW).due, true)
  assert.equal(removalStanding(base({ events, warned: { at: ago(13) } }), NOW).reason, 'warned')
})

await test('the warning email is due from 14 dates before the 90th date, and only when nothing holds the account', () => {
  // Ended on 1 December: the 90th date is 1 March, and 14 dates before it is 15 February.
  const ended = '2026-12-01T10:00:00.000Z'
  const events = [{ type: 'canceled', created_at: ended }]
  const on = (now, more = {}) => removalStanding(base({ events, warned: null, ...more }), Date.parse(now))
  assert.deepEqual(on('2027-02-14T23:59:00.000Z'), { due: false, reason: 'kept-days', endedAt: ended, removeOn: '2027-03-01', daysLeft: 15, warnedAt: null, warn: false })
  assert.deepEqual(on('2027-02-15T00:00:00.000Z'), { due: false, reason: 'kept-days', endedAt: ended, removeOn: '2027-03-01', daysLeft: 14, warnedAt: null, warn: true })
  // A warning that goes out later than that moves the day: 14 dates from the day it goes out.
  assert.deepEqual(on('2027-02-20T06:00:00.000Z'), { due: false, reason: 'kept-days', endedAt: ended, removeOn: '2027-03-06', daysLeft: 14, warnedAt: null, warn: true })
  assert.deepEqual([on('2027-03-01T00:00:00.000Z').warn, on('2027-03-01T00:00:00.000Z').reason], [true, 'not-warned'])
  assert.equal(on('2029-01-01T00:00:00.000Z').warn, true, 'however late')
  assert.equal(on('2027-01-15T00:00:00.000Z').warn, false, 'not months ahead')
  // Once: an account that was warned after the end is not written to again.
  for (const now of ['2027-02-20T00:00:00.000Z', '2027-03-01T00:00:00.000Z', '2027-05-01T00:00:00.000Z']) assert.equal(on(now, { warned: { at: '2027-02-15T08:00:00.000Z' } }).warn, false, now)
  // Held for a person to decide: never warned, inside the 90 dates (where the reason still reads "kept-days") and after.
  for (const now of ['2027-02-20T00:00:00.000Z', '2027-03-05T00:00:00.000Z']) {
    assert.equal(on(now, { suspended: true }).warn, false, `suspended, ${now}`)
    assert.equal(on(now, { earlyCostUsd: 0.01 }).warn, false, `early cost, ${now}`)
    assert.equal(on(now, { events: [{ type: 'subscribed', created_at: '2026-11-01T00:00:00.000Z' }] }).warn, false, `no end date, ${now}`)
    // Already removed at this level: nothing is left to warn about.
    assert.equal(on(now, { removed: { at: '2026-12-05T00:00:00.000Z', level: 'work' } }).warn, false, `removed, ${now}`)
  }
})

await test('an account that is never due, whatever the dates say', () => {
  const never = {
    'no-login': base({ email: null }),
    'staff': base({ staff: true }),
    'unlimited': base({ unlimited: true }),
    'member': base({ member: true }),
    'test': base({ row: { ...base().row, provider: 'simulated' } }),
    'no-plan': base({ row: null }),
    'no-plan (free)': base({ row: { ...base().row, status: 'free' } }),
    'no-plan (no status)': base({ row: { ...base().row, status: null } }),
    'running (trial)': base({ row: { ...base().row, status: 'trialing', current_period_end: ago(-3) } }),
    'running (paid)': base({ row: { ...base().row, status: 'active', current_period_end: ago(-20) } }),
    'running (set to end later)': base({ row: { ...base().row, status: 'active', current_period_end: ago(-20), cancel_at_period_end: true } }),
    'running (in grace)': base({ row: { ...base().row, status: 'past_due', grace_until: ago(-1) } }),
    'not-ended (grace over)': base({ row: { ...base().row, status: 'past_due', grace_until: ago(150) } }),
    'not-ended (period over, nobody closed it)': base({ row: { ...base().row, status: 'active', current_period_end: ago(150) } }),
    'not-ended (a status nobody knows)': base({ row: { ...base().row, status: 'paused' } }),
    'no-end-date': base({ events: [{ type: 'subscribed', created_at: ago(260) }] }),
    'no-end-date (nothing in the history)': base({ events: [] }),
    'suspended': base({ suspended: true }),
    'early-cost': base({ earlyCostUsd: 0.01 })
  }
  for (const [name, account] of Object.entries(never)) {
    const standing = removalStanding(account, NOW)
    assert.equal(standing.due, false, name)
    assert.equal(standing.reason, name.split(' (')[0], name)
    // And none of them is ever sent the warning email: warned before or not, today or in a year.
    for (const warned of [account.warned, null]) {
      for (const now of [NOW, NOW - 20 * DAY, NOW + 365 * DAY]) {
        const other = removalStanding({ ...account, warned }, now)
        assert.deepEqual([other.due, other.warn], [false, false], `${name}: never warned`)
      }
    }
  }
  // The simulated provider is the only provider while real payments are off: then it is an account like any other.
  assert.equal(removalStanding(base({ realPayments: false, row: { ...base().row, provider: 'simulated' } }), NOW).due, true)
  // The account these are all made from is due: each of them is held back by its one difference alone.
  assert.deepEqual(removalStanding(base(), NOW), { due: true, reason: 'due', endedAt: ago(200), removeOn: removalDay(ago(200)), daysLeft: -110, warnedAt: ago(124), warn: false })
  // And without its warning email it would be sent one: each of them is kept from that by its one difference alone.
  assert.deepEqual([removalStanding(base({ warned: null }), NOW).reason, removalStanding(base({ warned: null }), NOW).warn], ['not-warned', true])
  for (const reason of HELD_REASONS) assert.ok(Object.keys(never).some(n => n.split(' (')[0] === reason), reason)
})

await test('coming back starts the count again', () => {
  const first = [{ type: 'trial_started', created_at: ago(300) }, { type: 'canceled', created_at: ago(200) }]
  // Came back 10 days ago and runs: not due, and no end date is held against it.
  const back = [...first, { type: 'subscribed', created_at: ago(10) }]
  assert.equal(planEndedAt(back), null)
  assert.equal(removalStanding(base({ events: back, row: { ...base().row, status: 'active', current_period_end: ago(-20) } }), NOW).reason, 'running')
  // Ended again 5 days ago: counted from the new end, the old one is forgotten.
  const again = [...back, { type: 'expired', created_at: ago(5) }]
  assert.equal(planEndedAt(again), ago(5))
  // The warning email of the first end counts for nothing either.
  assert.deepEqual(removalStanding(base({ events: again }), NOW), { due: false, reason: 'kept-days', endedAt: ago(5), removeOn: removalDay(ago(5)), daysLeft: 85, warnedAt: null, warn: false })
  // The plan row says ended while the history's newest entry is a start: the two disagree, nothing is guessed.
  assert.equal(removalStanding(base({ events: back }), NOW).reason, 'no-end-date')
  // A payment that failed, or a card that was changed, is neither an end nor a start.
  assert.equal(planEndedAt([...first, { type: 'payment_failed', created_at: ago(1) }, { type: 'card_updated', created_at: ago(1) }]), ago(200))
  // A trial that came back, and a renewal, count as coming back too.
  for (const type of ['trial_started', 'subscribed', 'renewed']) assert.equal(planEndedAt([...first, { type, created_at: ago(1) }]), null, type)
})

await test('data that was removed is not due again, until the account came back and ended again', () => {
  const removed = level => base({ removed: { at: ago(100), level } })
  assert.equal(removalStanding(removed('work'), NOW, 'work').reason, 'removed')
  assert.equal(removalStanding(removed('all'), NOW, 'work').reason, 'removed')
  // A fuller level than the one that ran. The warning it had before the first removal was written for 'work' and
  // said "your login stays": it counts for nothing at 'all'. The account is written to again, in the words of
  // 'all', and nothing more goes before that email is 14 dates old.
  const raised = removalStanding(removed('work'), NOW, 'all')
  assert.deepEqual([raised.due, raised.reason, raised.warn, raised.warnedAt], [false, 'not-warned', true, null])
  assert.equal(removalStanding({ ...removed('work'), warned: { at: ago(13), level: 'all' } }, NOW, 'all').reason, 'warned')
  assert.deepEqual([removalStanding({ ...removed('work'), warned: { at: ago(14), level: 'all' } }, NOW, 'all').due, removalStanding({ ...removed('work'), warned: { at: ago(14), level: 'all' } }, NOW, 'all').warn], [true, false])
  // The other way round: a warning written for 'all' announced more than 'work' takes, and counts for 'work'.
  assert.equal(removalStanding(base({ warned: { at: ago(20), level: 'all' } }), NOW, 'work').due, true)
  // A warning whose level was not written down is taken as 'work', the lesser announcement.
  assert.equal(removalStanding(base({ warned: { at: ago(20) } }), NOW, 'all').reason, 'not-warned')
  // Had it never been warned after this end, it would be written to first, and not be due.
  assert.deepEqual([removalStanding({ ...removed('work'), warned: null }, NOW, 'all').reason, removalStanding({ ...removed('work'), warned: null }, NOW, 'all').warn], ['not-warned', true])
  // Removed after the first end, then came back and ended again 95 days ago: the old warning and the old removal
  // count for nothing. It is written to again, and due again 14 dates after that.
  const events = [{ type: 'canceled', created_at: ago(400) }, { type: 'subscribed', created_at: ago(200) }, { type: 'canceled', created_at: ago(95) }]
  const again = more => base({ removed: { at: ago(300), level: 'work' }, events, ...more })
  assert.deepEqual([removalStanding(again({ warned: { at: ago(320) } }), NOW, 'work').reason, removalStanding(again({ warned: { at: ago(320) } }), NOW, 'work').warn], ['not-warned', true])
  assert.equal(removalStanding(again({ warned: { at: ago(20) } }), NOW, 'work').due, true)
})

// ---------- Every table has been decided ----------
console.log('What goes and what stays')
const migrations = readdirSync(join(root, 'supabase/migrations')).filter(f => f.endsWith('.sql')).sort()
const sql = migrations.map(f => read(`supabase/migrations/${f}`).replace(/--.*$/gm, '')).join('\n')
const groupOf = Object.fromEntries(ACCOUNT_TABLES.map(t => [t.table, t.group]))

await test('every table of the database is in one list, and only one', () => {
  const made = new Set([...sql.matchAll(/create table (?:if not exists )?public\.(\w+)/g)].map(m => m[1]))
  for (const m of sql.matchAll(/drop table (?:if exists )?public\.(\w+)/g)) made.delete(m[1])
  const known = [...ACCOUNT_TABLES.map(t => t.table), ...OTHER_TABLES]
  assert.equal(new Set(known).size, known.length, 'a table is listed twice')
  const missing = [...made].filter(t => !known.includes(t))
  assert.deepEqual(missing, [], `decide what a removal does with: ${missing.join(', ')} (shared/utils/dataRemoval.ts)`)
  assert.deepEqual(known.filter(t => !made.has(t)), [], 'a listed table does not exist')
})

await test('nothing that is kept hangs on something that is removed', () => {
  // A row that the database deletes together with a website, a scan, an article or an AI PR row goes with a
  // removal whether the code names it or not: such a table must be one the removal is meant to take.
  const dropped = new Set([...sql.matchAll(/drop table (?:if exists )?public\.(\w+)/g)].map(m => m[1]))
  const blocks = [...sql.matchAll(/create table (?:if not exists )?public\.(\w+) \(([\s\S]*?)\n\);/g)].filter(b => !dropped.has(b[1]))
  let seen = 0
  for (const [, table, body] of blocks) {
    for (const [, parent] of body.matchAll(/references public\.(sites|scans|articles|pr_opportunities|ai_citation_sources)\b[^,\n]*on delete cascade/g)) {
      seen++
      assert.equal(groupOf[table], 'work', `${table} is deleted with ${parent}, so it cannot be kept`)
    }
    // A table that hangs on the login with "on delete cascade" must be listed as an account's table: it is why the
    // login is never deleted.
    if (/references auth\.users[^,\n]*on delete cascade/.test(body)) assert.ok(groupOf[table], `${table} hangs on the login`)
  }
  assert.ok(seen >= 14, 'the migrations were read')
  // No later change hangs a new column on a website, a scan or an article with a cascade.
  for (const [statement] of sql.matchAll(/alter table[^;]*add column[^;]*references public\.(sites|scans|articles)[^;]*;/g)) assert.doesNotMatch(statement, /on delete cascade/)
  // The books hang on the login with a cascade: this is what deleting a login would take with it.
  for (const table of ['subscriptions', 'billing_events', 'credit_ledger', 'credit_balances', 'plan_switches']) {
    assert.equal(groupOf[table], 'kept')
    assert.match(blocks.find(b => b[1] === table)[2], /references auth\.users on delete cascade/, table)
  }
})

await test('the levels: what each may write to', () => {
  const work = tablesRemovedAt('work')
  const all = tablesRemovedAt('all')
  assert.deepEqual(work, ACCOUNT_TABLES.filter(t => t.group === 'work').map(t => t.table))
  assert.deepEqual(all.filter(t => !work.includes(t)), ['profiles', 'account_settings', 'workspaces'])
  for (const table of ['brands', 'brand_profiles', 'brand_facts', 'brand_rules', 'brand_markets', 'brand_suggestions', 'brand_ai_jobs', 'brand_pictures', 'campaigns', 'campaign_photos', 'campaign_network_pictures', 'campaign_templates', 'brand_posts', 'sites', 'scans', 'scan_pages', 'articles', 'social_posts', 'content_readings', 'site_content_profiles', 'google_connections', 'site_connections', 'social_accounts', 'account_members']) assert.ok(work.includes(table), table)
  for (const t of ACCOUNT_TABLES.filter(t => t.group === 'kept' || t.group === 'unsure')) assert.ok(!all.includes(t.table), `${t.table} is never written to`)
  for (const t of ACCOUNT_TABLES) assert.ok(t.why.length > 10 && t.by, `${t.table} says why`)
  // The buckets are the ones the website itself writes to.
  assert.match(read('server/services/articles.service.ts'), new RegExp(`export const ARTICLE_BUCKET = '${ARTICLE_FILES_BUCKET}'`))
  assert.match(read('supabase/migrations/20270223000100_campaigns.sql'), new RegExp(`values \\('${BRAND_PICTURES_BUCKET}', '${BRAND_PICTURES_BUCKET}', false`))
  assert.match(read('shared/utils/reviews.ts'), new RegExp(`export const ACCOUNT_AVATARS_BUCKET = '${AVATAR_FILES_BUCKET}'`))
  assert.deepEqual(UNTOUCHED_BUCKETS, ['site-reviews', 'inbox-attachments', 'site-media'])
  assert.equal(removedEmail('abc'), 'removed-abc@removed.invalid')
})

// ---------- Switched off ----------
console.log('Switched off')
const service = read('server/services/dataRemoval.service.ts')

await test('the switch is off, and it is the first line of everything that removes', () => {
  assert.match(read('server/utils/standing.ts'), /^export const DATA_REMOVAL_ON: boolean = false$/m)
  assert.match(service, /export async function removeAccountData\(accountId: string\): Promise<AdminDataRemovalDone> \{\r?\n {2}if \(!DATA_REMOVAL_ON\) throw new Error\(OFF\)\r?\n/)
  assert.match(service, /export async function runDataRemoval\(opts: \{ dryRun\?: boolean \} = \{\}\): Promise<AdminDataRemovalRun> \{\r?\n {2}if \(opts\.dryRun !== true && !DATA_REMOVAL_ON\) return /)
  // The second line of each: never on a developer's computer.
  assert.match(service, /\r?\n {2}if \(!DATA_REMOVAL_ON\) throw new Error\(OFF\)\r?\n {2}if \(import\.meta\.dev\) throw new Error\(ON_DEV\)\r?\n/)
  assert.match(service, /\r?\n {2}if \(opts\.dryRun !== true && !DATA_REMOVAL_ON\) return \{[^\n]*\}\r?\n {2}if \(opts\.dryRun !== true && import\.meta\.dev\) return \{[^\n]*\}\r?\n/)
  // Nothing above the removal itself writes, removes a file, touches a login or sends an email.
  const reading = service.slice(0, service.indexOf('// ---------- The removal (switched off) ----------'))
  assert.ok(reading.includes('export async function dataRemovalList'))
  assert.doesNotMatch(reading, /\.(insert|update|upsert|delete|remove|rpc|deleteUser|updateUserById|createUser)\(/)
  assert.doesNotMatch(reading, /sendDataRemovalWarningEmail\(|warnAccount\(|logRemoval\(/)
  // No Stripe, no AI, and the mail service is never spoken to from here.
  assert.doesNotMatch(service, /useStripe|sendMail|sendEmail\(|resend|openrouter|\$fetch/i)
  // The one email this code sends is the warning before a removal. It is taken from the email code by name, and
  // sent in one place: warnAccount, which nothing outside this file can call and which starts with the same two
  // checks as the removal (the switch, the developer's computer).
  assert.deepEqual(service.match(/^import .*email\.service'\r?$/gm).map(line => line.trim()), ['import { jobSiteUrl, sendDataRemovalWarningEmail } from \'./email.service\''])
  assert.deepEqual([...new Set(service.match(/\bsend\w+\(/g))], ['sendDataRemovalWarningEmail('])
  assert.equal(service.match(/sendDataRemovalWarningEmail\(/g).length, 1)
  assert.match(service, /\r?\nasync function warnAccount\(accountId: string, billingUrl: string\): Promise<void> \{\r?\n {2}if \(!DATA_REMOVAL_ON\) throw new Error\(`\$\{OFF\} \$\{NOT_WARNED\}`\)\r?\n {2}if \(import\.meta\.dev\) throw new Error\(`\$\{ON_DEV\} \$\{NOT_WARNED\}`\)\r?\n/)
  assert.equal(service.match(/\bwarnAccount\(/g).length, 2, 'written once, called once')
  const run = service.slice(service.indexOf('export async function runDataRemoval('))
  assert.ok(run.indexOf('await warnAccount(') > run.indexOf('if (dryRun) return result'), 'a trial run answers before any warning is sent')
  assert.ok(run.indexOf('await warnAccount(') > run.indexOf('import.meta.dev'), 'the warnings sit behind the switch and the developer\'s computer')
  assert.ok(run.indexOf('await warnAccount(') < run.indexOf('await removeAccountData('), 'the warnings first, then the removals')
  // The email is sent before it is written down, never the other way round.
  const warning = service.slice(service.indexOf('async function warnAccount('), service.indexOf('export async function runDataRemoval('))
  const [sends, writes] = [warning.indexOf('await sendDataRemovalWarningEmail('), warning.indexOf('await logRemoval(db, \'data.remove_warned\'')]
  assert.ok(sends > 0 && writes > sends, 'send, then write the line')
  assert.equal(service.match(/logRemoval\(db, 'data\.remove_warned'/g).length, 1, 'written down in one place')
  assert.match(service, /^const PER_RUN = 20$/m)
  assert.match(service, /^const WARNINGS_PER_RUN = 50$/m)
})

await test('switched off, nothing is asked of the database at all', async () => {
  newWorld().sealed = true
  await assert.rejects(shipped.removeAccountData('ann'), /Data removal is switched off/)
  for (const opts of [undefined, {}, { dryRun: false }, { dryRun: 'true' }, { dryRun: 1 }]) {
    const run = await shipped.runDataRemoval(opts)
    assert.deepEqual(run, {
      dryRun: false, skipped: 'Data removal is switched off (DATA_REMOVAL_ON in server/utils/standing.ts). Nothing was removed.', due: 0, removed: 0, failed: 0, accounts: [], done: [],
      warnDue: 0, warned: 0, warnFailed: 0, warnings: []
    })
  }
  assert.deepEqual(world.writes, [])
  assert.equal(world.mailAsked, 0)
})

await test('switched off, an account that is due loses nothing', async () => {
  newWorld()
  const before = shot(everyTable(), () => true)
  await assert.rejects(shipped.removeAccountData('ann'), /switched off/)
  assert.equal((await shipped.runDataRemoval()).removed, 0)
  assert.equal(shot(everyTable(), () => true), before)
  assert.equal(world.files[ARTICLE_FILES_BUCKET].size, 10)
  assert.deepEqual(world.writes, [])
})

await test('switched off, no warning email goes out: an email that announces a removal which does not happen would be untrue', async () => {
  // Ann (her 90 dates are over) and Bob (over tomorrow) have not been warned: both are due the email.
  newWorld()
  unwarn('ann', 'bob')
  const before = shot(everyTable(), () => true)
  for (const opts of [undefined, {}, { dryRun: false }, { dryRun: 'true' }, { dryRun: 1 }]) {
    const run = await shipped.runDataRemoval(opts)
    assert.match(run.skipped, /switched off/)
    assert.deepEqual([run.warnDue, run.warned, run.warnFailed, run.warnings], [0, 0, 0, []])
  }
  assert.equal(world.mailAsked, 0, 'no email was even asked for')
  assert.deepEqual(world.sent, [])
  assert.deepEqual(world.writes, [])
  assert.equal(shot(everyTable(), () => true), before, 'and no warning was written down')
})

// ---------- The list ----------
console.log('The list')
await test('the list only reads, and says who is due, who comes due and who is held', async () => {
  newWorld().readOnly = true
  const before = shot(everyTable(), () => true)
  const board = await shipped.dataRemovalList()
  assert.equal(shot(everyTable(), () => true), before)
  assert.deepEqual(world.writes, [])

  assert.equal(board.on, false)
  assert.equal(board.level, 'work')
  assert.equal(board.keptDays, 90)
  assert.equal(board.aheadDays, 30)
  assert.equal(board.cut, false)
  assert.equal(board.ended, ENDED.length)
  assert.equal(board.warningDays, 14)
  // Ann was warned 14 dates ago and her 90 dates are over: due today. Bob was warned too, and his 90th date is tomorrow.
  assert.deepEqual(board.due, [{
    accountId: 'ann', email: 'ann@shop.hk', endedAt: ago(90), removeOn: '2027-03-01', daysLeft: 0,
    counts: { websites: 2, reports: 3, articles: 2, files: 4, connections: 5, people: 4 },
    reason: 'due', warnedAt: ago(14), warn: false
  }])
  assert.deepEqual(board.soon, [{
    accountId: 'bob', email: 'bob@shop.hk', endedAt: ago(89), removeOn: '2027-03-02', daysLeft: 1,
    counts: { websites: 2, reports: 3, articles: 2, files: 4, connections: 5, people: 4 },
    reason: 'kept-days', warnedAt: ago(13), warn: false
  }])
  assert.deepEqual(board.held.map(h => [h.accountId, h.reason]), [['eve', 'no-end-date'], ['dan', 'suspended'], ['fay', 'early-cost']])
  assert.equal(board.held.find(h => h.accountId === 'fay').earlyCostUsd, 0.75)
  assert.equal(board.waiting, 1, 'cat ended 40 days ago')
  assert.equal(board.removed, 1, 'oli')
  assert.deepEqual(Object.fromEntries(board.leftAlone.map(a => [a.reason, a.accounts])), { 'staff': 1, 'unlimited': 1, 'test': 1, 'member': 1, 'no-login': 1 })
  assert.equal(board.neverHadPlan, 1, 'jon')
  assert.equal(world.mailAsked, 0)
})

await test('the list: without its warning email nobody is due, and it says who is due the email', async () => {
  newWorld().readOnly = true
  unwarn('ann', 'bob')
  const board = await shipped.dataRemovalList()
  assert.deepEqual(board.due, [], 'Ann\'s 90 dates are over, and she is not due: nobody told her')
  // Both are listed with the accounts that come due, with the day their data may really go: 14 dates from today at
  // the earliest.
  assert.deepEqual(board.soon.map(r => [r.accountId, r.reason, r.warnedAt, r.warn, r.removeOn, r.daysLeft]), [
    ['ann', 'not-warned', null, true, '2027-03-15', 14],
    ['bob', 'kept-days', null, true, '2027-03-15', 14]
  ])
  // Warned yesterday: still listed, with the 14th date after the warning.
  warnedAgo('ann', 1)
  const later = await shipped.dataRemovalList()
  assert.deepEqual(later.due, [])
  assert.deepEqual(later.soon.map(r => [r.accountId, r.reason, r.warnedAt, r.warn, r.removeOn, r.daysLeft]), [
    ['ann', 'warned', ago(1), false, '2027-03-14', 13],
    ['bob', 'kept-days', null, true, '2027-03-15', 14]
  ])
  // The newest warning is the one that counts.
  warnedAgo('ann', 30)
  assert.equal((await shipped.dataRemovalList()).soon[0].warnedAt, ago(1))
  // The accounts that are held or left alone are never marked for the email, though none of them was ever warned.
  assert.ok(later.held.length === 3 && later.leftAlone.length === 5)
  assert.deepEqual([...later.due, ...later.soon].filter(r => r.warn).map(r => r.accountId), ['bob'])
  assert.deepEqual(world.writes, [])
  assert.equal(world.mailAsked, 0)
})

await test('a trial run answers with the list, removes nothing and sends nothing', async () => {
  newWorld().readOnly = true
  for (const code of [shipped, switchedOn, switchedOnDev]) {
    const run = await code.runDataRemoval({ dryRun: true })
    assert.equal(run.dryRun, true)
    assert.equal(run.skipped, null)
    assert.equal(run.due, 1)
    assert.equal(run.removed, 0)
    assert.deepEqual(run.accounts.map(a => a.accountId), ['ann'])
    assert.deepEqual(run.done, [])
    assert.deepEqual([run.warnDue, run.warned, run.warnFailed, run.warnings], [0, 0, 0, []])
  }
  // With two accounts that are due the warning email: it says who would get it, and sends nothing.
  unwarn('ann', 'bob')
  const before = shot(everyTable(), () => true)
  for (const code of [shipped, switchedOn, switchedOnDev]) {
    const run = await code.runDataRemoval({ dryRun: true })
    assert.deepEqual([run.dryRun, run.skipped, run.due, run.removed, run.failed], [true, null, 0, 0, 0])
    assert.deepEqual(run.accounts, [])
    assert.deepEqual([run.warnDue, run.warned, run.warnFailed], [2, 0, 0])
    assert.deepEqual(run.warnings.map(a => [a.accountId, a.email, a.removeOn]), [['ann', 'ann@shop.hk', '2027-03-15'], ['bob', 'bob@shop.hk', '2027-03-15']])
  }
  assert.equal(shot(everyTable(), () => true), before)
  assert.deepEqual(world.writes, [])
  assert.equal(world.mailAsked, 0)
})

// ---------- Switched on, in a copy of the code, against the stand-in ----------
console.log('Switched on (a copy of the code, the stand-in database)')
const LOG = 'admin_audit_log'
/** Ann's member Mia has a login that was made for the team: it goes with her seat, and so does what hangs on it. */
const notMia = r => r.of !== 'ann-mia'
const others = r => r.of !== 'ann' && notMia(r)
/** The admin log is the one table a removal adds to: what it gets is checked line by line. */
const butTheLog = () => everyTable().filter(t => t !== LOG)
const logOf = who => world.tables[LOG].filter(r => r.target_user_id === who).map(r => r.action)

await test('level "work": exactly its tables, only the account that is due, nothing that is kept', async () => {
  newWorld()
  const work = tablesRemovedAt('work')
  const untouched = everyTable().filter(t => !work.includes(t) && t !== LOG)
  const keptBefore = shot(untouched, notMia)
  const othersBefore = shot(butTheLog(), others)
  const annLogin = JSON.stringify(world.users.ann)

  const run = await switchedOn.runDataRemoval()
  assert.equal(run.skipped, null)
  assert.deepEqual([run.due, run.removed, run.failed], [1, 1, 0])
  assert.deepEqual(run.accounts.map(a => a.accountId), ['ann'])

  // Every table of the level was written to, and no other (the admin log gets its two lines).
  assert.deepEqual([...written()].sort(), [...work, LOG].sort())
  assert.deepEqual(world.writes.filter(w => w.endsWith(LOG)), [`insert ${LOG}`, `insert ${LOG}`])
  assert.ok(world.writes.every(w => !/^(update|delete) /.test(w) || work.includes(w.split(' ')[1])))
  assert.deepEqual(world.writes.filter(w => w.startsWith('update ')), ['update account_members', 'update account_members'], 'two seats were turned off')
  assert.equal(world.writes[0], `insert ${LOG}`, 'the log is written before anything goes')
  assert.equal(world.writes.at(-1), `insert ${LOG}`)

  // The books, the numbers and the unsure tables are as they were, row for row. (The one row that went without
  // being named: the profile of the team member whose login was deleted. It was theirs, and the database takes it.)
  assert.equal(shot(untouched, notMia), keptBefore)
  assert.deepEqual(world.tables.profiles.filter(r => r.id === 'ann-mia'), [])
  for (const table of ['subscriptions', 'billing_events', 'credit_ledger', 'credit_balances', 'plan_switches', 'ai_usage', 'ai_usage_daily', 'cancel_feedback', 'site_reviews', 'support_tickets', 'site_code_consent', 'audit_log', 'profiles', 'account_settings', 'workspaces']) {
    assert.ok(rowsOf('ann', table).length > 0, `${table} still has ann's rows`)
  }
  // Every other account is as it was, bob (due tomorrow) included.
  assert.equal(shot(butTheLog(), others), othersBefore)

  // Ann's work is gone. What is left of the team: her own seat, and the seat of the member whose login holds a review, turned off.
  for (const table of work.filter(t => t !== 'account_members')) assert.deepEqual(rowsOf('ann', table), [], table)
  assert.deepEqual(rowsOf('ann', 'account_members').map(r => [r.user_id, r.role, r.status]), [['ann', 'owner', 'active'], ['ann-max', 'editor', 'disabled'], ['ann-moe', 'editor', 'disabled']])
  assert.deepEqual(world.writes.filter(w => w.includes('-login ')), ['delete-login ann-mia'])
  assert.ok(!world.users['ann-mia'] && world.users['ann-max'] && world.users['ann-moe'])
  // Ann's login is untouched: she can sign in and start again.
  assert.equal(JSON.stringify(world.users.ann), annLogin)

  // Her pictures are gone, the one no row named included. Nobody else's, and never a path outside her folder.
  const pictures = [...world.files[ARTICLE_FILES_BUCKET]]
  assert.deepEqual(pictures.filter(p => p.startsWith('ann/')), [])
  assert.equal(pictures.filter(p => p.startsWith('bob/')).length, 5)
  assert.ok(world.files[AVATAR_FILES_BUCKET].has('ann') && !world.files[AVATAR_FILES_BUCKET].has('ann-mia') && world.files[AVATAR_FILES_BUCKET].has('ann-max'))

  // Nobody was due a warning email, and none went out.
  assert.deepEqual([run.warnDue, run.warned, run.warnFailed, run.warnings], [0, 0, 0, []])
  assert.equal(world.mailAsked, 0)

  // The log says what went (its first line is the warning email she had 14 dates ago).
  assert.deepEqual(logOf('ann'), ['data.remove_warned', 'data.remove_started', 'data.removed'])
  const done = run.done[0]
  assert.deepEqual({ ...done, rows: undefined }, { accountId: 'ann', level: 'work', endedAt: ago(90), rows: undefined, files: 6, loginsDeleted: 1, seatsTurnedOff: 2 })
  assert.deepEqual(done.rows, {
    account_members: 2, google_connections: 1, site_connections: 2, social_accounts: 1, site_business_locations: 1, social_posts: 2, articles: 2,
    content_readings: 1, site_content_profiles: 2, brand_profiles: 1, brand_facts: 2, brand_rules: 1, brand_markets: 2, brand_suggestions: 1, brand_ai_jobs: 2, brand_pictures: 1, campaigns: 1, campaign_photos: 1, campaign_network_pictures: 1, campaign_templates: 1, brand_posts: 2, brands: 2, mention_checks: 1, pr_outreach_drafts: 1, pr_opportunities: 2, ai_citation_sources: 2,
    scan_pages: 6, ai_mentions: 2, scans: 3, site_fix_status: 2, site_insights: 2, sites: 2
  })
  assert.deepEqual(world.tables[LOG].find(r => r.action === 'data.removed' && r.target_user_id === 'ann').detail.rows, done.rows)

  // A second run finds nothing to do: what was removed is not due again.
  world.writes = []
  const again = await switchedOn.runDataRemoval()
  assert.deepEqual([again.due, again.removed, again.failed], [0, 0, 0])
  assert.deepEqual(world.writes, [])
  assert.equal((await switchedOn.dataRemovalList()).removed, 2)
})

await test('an account that is not due is refused, whoever asks', async () => {
  newWorld()
  const before = shot(everyTable(), () => true)
  const why = { bob: 'kept-days', cat: 'kept-days', dan: 'suspended', eve: 'no-end-date', fay: 'early-cost', gus: 'staff', hal: 'unlimited', ivy: 'test', lee: 'member', ned: 'no-login', oli: 'removed', jon: 'no-plan', kim: 'running', 'ann-mia': 'member', 'nobody': 'no-login' }
  for (const [who, reason] of Object.entries(why)) {
    await assert.rejects(switchedOn.removeAccountData(who), new RegExp(`account ${who} is not due \\(${reason}\\)`), who)
  }
  assert.deepEqual(world.writes, [])
  assert.equal(shot(everyTable(), () => true), before)
})

await test('an account without its warning email, or warned fewer than 14 dates ago, is refused, whoever asks', async () => {
  newWorld()
  // Ann's 90 dates are over. Nobody told her: refused.
  unwarn('ann')
  const before = shot(everyTable(), () => true)
  await assert.rejects(switchedOn.removeAccountData('ann'), /account ann is not due \(not-warned\)/)
  assert.equal(shot(everyTable(), () => true), before)
  // Told 13 dates ago: refused.
  warnedAgo('ann', 13)
  await assert.rejects(switchedOn.removeAccountData('ann'), /account ann is not due \(warned\)/)
  // Told before her plan ended (a warning from an earlier end): refused.
  unwarn('ann')
  warnedAgo('ann', 91)
  await assert.rejects(switchedOn.removeAccountData('ann'), /account ann is not due \(not-warned\)/)
  // A line of another kind in the log is no warning.
  unwarn('ann')
  world.tables[LOG].push({ of: 'ann', id: ++world.seq, action: 'data.remove_started', target_user_id: 'ann', detail: { level: 'work' }, created_at: ago(20) })
  await assert.rejects(switchedOn.removeAccountData('ann'), /account ann is not due \(not-warned\)/)
  // And a warning that went to somebody else is not hers.
  warnedAgo('bob', 20)
  await assert.rejects(switchedOn.removeAccountData('ann'), /account ann is not due \(not-warned\)/)
  assert.deepEqual(world.writes, [])
  assert.equal(world.mailAsked, 0, 'removeAccountData never sends an email')
  for (const table of tablesRemovedAt('work')) assert.ok(rowsOf('ann', table).length > 0, table)
  // Told 14 dates ago: due.
  warnedAgo('ann', 14)
  assert.equal((await switchedOn.removeAccountData('ann')).accountId, 'ann')
})

await test('an account that came back after the list was made keeps everything', async () => {
  newWorld()
  const board = await switchedOn.dataRemovalList()
  assert.deepEqual(board.due.map(a => a.accountId), ['ann'])
  // She starts a plan again before the run reaches her.
  Object.assign(world.tables.subscriptions.find(r => r.user_id === 'ann'), { status: 'active', current_period_end: ago(-30) })
  world.tables.billing_events.push({ of: 'ann', id: 'id-9999', user_id: 'ann', type: 'subscribed', created_at: new Date(NOW).toISOString() })
  const before = shot(everyTable(), () => true)
  await assert.rejects(switchedOn.removeAccountData('ann'), /is not due \(running\)/)
  assert.deepEqual(world.writes, [])
  assert.equal(shot(everyTable(), () => true), before)
})

await test('an account that comes back while its removal runs keeps everything it made', async () => {
  newWorld()
  // The plan starts again in the very moment the last of the keys goes.
  world.onWrite = (table, op) => {
    if (table !== 'site_business_locations' || op !== 'delete') return
    Object.assign(world.tables.subscriptions.find(r => r.user_id === 'ann'), { status: 'active', current_period_end: ago(-30) })
    world.tables.billing_events.push({ of: 'ann', id: 'id-9999', user_id: 'ann', type: 'subscribed', created_at: new Date(NOW).toISOString() })
  }
  const run = await quiet(() => switchedOn.runDataRemoval())
  assert.deepEqual([run.due, run.removed, run.failed], [1, 0, 1])
  for (const table of ['sites', 'scans', 'scan_pages', 'articles', 'social_posts', 'content_readings', 'site_content_profiles', 'pr_opportunities', 'site_fix_status']) assert.ok(rowsOf('ann', table).length > 0, table)
  assert.equal([...world.files[ARTICLE_FILES_BUCKET]].filter(p => p.startsWith('ann/')).length, 5)
  assert.deepEqual(logOf('ann'), ['data.remove_warned', 'data.remove_started', 'data.remove_stopped'], 'the log says what was already gone')
  assert.deepEqual(world.tables[LOG].at(-1).detail.rows, { account_members: 2, google_connections: 1, site_connections: 2, social_accounts: 1, site_business_locations: 1 })
})

await test('without its line in the log, nothing is removed', async () => {
  newWorld()
  world.onWrite = table => (table === LOG ? 'the log is full' : undefined)
  const before = shot(everyTable(), () => true)
  await assert.rejects(switchedOn.removeAccountData('ann'), /write data\.remove_started into the admin log: the log is full/)
  assert.deepEqual(world.writes, [`insert ${LOG}`])
  assert.equal(shot(everyTable(), () => true), before)
  assert.equal(world.files[ARTICLE_FILES_BUCKET].size, 10)
})

await test('a removal that was cut short is done again from where it stopped', async () => {
  newWorld()
  world.onWrite = (table, op) => (table === 'scans' && op === 'delete' ? 'connection lost' : undefined)
  const cut = await quiet(() => switchedOn.runDataRemoval())
  assert.deepEqual([cut.removed, cut.failed], [0, 1])
  assert.deepEqual(logOf('ann'), ['data.remove_warned', 'data.remove_started'])
  assert.equal(rowsOf('ann', 'scans').length, 3)
  assert.equal(rowsOf('ann', 'articles').length, 0)
  world.onWrite = null
  const run = await switchedOn.runDataRemoval()
  assert.deepEqual([run.due, run.removed, run.failed], [1, 1, 0])
  for (const table of tablesRemovedAt('work').filter(t => t !== 'account_members')) assert.deepEqual(rowsOf('ann', table), [], table)
  assert.deepEqual(logOf('ann'), ['data.remove_warned', 'data.remove_started', 'data.remove_started', 'data.removed'])
})

await test('level "all": the same, and who the person is. The login is emptied, never deleted, and the books stay', async () => {
  newWorld()
  // Oli's data went at this level already (the next test is about one that went at "work").
  world.tables[LOG].find(r => r.target_user_id === 'oli').detail.level = 'all'
  // Ann's warning email was written for this level: it told her that her name, her address and her login go too.
  // (One written for "work" counts for nothing here: the test after this one.)
  world.tables[LOG].find(r => r.action === 'data.remove_warned' && r.target_user_id === 'ann').detail.level = 'all'
  const all = tablesRemovedAt('all')
  const untouched = everyTable().filter(t => !all.includes(t) && t !== LOG)
  const keptBefore = shot(untouched, notMia)
  const othersBefore = shot(butTheLog(), others)

  assert.equal((await switchedOnAll.dataRemovalList()).level, 'all')
  const run = await switchedOnAll.runDataRemoval()
  assert.deepEqual([run.due, run.removed, run.failed], [1, 1, 0])
  assert.deepEqual([...written()].sort(), [...all, LOG].sort())
  assert.equal(shot(untouched, notMia), keptBefore)
  assert.equal(shot(butTheLog(), others), othersBefore)

  // The rows that say who she is stay, emptied. What the sales numbers by country read stays.
  assert.deepEqual(rowsOf('ann', 'profiles').filter(r => r.id === 'ann'), [{ of: 'ann', id: 'ann', full_name: null }])
  assert.deepEqual(rowsOf('ann', 'account_settings'), [{ of: 'ann', account_id: 'ann', business_name: '', brand_voice: '', report_recipients: [], country: 'HK', industry: 'retail', language: 'en', timezone: 'Asia/Hong_Kong' }])
  assert.deepEqual(rowsOf('ann', 'workspaces').map(r => r.name), ['My workspace'])
  for (const table of ['brands', 'brand_profiles', 'brand_facts', 'brand_rules', 'brand_markets', 'brand_suggestions', 'brand_ai_jobs', 'brand_pictures', 'campaigns', 'campaign_photos', 'campaign_network_pictures', 'campaign_templates', 'brand_posts']) assert.deepEqual(rowsOf('ann', table), [], table)
  const seat = rowsOf('ann', 'account_members').find(r => r.role === 'owner')
  assert.deepEqual([seat.email, seat.name], ['removed-ann@removed.invalid', null])
  assert.ok(!world.files[AVATAR_FILES_BUCKET].has('ann'))

  // The login: still there (the books hang on it), with nothing of her left and no way in.
  assert.deepEqual(world.writes.filter(w => w.includes('-login ')), ['delete-login ann-mia', 'update-login ann'])
  assert.equal(world.users.ann.email, 'removed-ann@removed.invalid')
  assert.deepEqual(world.users.ann.user_metadata, {})
  assert.equal(world.users.ann.ban_duration, '876000h')
  assert.ok(world.users.ann.password.length >= 40)
  for (const table of ['subscriptions', 'billing_events', 'credit_ledger', 'credit_balances', 'plan_switches', 'discount_redemptions', 'stripe_balance_txns']) assert.ok(rowsOf('ann', table).length > 0, table)
  assert.equal(run.done[0].level, 'all')
  assert.equal(world.tables[LOG].at(-1).detail.level, 'all')

  // Not due again, at either level.
  assert.deepEqual((await switchedOnAll.runDataRemoval()).due, 0)
  assert.deepEqual((await switchedOn.runDataRemoval()).due, 0)
})

await test('what was removed at "work" is written to again once "all" is chosen, and is due 14 dates after that email', async () => {
  newWorld()
  await switchedOn.runDataRemoval()
  assert.deepEqual((await switchedOn.dataRemovalList()).due, [])
  // Oli's went at "work" long ago, Ann's a moment ago: both still have a name and a login that say who they are.
  // The email each of them had was written for "work" and said "your login stays": it counts for nothing at "all".
  // Nothing more goes until the email of "all" has gone out and is 14 dates old.
  const board = await switchedOnAll.dataRemovalList()
  assert.deepEqual(board.due, [])
  const again = board.soon.filter(a => ['oli', 'ann'].includes(a.accountId))
  assert.deepEqual(again.map(a => [a.accountId, a.reason, a.warn, a.warnedAt]).sort(), [['ann', 'not-warned', true, null], ['oli', 'not-warned', true, null]])
  assert.deepEqual(again.find(a => a.accountId === 'ann').counts, { websites: 0, reports: 0, articles: 0, files: 0, connections: 0, people: 2 })
  await assert.rejects(switchedOnAll.removeAccountData('ann'), /is not due \(not-warned\)/)

  // The email of "all", 13 dates old: still not due. 14 dates old: due.
  const warnedForAll = days => { for (const who of ['oli', 'ann']) world.tables[LOG].push({ of: who, id: ++world.seq, action: 'data.remove_warned', target_user_id: who, detail: { level: 'all' }, created_at: ago(days) }) }
  warnedForAll(13)
  assert.deepEqual((await switchedOnAll.dataRemovalList()).due, [])
  for (const line of world.tables[LOG].filter(r => r.action === 'data.remove_warned' && r.detail.level === 'all')) world.tables[LOG].splice(world.tables[LOG].indexOf(line), 1)
  warnedForAll(14)
  assert.deepEqual((await switchedOnAll.dataRemovalList()).due.map(a => a.accountId).sort(), ['ann', 'oli'])
})

// ---------- The warning email ----------
console.log('The warning email (a copy of the code, the stand-in database and a stand-in mail service)')
const WARNED = 'data.remove_warned'
const warnedLines = who => world.tables[LOG].filter(r => r.action === WARNED && r.target_user_id === who)
const LANGUAGES = ['zh-tw', 'zh-cn', 'jp', 'kr', 'th', 'ms', 'vi', 'id', 'tl']
const phrasesOf = lang => JSON.parse(read(`i18n/phrases/${lang}.json`))
const longDay = (at, lang) => new Date(at).toLocaleDateString(lang ? uiLanguageTag(lang) : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const SAYS = {
  title: 'Your PostingExpress.ai data will be deleted on {date}',
  ended: 'Your PostingExpress.ai plan ended on {ended}. Under our Cancellation Policy, we keep your account data for {days} days after a plan ends, in case you come back.',
  when: 'On {date} we will delete this data. This cannot be undone.',
  whatWork: 'What will be deleted: your websites, your scan reports, your articles and their pictures, your social posts, your connections to Google, to your blog and to social networks, your team, and everything else you made in your dashboard.',
  staysWork: 'Your login and your billing history stay, so you can still log in and start again.',
  whatAll: 'What will be deleted: your websites, your scan reports, your articles and their pictures, your social posts, your connections to Google, to your blog and to social networks, your team, everything else you made in your dashboard, and also your name, your email address and your login.',
  staysAll: 'After that you can no longer log in to this account. Your invoices and payment history are kept, as the law requires.',
  keep: 'To keep your data, start a plan before {date}.'
}

await test('the email goes out first, then its line in the log, and the data is due 14 dates later, not before', async () => {
  newWorld()
  unwarn('ann', 'bob')
  const rest = shot(butTheLog(), () => true)
  const run = await switchedOn.runDataRemoval()
  assert.deepEqual([run.skipped, run.due, run.removed, run.failed], [null, 0, 0, 0], 'nobody is due: nobody was told')
  assert.deepEqual([run.warnDue, run.warned, run.warnFailed], [2, 2, 0])
  assert.deepEqual(run.warnings.map(a => a.accountId), ['ann', 'bob'])
  // For each: the email, then the line. Nothing else was written, and no row of any other table changed.
  assert.deepEqual(world.writes, ['send-email ann@shop.hk', `insert ${LOG}`, 'send-email bob@shop.hk', `insert ${LOG}`])
  assert.equal(shot(butTheLog(), () => true), rest)
  assert.equal(world.files[ARTICLE_FILES_BUCKET].size, 10)

  // The line, written like the other lines of the removal.
  assert.equal(warnedLines('ann').length, 1)
  assert.deepEqual({ ...warnedLines('ann')[0], id: 0, created_at: '' }, {
    id: 0, created_at: '', actor_id: null, actor_email: 'Data removal (automatic)', actor_role: 'system', action: WARNED, target_user_id: 'ann',
    detail: { level: 'work', endedAt: ago(90), removeOn: '2027-03-15', language: 'en' }
  })
  assert.deepEqual(warnedLines('bob')[0].detail, { level: 'work', endedAt: ago(89), removeOn: '2027-03-15', language: 'en' })

  // The email: to the address of the owner's login, from the support address, with the day and the way back.
  const [toAnn, toBob] = world.sent
  assert.deepEqual([toAnn.to, toBob.to], [['ann@shop.hk'], ['bob@shop.hk']])
  assert.equal(toAnn.from, 'PostingExpress.ai <support@postingexpress.ai>')
  assert.equal(toAnn.reply_to, 'support@postingexpress.ai')
  assert.equal(toAnn.subject, 'Your PostingExpress.ai data will be deleted on 15 March 2027')
  for (const body of [toAnn.text, toAnn.html]) {
    assert.ok(body.includes('Hi ann,'))
    assert.ok(body.includes('Your PostingExpress.ai plan ended on 1 December 2026. Under our Cancellation Policy, we keep your account data for 90 days after a plan ends'))
    assert.ok(body.includes('On 15 March 2027 we will delete this data. This cannot be undone.'))
    assert.ok(body.includes(SAYS.whatWork) && body.includes(SAYS.staysWork))
    assert.ok(body.includes('To keep your data, start a plan before 15 March 2027.'))
    assert.ok(body.includes('https://www.postingexpress.ai/app/billing'))
  }
  assert.ok(toBob.text.includes('Your PostingExpress.ai plan ended on 2 December 2026.'))

  // The same moment, once more: nobody is written to twice, and nobody is due.
  world.writes = []
  const again = await switchedOn.runDataRemoval()
  assert.deepEqual([again.due, again.removed, again.warnDue, again.warned, again.warnFailed], [0, 0, 0, 0, 0])
  assert.deepEqual(world.writes, [])
  assert.equal(world.sent.length, 2)

  const clock = Date.now
  try {
    // 13 dates after the email: still not due, for the list, for a run, and for whoever asks.
    Date.now = () => NOW + 13 * DAY
    const board = await switchedOn.dataRemovalList()
    assert.deepEqual(board.due, [])
    assert.deepEqual(board.soon.map(r => [r.accountId, r.reason, r.removeOn, r.daysLeft, r.warn]), [['ann', 'warned', '2027-03-15', 1, false], ['bob', 'warned', '2027-03-15', 1, false]])
    await assert.rejects(switchedOn.removeAccountData('ann'), /account ann is not due \(warned\)/)
    const early = await switchedOn.runDataRemoval()
    assert.deepEqual([early.due, early.removed, early.warnDue], [0, 0, 0])
    assert.deepEqual(world.writes, [])
    // 14 dates after: due, on the day the email named.
    Date.now = () => NOW + 14 * DAY
    const later = await switchedOn.runDataRemoval()
    assert.deepEqual([later.due, later.removed, later.failed, later.warnDue, later.warned], [2, 2, 0, 0, 0])
    assert.deepEqual(logOf('ann'), [WARNED, 'data.remove_started', 'data.removed'])
    assert.deepEqual(logOf('bob'), [WARNED, 'data.remove_started', 'data.removed'])
    assert.deepEqual(rowsOf('ann', 'sites'), [])
    assert.equal(world.sent.length, 2, 'the removal itself sends nothing')
  } finally {
    Date.now = clock
  }
})

await test('an email that cannot be sent writes no line, and is tried again by the next run', async () => {
  newWorld()
  unwarn('ann', 'bob')
  const before = shot(everyTable(), () => true)
  world.mailBroken = true
  const failed = await quiet(() => switchedOn.runDataRemoval())
  assert.deepEqual([failed.due, failed.removed, failed.warnDue, failed.warned, failed.warnFailed, failed.warnings], [0, 0, 2, 0, 2, []])
  assert.equal(world.mailAsked, 2)
  assert.deepEqual(world.sent, [])
  assert.deepEqual(world.writes, [], 'nothing was written down')
  assert.equal(shot(everyTable(), () => true), before)
  // So nobody counts as warned, and nobody is due.
  assert.deepEqual((await switchedOn.dataRemovalList()).soon.map(r => [r.accountId, r.warnedAt, r.warn]), [['ann', null, true], ['bob', null, true]])
  world.mailBroken = false
  const next = await switchedOn.runDataRemoval()
  assert.deepEqual([next.warnDue, next.warned, next.warnFailed], [2, 2, 0])
  assert.deepEqual(world.sent.map(m => m.to[0]), ['ann@shop.hk', 'bob@shop.hk'])
  assert.deepEqual([warnedLines('ann').length, warnedLines('bob').length], [1, 1])
})

await test('an email that went out and could not be written down counts as failed, is said loudly, and is sent again: no data goes meanwhile', async () => {
  newWorld()
  unwarn('ann', 'bob')
  const before = shot(everyTable(), () => true)
  world.onWrite = table => (table === LOG ? 'the log is full' : undefined)
  const { result, said } = await heard(() => switchedOn.runDataRemoval())
  assert.deepEqual([result.due, result.removed, result.warnDue, result.warned, result.warnFailed, result.warnings], [0, 0, 2, 0, 2, []])
  assert.deepEqual(world.sent.map(m => m.to[0]), ['ann@shop.hk', 'bob@shop.hk'], 'the emails did go out')
  for (const who of ['ann', 'bob']) assert.ok(said.some(line => line.includes(`THE WARNING EMAIL WENT OUT TO ACCOUNT ${who} BUT COULD NOT BE WRITTEN INTO THE ADMIN LOG`) && line.includes('the log is full')), who)
  // The email is never written down before it is sent: each line was tried after its email.
  assert.deepEqual(world.writes, ['send-email ann@shop.hk', `insert ${LOG}`, 'send-email bob@shop.hk', `insert ${LOG}`])
  assert.equal(shot(everyTable(), () => true), before, 'no line, and nothing removed')
  // Without a line nobody is due, however long it lasts.
  const clock = Date.now
  try {
    Date.now = () => NOW + 60 * DAY
    assert.deepEqual((await switchedOn.dataRemovalList()).due, [])
    await assert.rejects(switchedOn.removeAccountData('ann'), /account ann is not due \(not-warned\)/)
  } finally {
    Date.now = clock
  }
  // The next run sends a second email (the lesser harm), and the 14 dates count from that one.
  world.onWrite = null
  const next = await switchedOn.runDataRemoval()
  assert.deepEqual([next.due, next.removed, next.warnDue, next.warned, next.warnFailed], [0, 0, 2, 2, 0])
  assert.equal(world.sent.length, 4)
  assert.deepEqual((await switchedOn.dataRemovalList()).soon.map(r => [r.accountId, r.reason, r.removeOn]), [['ann', 'warned', '2027-03-15'], ['bob', 'kept-days', '2027-03-15']])
})

await test('an account that came back after the list was made gets no email', async () => {
  newWorld()
  unwarn('ann', 'bob')
  // Bob starts a plan again in the moment Ann's email goes out.
  world.onMail = (to) => {
    if (to !== 'ann@shop.hk') return
    Object.assign(world.tables.subscriptions.find(r => r.user_id === 'bob'), { status: 'active', current_period_end: ago(-30) })
    world.tables.billing_events.push({ of: 'bob', id: 'id-9998', user_id: 'bob', type: 'subscribed', created_at: new Date(NOW).toISOString() })
  }
  const { result, said } = await heard(() => switchedOn.runDataRemoval())
  assert.deepEqual([result.warnDue, result.warned, result.warnFailed], [2, 1, 1])
  assert.deepEqual(result.warnings.map(a => a.accountId), ['ann'])
  assert.deepEqual(world.sent.map(m => m.to[0]), ['ann@shop.hk'])
  assert.ok(said.some(line => /account bob is not due a warning \(running\)\. No warning email was sent\./.test(line)))
  assert.deepEqual(warnedLines('bob'), [])
})

await test('an account that is held or left alone is never sent the email', async () => {
  // Nobody in this world has ever been warned, and every ended account but Cat ended 89 dates ago or more.
  newWorld()
  unwarn(...ENDED)
  // Bob is suspended the day before his 90th date: inside the 90 dates he still reads "kept-days", and is not written to.
  world.tables.account_suspensions.push({ of: 'bob', account_id: 'bob', reason: 'dispute' })
  const board = await switchedOn.dataRemovalList()
  assert.deepEqual([...board.due, ...board.soon].map(r => [r.accountId, r.reason, r.warn]), [['ann', 'not-warned', true], ['bob', 'kept-days', false]])
  assert.deepEqual(board.held.map(h => h.accountId), ['eve', 'dan', 'fay'])
  const run = await switchedOn.runDataRemoval()
  assert.deepEqual([run.due, run.removed, run.warnDue, run.warned, run.warnFailed], [0, 0, 1, 1, 0])
  // Only Ann: not the suspended (Bob, Dan), not the one without an end date (Eve), not the one with early cost
  // (Fay), not staff (Gus), not the testing account (Hal), not the test account (Ivy), not the team member (Lee), not
  // the one whose login cannot be read (Ned), not the one whose data is gone (Oli), not the one who ended 40 dates
  // ago (Cat), not the one who never had a plan (Jon), and not the one whose plan runs (Kim).
  assert.deepEqual(world.sent.map(m => m.to[0]), ['ann@shop.hk'])
  assert.deepEqual(world.tables[LOG].filter(r => r.action === WARNED).map(r => r.target_user_id), ['ann'])
  assert.equal(world.mailAsked, 1)
})

await test('the owner\'s name and language cannot be read: no email, and the next run tries again', async () => {
  newWorld()
  unwarn('bob')
  world.away = table => table === 'profiles'
  const { result, said } = await heard(() => switchedOn.runDataRemoval())
  assert.deepEqual([result.warnDue, result.warned, result.warnFailed], [1, 0, 1])
  assert.ok(said.some(line => line.includes('read the owner\'s name and language: the database is away')))
  assert.equal(world.mailAsked, 0)
  assert.deepEqual(warnedLines('bob'), [])
  world.away = null
  assert.equal((await switchedOn.runDataRemoval()).warned, 1)
})

await test('without the website\'s address the email would have no way back in it: none is sent', async () => {
  newWorld()
  unwarn('ann', 'bob')
  runtime.siteUrl = ''
  try {
    const { result, said } = await heard(() => switchedOn.runDataRemoval())
    assert.deepEqual([result.warnDue, result.warned, result.warnFailed], [2, 0, 2])
    assert.deepEqual(said.length, 1)
    assert.match(said[0], /NUXT_SITE_URL is missing.*No warning email was sent\./)
  } finally {
    runtime.siteUrl = 'https://www.postingexpress.ai'
  }
  assert.equal(world.mailAsked, 0)
  assert.deepEqual(world.writes, [])
})

await test('a run sends 50 warning emails at most, and the rest wait for the next run', async () => {
  newWorld()
  unwarn('ann', 'bob')
  const many = Array.from({ length: 58 }, (_, i) => `w${String(i + 1).padStart(2, '0')}`)
  for (const who of many) world.account(who, 'canceled', [['trial_started', 160], ['subscribed', 153], ['canceled', 95]])
  const first = await switchedOn.runDataRemoval()
  assert.deepEqual([first.due, first.removed, first.warnDue, first.warned, first.warnFailed], [0, 0, 60, 50, 0])
  assert.equal(world.sent.length, 50)
  assert.equal(first.warnings.length, 50)
  const second = await switchedOn.runDataRemoval()
  assert.deepEqual([second.warnDue, second.warned, second.warnFailed], [10, 10, 0])
  assert.equal(world.sent.length, 60)
  // Everybody once, nobody twice.
  assert.deepEqual(world.sent.map(m => m.to[0]).sort(), [...many, 'ann', 'bob'].map(who => `${who}@shop.hk`).sort())
  for (const who of [...many, 'ann', 'bob']) assert.equal(warnedLines(who).length, 1, who)
  assert.deepEqual((await switchedOn.runDataRemoval()).warnDue, 0)
})

await test('a reader of Japanese gets it in Japanese, and at level "all" it says that the login goes too', async () => {
  newWorld()
  unwarn('bob')
  // The emails the others had were written for this level (one written for "work" would count for nothing here,
  // and they would be written to again).
  for (const line of world.tables[LOG].filter(r => r.action === WARNED)) line.detail.level = 'all'
  world.tables.profiles.find(r => r.id === 'bob').ui_language = 'jp'
  const run = await switchedOnAll.runDataRemoval()
  assert.deepEqual([run.warnDue, run.warned, run.warnFailed, run.failed], [1, 1, 0, 0])
  const jp = phrasesOf('jp')
  const fill = (english, values) => globalThis.fillPhrase(jp[english], values)
  assert.equal(world.sent.length, 1)
  const [mail] = world.sent
  assert.deepEqual(mail.to, ['bob@shop.hk'])
  const date = longDay('2027-03-15', 'jp')
  assert.equal(mail.subject, fill(SAYS.title, { date }))
  assert.notEqual(mail.subject, 'Your PostingExpress.ai data will be deleted on 15 March 2027')
  for (const sentence of [fill(SAYS.ended, { ended: longDay(ago(89), 'jp'), days: 90 }), fill(SAYS.when, { date }), fill(SAYS.whatAll), fill(SAYS.staysAll), fill(SAYS.keep, { date })]) {
    assert.ok(mail.text.includes(sentence), sentence)
  }
  assert.ok(!mail.text.includes(fill(SAYS.staysWork)), 'at this level the login does not stay')
  assert.deepEqual(warnedLines('bob')[0].detail, { level: 'all', endedAt: ago(89), removeOn: '2027-03-15', language: 'jp' })
})

await test('the email names the day, what is deleted and what stays, and differs by level', async () => {
  newWorld()
  const mail = { to: 'ann@shop.hk', name: 'Ann <b>', level: 'work', endedAt: '2026-12-01T23:30:00.000Z', removeOn: '2027-03-15', keptDays: 90, billingUrl: 'https://www.postingexpress.ai/app/billing' }
  await sendDataRemovalWarningEmail(undefined, mail)
  await sendDataRemovalWarningEmail(undefined, { ...mail, level: 'all', name: null })
  const [work, all] = world.sent
  const lines = (hello, what, stays) => [
    hello, '',
    'Your PostingExpress.ai data will be deleted on 15 March 2027', '',
    'Your PostingExpress.ai plan ended on 1 December 2026. Under our Cancellation Policy, we keep your account data for 90 days after a plan ends, in case you come back.', '',
    'On 15 March 2027 we will delete this data. This cannot be undone.', '',
    what, stays, '',
    'To keep your data, start a plan before 15 March 2027.', 'https://www.postingexpress.ai/app/billing', '',
    'Questions? Write to support@postingexpress.ai.', '',
    'The PostingExpress.ai team'
  ].join('\n')
  // Word for word, at each level.
  assert.equal(work.text, lines('Hi Ann <b>,', SAYS.whatWork, SAYS.staysWork))
  assert.equal(all.text, lines('Hi,', SAYS.whatAll, SAYS.staysAll))
  for (const sent of [work, all]) {
    assert.equal(sent.subject, 'Your PostingExpress.ai data will be deleted on 15 March 2027')
    assert.deepEqual([sent.to, sent.from, sent.reply_to], [['ann@shop.hk'], 'PostingExpress.ai <support@postingexpress.ai>', 'support@postingexpress.ai'])
    for (const body of [sent.text, sent.html]) {
      // No exclamation mark, no code word, no mark for bold, and no value that was never filled in.
      assert.ok(!/[!！]|\bmodules?\b|\*\*|undefined|null|NaN|Invalid|\{\w+\}/i.test(body.replace(/<!--.*?-->/g, '')), body)
      assert.ok(body.includes('15 March 2027') && body.includes('1 December 2026') && body.includes('90 days') && body.includes('This cannot be undone.'))
      assert.ok(body.includes('support@postingexpress.ai'))
    }
    // One button, to Plan & billing: the one page an account whose plan has ended can open.
    assert.equal(sent.html.match(/<a /g).length, 1)
    assert.match(sent.html, /<a href="https:\/\/www\.postingexpress\.ai\/app\/billing"[^>]*>Choose my plan<\/a>/)
  }
  // What goes and what stays is said for the level in force, and only for that one.
  for (const body of [work.text, work.html]) {
    assert.ok(body.includes(SAYS.whatWork) && body.includes(SAYS.staysWork))
    assert.ok(!body.includes('your name, your email address and your login') && !body.includes('as the law requires') && !body.includes('no longer log in'))
  }
  for (const body of [all.text, all.html]) {
    assert.ok(body.includes(SAYS.whatAll) && body.includes(SAYS.staysAll))
    assert.ok(!body.includes('you can still log in') && !body.includes(SAYS.whatWork))
  }
  for (const said of ['websites', 'scan reports', 'articles and their pictures', 'connections to Google, to your blog and to social networks', 'your team']) {
    assert.ok(SAYS.whatWork.includes(said) && SAYS.whatAll.includes(said), said)
  }
  // A name cannot put HTML in the email.
  assert.ok(work.html.includes('Hi Ann &lt;b&gt;,') && !work.html.includes('Ann <b>'))
  // The level the website ships with is the one the email speaks of by default: the rules and the email agree.
  assert.equal(DATA_REMOVAL_LEVEL, 'work')
  // A date that cannot be read never reaches a customer.
  const asked = world.mailAsked
  await assert.rejects(sendDataRemovalWarningEmail(undefined, { ...mail, removeOn: 'soon' }), /a date of the email cannot be read/)
  await assert.rejects(sendDataRemovalWarningEmail(undefined, { ...mail, endedAt: '' }), /a date of the email cannot be read/)
  assert.equal(world.mailAsked, asked)
})

await test('every sentence of the email is in the nine languages', async () => {
  const source = read('server/services/email.service.ts')
  const start = source.indexOf('export async function sendDataRemovalWarningEmail(')
  const body = source.slice(start, source.indexOf('\n}', start))
  const sentences = [...body.matchAll(/stIn\(lang, '((?:[^'\\]|\\.)*)'/g)].map(m => m[1])
  const old = ['Hi {name},', 'Hi,', 'Choose my plan', 'Questions? Write to {email}.', 'The PostingExpress.ai team']
  assert.deepEqual(sentences.filter(s => !old.includes(s)).sort(), Object.values(SAYS).sort(), 'the sentences this test knows are the ones the email is made of')
  assert.equal(sentences.length, Object.values(SAYS).length + old.length)
  // Written like the other emails: whole sentences through stIn, none put together from pieces.
  assert.doesNotMatch(body, /stIn\(lang, `|stIn\(lang, '[^']*' \+/)
  const valuesIn = text => [...text.matchAll(/(?<!\{)\{(\w+)\}(?!\})/g)].map(m => m[1]).sort().join(',')
  const mail = { to: 'ann@shop.hk', name: 'Ann', level: 'work', endedAt: '2026-12-01T23:30:00.000Z', removeOn: '2027-03-15', keptDays: 90, billingUrl: 'https://www.postingexpress.ai/app/billing' }
  for (const lang of LANGUAGES) {
    const table = phrasesOf(lang)
    for (const english of sentences) {
      const own = table[english]
      assert.ok(typeof own === 'string' && own.trim(), `${lang}: no translation of "${english}"`)
      assert.equal(valuesIn(own), valuesIn(english), `${lang}: the {values} of "${english}"`)
      assert.ok(!/[!！<>*]/.test(own), `${lang}: a sign that does not belong in "${english}"`)
      if (!old.includes(english)) assert.notEqual(own, english, `${lang}: "${english}" is still English`)
    }
    // The email as it goes out in that language, at each level: its own words, the date in its own format.
    newWorld()
    await sendDataRemovalWarningEmail(undefined, mail, lang)
    await sendDataRemovalWarningEmail(undefined, { ...mail, level: 'all' }, lang)
    const [work, all] = world.sent
    const date = longDay('2027-03-15', lang)
    const fill = (english, values) => globalThis.fillPhrase(table[english], values)
    assert.equal(work.subject, fill(SAYS.title, { date }), lang)
    for (const sentence of [fill(SAYS.ended, { ended: longDay(mail.endedAt, lang), days: 90 }), fill(SAYS.when, { date }), fill(SAYS.keep, { date })]) {
      assert.ok(work.text.includes(sentence) && all.text.includes(sentence), `${lang}: ${sentence}`)
    }
    assert.ok(work.text.includes(fill(SAYS.whatWork)) && work.text.includes(fill(SAYS.staysWork)) && !work.text.includes(fill(SAYS.staysAll)), lang)
    assert.ok(all.text.includes(fill(SAYS.whatAll)) && all.text.includes(fill(SAYS.staysAll)) && !all.text.includes(fill(SAYS.staysWork)), lang)
    for (const sent of [work, all]) {
      for (const english of ['will be deleted', 'plan ended on', 'we will delete this data', 'cannot be undone', 'billing history stay', 'no longer log in', 'To keep your data']) assert.ok(!sent.text.includes(english), `${lang}: English is left in the email: ${english}`)
      assert.ok(!/[!！]|\{\w+\}|undefined|Invalid/.test(sent.text), `${lang}: ${sent.text}`)
      assert.ok(sent.text.includes('https://www.postingexpress.ai/app/billing') && sent.text.includes('support@postingexpress.ai') && sent.text.includes('90'))
    }
  }
})

// ---------- A developer's computer ----------
console.log('A developer\'s computer')
await test('on a developer\'s computer nothing is removed, even switched on', async () => {
  newWorld().readOnly = true
  await assert.rejects(switchedOnDev.removeAccountData('ann'), /never run on a developer's computer/)
  const run = await switchedOnDev.runDataRemoval()
  assert.match(run.skipped, /never run on a developer's computer/)
  assert.deepEqual([run.due, run.removed], [0, 0])
  assert.deepEqual(world.writes, [])
})

await test('on a developer\'s computer no warning email is ever sent, even switched on', async () => {
  // Ann and Bob are due the email, and the removal is switched on in this copy.
  newWorld().readOnly = true
  unwarn('ann', 'bob')
  const before = shot(everyTable(), () => true)
  for (const opts of [undefined, {}, { dryRun: false }, { dryRun: 'true' }, { dryRun: 1 }]) {
    const run = await switchedOnDev.runDataRemoval(opts)
    assert.deepEqual(run, {
      dryRun: false, skipped: 'A removal is never run on a developer\'s computer: it shares its database with the live website. Nothing was removed.', due: 0, removed: 0, failed: 0, accounts: [], done: [],
      warnDue: 0, warned: 0, warnFailed: 0, warnings: []
    })
  }
  // A trial run says who would be written to, and writes to nobody.
  const trial = await switchedOnDev.runDataRemoval({ dryRun: true })
  assert.deepEqual([trial.warnDue, trial.warned, trial.warnings.map(a => a.accountId)], [2, 0, ['ann', 'bob']])
  assert.equal(world.mailAsked, 0, 'no email was even asked for')
  assert.deepEqual(world.writes, [])
  assert.equal(shot(everyTable(), () => true), before)
  // The job itself, on a developer's computer, switched on: the same.
  for (const payload of [undefined, {}, { dryRun: false }, { dryRun: true }, { dryRun: 'true' }]) await taskDevOn.run({ payload })
  assert.equal(world.mailAsked, 0)
  assert.deepEqual(world.writes, [])
})

await test('the job: only a trial run on a developer\'s computer, and nothing at all while switched off', async () => {
  assert.equal(task.meta.name, 'account:dataRemove')
  newWorld().sealed = true
  // On a developer's computer: nothing unless a trial run is asked for, and a real run is refused, switched on or not.
  for (const job of [taskDev, taskDevOn]) {
    for (const payload of [undefined, {}, { dryRun: false }, { dryRun: 'false' }, { dryRun: 'yes' }, { dryRun: 1 }]) {
      const { result } = await job.run({ payload })
      assert.match(result.skipped, /only a trial run is possible/)
    }
  }
  // On the live server, switched off: a real run says why it did nothing.
  for (const payload of [undefined, {}, { dryRun: false }, { dryRun: 'false' }]) {
    const { result } = await task.run({ payload })
    assert.match(result.skipped, /switched off/)
  }
  assert.deepEqual(world.writes, [])
  // A trial run reads and answers, in both places.
  newWorld().readOnly = true
  for (const job of [task, taskDev, taskDevOn]) {
    for (const payload of [{ dryRun: true }, { dryRun: 'true' }]) {
      const { result } = await job.run({ payload })
      assert.equal(result.dryRun, true)
      assert.deepEqual(result.accounts.map(a => a.accountId), ['ann'])
      assert.deepEqual([result.warnDue, result.warned, result.warnFailed, result.warnings], [0, 0, 0, []])
    }
  }
  assert.deepEqual(world.writes, [])
  // With accounts that are due the warning email, the job sends none while the removal is switched off, and a
  // trial run only names them.
  unwarn('ann', 'bob')
  for (const payload of [undefined, {}, { dryRun: false }, { dryRun: 'false' }]) assert.match((await task.run({ payload })).result.skipped, /switched off/)
  const { result: trial } = await task.run({ payload: { dryRun: true } })
  assert.deepEqual([trial.warnDue, trial.warned, trial.warnings.map(a => a.accountId)], [2, 0, ['ann', 'bob']])
  assert.equal(world.mailAsked, 0)
  assert.deepEqual(world.writes, [])
})

// ---------- Nothing starts it ----------
console.log('Nothing starts it')
await test('the job is in no timer', () => {
  const vercel = read('vercel.json')
  assert.doesNotMatch(vercel, /data-?remov/i)
  assert.ok(JSON.parse(vercel).crons.every(c => !/remov/i.test(c.path)))
  assert.doesNotMatch(read('server/api/cron/[task].get.ts'), /data-?remov|account:/i)
  assert.doesNotMatch(read('nuxt.config.ts'), /dataRemove|data-remov/i)
  // Nothing but the job and the admin list reach the service, and nothing but the service and this test name the removal.
  const callers = []
  // The warning email: written in the email code, sent by the service, and by nothing else.
  const senders = []
  const walk = (folder) => {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      const path = `${folder}/${entry.name}`
      if (entry.isDirectory()) walk(path)
      else if (/\.(ts|vue|mjs|js)$/.test(entry.name)) {
        const source = read(path)
        if (/from '[^']*dataRemoval\.service'|\b(removeAccountData|runDataRemoval)\(|runTask\(\s*'account:dataRemove'/.test(source)) callers.push(path)
        if (/sendDataRemovalWarningEmail|logRemoval\(/.test(source)) senders.push(path)
      }
    }
  }
  for (const folder of ['app', 'server', 'shared']) walk(folder)
  assert.deepEqual(callers.sort(), ['server/api/admin/subscriptions/data-removal.get.ts', 'server/services/dataRemoval.service.ts', 'server/tasks/account/dataRemove.ts'])
  // The same two files are the only ones that can send it or write down that it went out.
  assert.deepEqual(senders.sort(), ['server/services/dataRemoval.service.ts', 'server/services/email.service.ts'])
  assert.doesNotMatch(read('server/services/email.service.ts'), /logRemoval\(|data\.remove_warned/)
  assert.equal(read('server/services/email.service.ts').match(/sendDataRemovalWarningEmail/g).length, 1, 'the email code only writes it: it never sends it by itself')
  assert.doesNotMatch(read('server/api/admin/subscriptions/data-removal.get.ts'), /removeAccountData|runDataRemoval/)
})

await test('the admin page is a list to read: no button, nothing to send', () => {
  const page = read('app/pages/admin/subscriptions/removal.vue')
  assert.doesNotMatch(page, /<button|<form|<input|@click|@submit|\$fetch|method:|refresh/)
  assert.equal(page.match(/useLazyFetch/g).length, 1)
  assert.match(page, /useLazyFetch<\{ board: AdminDataRemovalBoard \}>\('\/api\/admin\/subscriptions\/data-removal'\)/)
  assert.match(page, /definePageMeta\(\{ layout: 'admin', middleware: 'staff' \}\)/)
  // The amber box that says it is switched off, and what is listed.
  assert.match(page, /<p v-if="!board\.on" class="[^"]*bg-amber-50[^"]*">\s*Data removal is switched off\. Nothing is removed/)
  for (const said of ['Due today', 'Due in the next {{ board.aheadDays }} days', 'Plan ended', 'Websites', 'Reports', 'Articles', 'Pictures', 'Connections', 'Team']) assert.ok(page.includes(said), said)
  // The warning email: the first card says it goes out 14 days before and that nothing is removed without it, the
  // amber box says none goes out while the removal is off, and each row says when it went out, or "not yet".
  assert.match(page, /<b>An email goes out \{\{ board\.warningDays \}\} days before\.<\/b>/)
  for (const said of ['Nothing is removed without it', 'No warning email goes out either.', 'Warning email', 'not yet', 'Accounts that are held or left alone are never emailed.']) assert.ok(page.includes(said), said)
  assert.equal(page.match(/>Warning email</g).length, 2, 'a column in both tables')
  assert.ok(page.includes('r.warnedAt'))
  assert.match(read('app/utils/admin.ts'), /'data\.remove_warned': 'Emailed the owner that the account\\'s data will be removed \(the warning 14 days before\)',/)
  // The admin area is plain English.
  assert.doesNotMatch(page, /\btx\(|\bphrase\(/)
  // One address, and it only answers a read.
  const routes = readdirSync(join(root, 'server/api/admin/subscriptions')).filter(f => /remov/i.test(f))
  assert.deepEqual(routes, ['data-removal.get.ts'])
  const route = read('server/api/admin/subscriptions/data-removal.get.ts')
  assert.match(route, /await requireStaff\(event, 'subscriptions\.view'\)\r?\n {2}return \{ board: await dataRemovalList\(\) \}/)
  assert.match(read('app/components/admin/SubscriptionTabs.vue'), /\{ to: '\/admin\/subscriptions\/removal', label: 'Data removal', icon: 'trash' \}/)
  // The switch page was not touched by this work: it knows nothing of the removal.
  assert.doesNotMatch(read('app/pages/admin/subscriptions/switch.vue'), /remov/i)
})

await test('no database change was written: the end of a plan is dated from the billing history that is already there', () => {
  const mine = migrations.filter(f => /remov/i.test(f))
  // Should one be added later, it may only add.
  for (const file of mine) assert.doesNotMatch(read(`supabase/migrations/${file}`).replace(/--.*$/gm, ''), /\b(drop|delete|truncate|update)\b/i, file)
  assert.deepEqual(mine, [])
  assert.doesNotMatch(read('server/utils/standing.ts'), /DATA_REMOVAL\w*_IN_DATABASE/)
  // Every way a plan ends writes the entry the date is read from.
  // Stripe says a plan ended, staff end one at once, and the database ends one that ran out or was not paid.
  assert.match(read('server/services/billing/fulfil.ts'), /status === 'canceled' && prev\?\.status !== 'canceled'\) \{\r?\n\s*await logEvent\(\{ user_id: accountId, type: 'canceled'/)
  assert.match(read('server/services/admin/actions.ts'), /await logBilling\(event, \{ user_id: accountId, type: 'canceled'/)
  const ends = [...sql.matchAll(/update public\.subscriptions set status = 'canceled'/g)].length
  const entries = [...sql.matchAll(/insert into public\.billing_events[^;]*'(canceled|expired)'/g)].length
  assert.ok(ends > 0 && entries >= ends, 'every end the database writes has its entry in the billing history')
})

console.log(`\nAll ${passed} data removal tests passed.`)
