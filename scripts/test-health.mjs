// Checks System health: which problems count as an issue, what is written to the health log, and the time limits
// that keep a scan from being cut off half-way. No database and no AI is used: the outside world is a stand-in.
// Run: npm run test:health
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'health-'))
const load = async (entry, name, what = '*') => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents: `export ${what} from '${entry}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}
const quiet = async (fn) => {
  const { warn, error } = console
  const said = []
  console.warn = console.error = (...args) => said.push(args.join(' '))
  try { return [await fn(), said] } finally { console.warn = warn; console.error = error }
}

// ---------- The rules ----------
const H = await load('./shared/utils/health.ts', 'health')
const { HEALTH_CAUSES, HEALTH_CAUSE_IDS, healthAlert, healthLabel, isHealthCause, scanFailureCause, isSiteProblem, engineFailing } = H

for (const id of HEALTH_CAUSE_IDS) {
  const c = HEALTH_CAUSES[id]
  assert.ok(['failed', 'degraded'].includes(c.severity), `${id} is a failed scan or a missing part`)
  assert.ok(c.label && c.part && c.meaning && c.todo, `${id} says what it is, what it means and what to do`)
  assert.ok(id.length <= 40, 'fits the database column')
}
assert.deepEqual(HEALTH_CAUSE_IDS.filter(id => HEALTH_CAUSES[id].severity === 'failed').sort(), ['crash', 'site_unreachable', 'timeout'], 'a scan can end as failed in exactly three ways')
assert.equal(isHealthCause('crash'), true)
assert.equal(isHealthCause('toString'), false, 'a word every object knows is not a cause')
assert.equal(healthLabel('something_new'), 'something_new', 'an unknown cause is shown as it is, not as a crash')

// Ours to fix at once.
assert.equal(healthAlert('crash', 'TypeError: x is undefined'), 'now')
assert.equal(healthAlert('timeout'), 'now')
assert.equal(healthAlert('ai_unavailable', 'The OpenRouter account has no credit left.'), 'now')
// The customer's own website is never ours to fix.
assert.equal(healthAlert('site_unreachable', "We couldn't open shop.example."), 'none')
// A missing part: only when it keeps happening...
for (const cause of ['pagespeed', 'keywords', 'backlinks', 'ai_no_answers', 'ai_engine', 'ai_cut_short', 'analysis', 'rag_match']) {
  assert.equal(healthAlert(cause, 'something passing'), 'repeat', `${cause} once is not news`)
  assert.equal(healthAlert(cause, null), 'repeat')
}
// ...unless the provider's account needs a person, which hits every scan until someone acts.
assert.equal(healthAlert('keywords', 'DataForSEO is not connected yet.'), 'now')
assert.equal(healthAlert('keywords', 'DataForSEO rejected the login. Use the API login and password from app.dataforseo.com/api-access.'), 'now')
assert.equal(healthAlert('backlinks', 'The DataForSEO account has no credit left.'), 'now')
assert.equal(healthAlert('keywords', 'Please verify your account'), 'now')
assert.equal(healthAlert('pagespeed', 'Google answered 429 for the mobile test: Quota exceeded for quota metric'), 'now')
assert.equal(healthAlert('pagespeed', 'Google answered 400 for the mobile test: API key not valid. Please pass a valid API key.'), 'now')
assert.equal(healthAlert('pagespeed', 'Google answered 500 for the mobile test: Lighthouse returned error: FAILED_DOCUMENT_REQUEST'), 'repeat', "a website Google cannot load is not our account's problem")
assert.equal(healthAlert('pagespeed', 'No answer from Google after 75 seconds (mobile test)'), 'repeat')
assert.equal(healthAlert('keywords', 'Keyword data is temporarily unavailable.'), 'repeat')
// A data source we chose not to buy is not news each time.
assert.equal(healthAlert('backlinks', 'This needs the DataForSEO Backlinks plan.'), 'none')
// The words that make something an account problem only count for the data sources: a crash that mentions them is still a crash.
assert.equal(healthAlert('analysis', 'OpenRouter 429: rate limited'), 'repeat')
console.log('✓ which problems open an issue at once, after a few, or never')

assert.equal(scanFailureCause("We couldn't open shop.example. Please check the address and that the website is online."), 'site_unreachable')
assert.equal(scanFailureCause('shop.example is not a public website.'), 'site_unreachable')
assert.equal(scanFailureCause("Cannot read properties of undefined (reading 'url')"), 'crash')
assert.equal(isSiteProblem('Only normal web addresses can be scanned.'), true)
assert.deepEqual([engineFailing(10, 5), engineFailing(10, 4), engineFailing(4, 2), engineFailing(3, 3), engineFailing(0, 0)], [true, false, true, false, false], 'half or more of at least four questions')
console.log('✓ why a scan failed, and when an assistant counts as failing')

// ---------- The scan's clock ----------
const { SCAN_TIME_LIMIT_S, scanClock, AI_GRACE_S } = await load('./server/services/scan/time.ts', 'time')
const config = readFileSync('nuxt.config.ts', 'utf8')
const maxDuration = Number(config.match(/maxDuration:\s*(\d+)/)?.[1])
assert.equal(maxDuration, SCAN_TIME_LIMIT_S, 'the server may run exactly as long as the scan plans for (nuxt.config.ts and scan/time.ts)')
assert.ok(SCAN_TIME_LIMIT_S >= 300 && SCAN_TIME_LIMIT_S <= 800, 'between what the smallest and the biggest Vercel plan allow')
for (const level of ['full', 'trial', 'lite']) {
  const c = scanClock(1_000_000, level)
  const [ai, end] = [(c.aiStop - 1_000_000) / 1000, (c.end - 1_000_000) / 1000]
  assert.ok(end <= SCAN_TIME_LIMIT_S - 20, `${level}: at least 20 seconds are kept for saving the report`)
  assert.ok(ai + AI_GRACE_S < end, `${level}: the AI questions stop before the end`)
  // A full report's SEO part took up to 173 seconds when it was written in time (GPT-6.3 Astra, December 2026).
  assert.ok(end - ai - AI_GRACE_S >= (level === 'lite' ? 30 : 200), `${level}: the written analysis keeps its time`)
  assert.ok(ai >= 100, `${level}: crawling and the speed test still fit before the AI questions stop`)
}
// The slowest full scan on record (6 assistants, 20 questions) had asked its last question after about 510 seconds.
const big = scanClock(0, 'full', 800)
assert.ok(big.aiStop / 1000 >= 530, 'with the Pro limit a full scan has almost nine minutes before its questions stop')
console.log('✓ the scan stops its slow parts before the server stops the scan')

// ---------- A scan keeps running after its request was answered ----------
// On Vercel a job that outlives its request must be handed to Vercel, or the server is paused and the scan stays on 1%.
let onRequest
globalThis.defineNitroPlugin = setup => setup
const { default: background } = await load('./server/plugins/vercel-background.ts', 'background', '{ default }')
background({ hooks: { hook: (name, fn) => { assert.equal(name, 'request'); onRequest = fn } } })
const vercelRequest = Symbol.for('@vercel/request-context')
const kept = []
const scanJob = Promise.resolve()

let request = { context: {} }
onRequest(request)
assert.equal(request.context.waitUntil, undefined, 'away from Vercel nothing is changed')

globalThis[vercelRequest] = { get: () => ({ waitUntil: job => kept.push(job) }) }
request = { context: {} }
onRequest(request)
request.context.waitUntil(scanJob)
assert.deepEqual(kept, [scanJob], 'on Vercel the job is handed over, so the server stays awake until it ends')

const own = () => {}
request = { context: { waitUntil: own } }
onRequest(request)
assert.equal(request.context.waitUntil, own, 'a server that already keeps jobs alive is left alone')

globalThis[vercelRequest] = { get: () => undefined }
request = { context: {} }
onRequest(request)
assert.equal(request.context.waitUntil, undefined, 'outside a request there is nothing to hand over to')
delete globalThis[vercelRequest]
console.log('✓ a job that outlives its request is handed to Vercel')

// ---------- Writing to the health log ----------
const scans = { 'scan-1': { user_id: 'acc-1', domain: 'shop.example', level: 'full', paid_with: 'credit', stage: 'Asking AI assistants about you', progress: 72 } }
const written = []
let breakDb = ''
globalThis.useAdminSupabase = () => ({
  from: table => table === 'scans'
    ? { select: () => ({ eq: (_col, id) => ({ maybeSingle: async () => (breakDb === 'read' ? { data: null, error: { message: 'database is away' } } : { data: scans[id] ?? null, error: null }) }) }) }
    : { upsert: async (row, opts) => {
        assert.equal(table, 'health_events')
        if (breakDb === 'write') return { error: { message: 'no room' } }
        written.push({ row, opts })
        return { error: null }
      } }
})
const { recordHealth } = await load('./server/services/health.service.ts', 'health-service')

await recordHealth('scan-1', { cause: 'timeout', error: 'Still running 21 minutes after it started', trigger: 'customer' })
assert.deepEqual(written[0].row, {
  area: 'scan', severity: 'failed', cause: 'timeout', alert: 'now', provider: '', model: '', engine: '',
  stage: 'Asking AI assistants about you', progress: 72, error: 'Still running 21 minutes after it started',
  scan_id: 'scan-1', account_id: 'acc-1', domain: 'shop.example', level: 'full', paid_with: 'credit', trigger: 'customer'
}, 'the row says whose scan it was and how far it got, read from the scan itself')
assert.deepEqual(written[0].opts, { onConflict: 'scan_id,cause,engine', ignoreDuplicates: true }, 'the same problem of the same scan is written once')
await recordHealth('scan-1', { cause: 'ai_engine', provider: 'openrouter', model: 'openai/gpt-5-nano', engine: 'chatgpt', error: 'x'.repeat(5000) })
assert.deepEqual([written[1].row.severity, written[1].row.alert, written[1].row.engine, written[1].row.error.length, written[1].row.trigger], ['degraded', 'repeat', 'chatgpt', 600, null])
await recordHealth('scan-1', { cause: 'backlinks', provider: 'dataforseo', error: 'This needs the DataForSEO Backlinks plan.' })
assert.equal(written[2].row.alert, 'none', 'the alert is decided from the error text')
// It must never break the scan it is reporting on.
written.length = 0
await recordHealth('scan-gone', { cause: 'crash', error: 'x' })
assert.equal(written.length, 0, 'a scan that no longer exists is skipped')
for (const how of ['read', 'write']) {
  breakDb = how
  const [, said] = await quiet(() => recordHealth('scan-1', { cause: 'crash', error: 'boom' }))
  assert.match(said.join('\n'), /could not record "crash" for scan scan-1/, 'a database that is away is logged, not thrown')
}
breakDb = ''
console.log('✓ the health log row, and it never breaks the scan')

// ---------- The AI call: shorter waits, fewer tries, and a deadline ----------
const fetches = []
let answer = () => ({ ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: 'fine' } }], usage: { cost: 0.001 } }) })
const recorded = []
globalThis.useRuntimeConfig = () => ({ openrouterApiKey: 'test-key', pagespeedApiKey: '' })
globalThis.recordUsage = async (call) => { recorded.push(call) }
/** Waits like a real request: for ever, until the time limit of the call ends it. */
const hang = init => new Promise((_, reject) => {
  // A real request keeps Node awake while it waits. The time limit's own timer does not, so this stand-in must.
  const awake = setInterval(() => {}, 1000)
  init.signal.addEventListener('abort', () => { clearInterval(awake); reject(init.signal.reason) })
})
globalThis.loggedFetch = async (name, url, init = {}) => {
  const body = init.body ? JSON.parse(init.body) : null
  fetches.push({ name, url, body })
  return answer(body, init, url)
}
const { chat } = await load('./server/services/scan/openrouter.ts', 'openrouter')
const usage = { section: 'geo', step: 'ask', engine: 'chatgpt' }
const down = () => ({ ok: false, status: 500, text: async () => 'upstream is down' })

assert.equal((await chat({ model: 'm', prompt: 'p', usage })).text, 'fine')
fetches.length = 0
recorded.length = 0
answer = down
let began = Date.now()
await assert.rejects(chat({ model: 'm', prompt: 'p', usage, tries: 2 }), /OpenRouter 500: upstream is down/)
assert.equal(fetches.length, 2, 'two tries when the caller asks for two')
assert.ok(Date.now() - began < 2500, 'and no pause after the last try: there is nothing left to wait for')
assert.deepEqual(recorded.map(r => r.ok), [false, false], 'both tries are on the books')

fetches.length = 0
recorded.length = 0
answer = (_body, init) => hang(init)
began = Date.now()
await assert.rejects(chat({ model: 'm', prompt: 'p', usage, tries: 1, timeoutMs: 150 }), /No answer after 0 seconds/)
assert.ok(Date.now() - began < 1500, 'a call waits no longer than it was told to')
assert.match(recorded[0].error, /No answer after/, 'the record says in plain words that the model was too slow')

fetches.length = 0
await assert.rejects(chat({ model: 'm', prompt: 'p', usage, deadline: Date.now() + 2000 }), /no time left to ask/)
assert.equal(fetches.length, 0, 'with the deadline that close, nothing is asked (and nothing is paid for)')

fetches.length = 0
began = Date.now()
await assert.rejects(chat({ model: 'm', prompt: 'p', usage, timeoutMs: 60_000, deadline: Date.now() + 5300 }), /No answer after 5 seconds/)
assert.equal(fetches.length, 1, 'a try that ran into the deadline is not followed by another')
assert.ok(Date.now() - began < 9000, 'the deadline, not the 60 seconds, ends the wait')
console.log('✓ AI calls: tries, waits and the deadline')

// ---------- Google's speed test ----------
const { runPageSpeed } = await load('./server/services/scan/pagespeed.ts', 'pagespeed')
const lighthouse = { lighthouseResult: { categories: { performance: { score: 0.91 }, seo: { score: 1 } }, audits: { 'largest-contentful-paint': { numericValue: 2100 } } } }
const good = () => ({ ok: true, status: 200, json: async () => lighthouse })
const refused = (status, message) => () => ({ ok: false, status, json: async () => ({ error: { message } }) })

fetches.length = 0
answer = good
let speed = await runPageSpeed('https://shop.example/', 'mobile')
assert.deepEqual([speed.result.performance, speed.result.lcpMs, speed.error, fetches.length], [91, 2100, null, 1])

fetches.length = 0
let turn = 0
answer = () => (turn++ === 0 ? refused(500, 'Lighthouse returned error: Something went wrong.')() : good())
;[speed] = await quiet(() => runPageSpeed('https://shop.example/', 'mobile'))
assert.deepEqual([speed.result?.performance, speed.error, fetches.length], [91, null, 2], 'a quick refusal is asked once more, and the second answer counts')

fetches.length = 0
answer = refused(500, 'Lighthouse returned error: FAILED_DOCUMENT_REQUEST')
;[speed] = await quiet(() => runPageSpeed('https://shop.example/', 'desktop'))
assert.deepEqual([speed.result, fetches.length], [null, 2], 'twice at most')
assert.equal(speed.error, 'Google answered 500 for the desktop test: Lighthouse returned error: FAILED_DOCUMENT_REQUEST', "the reason is kept, in Google's own words")

fetches.length = 0
answer = refused(429, 'Quota exceeded for quota metric')
;[speed] = await quiet(() => runPageSpeed('https://shop.example/', 'mobile'))
assert.deepEqual([speed.result, fetches.length], [null, 1], 'a used-up quota or a bad key is not asked again: the answer would be the same')
assert.equal(healthAlert('pagespeed', speed.error), 'now', 'and it opens an issue at once')

fetches.length = 0
answer = () => { throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }) }
;[speed] = await quiet(() => runPageSpeed('https://shop.example/', 'mobile'))
assert.match(speed.error, /No answer from Google after 75 seconds \(mobile test\)/)
console.log('✓ speed test: the reason is kept, one more try after a quick refusal')

// ---------- A homepage that answers an error is not scanned ----------
// A website that is not set up, is down, or turns readers away answers its homepage with an error. A scan of it would
// describe the error page and be paid for (one did: an installer page that answered 500, $1.09 and the customer's one
// trial scan). It stops at the first step instead, as "the customer's website could not be opened".
const { crawlSite } = await load('./server/services/scan/crawl.ts', 'crawl')
const asked = []
let homes = {}
globalThis.safeFetch = async (url) => {
  asked.push(url)
  const home = homes[url]
  if (home instanceof Error) throw home
  if (!home) return { url, status: 404, redirects: [], headers: new Headers(), body: '', ms: 5, bytes: 0 }
  return { url: home.url ?? url, status: home.status, redirects: home.url ? [home.url] : [], headers: new Headers({ 'content-type': 'text/html' }), body: '<html><head><title>Shop</title></head><body><h1>Shop</h1></body></html>', ms: 40, bytes: 70 }
}
// The crawl is stopped as soon as it has taken a homepage: which one it took is all that is looked at here.
const taken = new Error('homepage taken')
const homepage = async (answers) => {
  homes = answers
  asked.length = 0
  try {
    await crawlSite('shop.example', { maxPages: 5, maxLinkChecks: 0, onPage: (p) => { throw Object.assign(taken, { page: p }) } })
  } catch (err) {
    return err === taken ? { url: err.page.url, status: err.page.status } : { error: err.message, why: err.cause }
  }
}
const SECURE = 'https://shop.example/', WWW = 'https://www.shop.example/', PLAIN = 'http://shop.example/'
const COULD_NOT = "We couldn't open shop.example. Please check the address and that the website is online."
const tls = new Error('fetch failed: tlsv1 alert internal error')

assert.deepEqual(await homepage({ [SECURE]: { status: 200 } }), { url: SECURE, status: 200 })
assert.deepEqual(asked.slice(0, 1), [SECURE], 'a homepage that works is taken at once')
assert.deepEqual(await homepage({ [SECURE]: { status: 502 }, [WWW]: { status: 200 } }), { url: WWW, status: 200 }, 'the next spelling of the address is tried')
assert.deepEqual(await homepage({ [SECURE]: { status: 404 }, [WWW]: tls, [PLAIN]: { status: 200 } }), { url: PLAIN, status: 200 })
// The website that started this: no certificate, and a homepage that sends visitors to an installer answering 500.
const installer = 'http://shop.example/typo3/sysext/install/Start/Install.php'
assert.deepEqual(await homepage({ [SECURE]: tls, [WWW]: tls, [PLAIN]: { status: 500, url: installer } }),
  { error: COULD_NOT, why: `Its homepage ${installer} answered 500.` }, 'a server error is not a homepage, and staff are told what answered')
assert.deepEqual(asked, [SECURE, WWW, PLAIN], 'every spelling was tried, and nothing else was read')
for (const status of [404, 410, 503]) {
  assert.deepEqual(await homepage({ [SECURE]: { status }, [WWW]: { status }, [PLAIN]: { status } }), { error: COULD_NOT, why: `Its homepage ${PLAIN} answered ${status}.` }, `${status}: no report about an error page`)
}
assert.deepEqual(await homepage({ [SECURE]: tls, [WWW]: tls, [PLAIN]: tls }), { error: COULD_NOT, why: `${PLAIN} did not answer: ${tls.message}` })
// A website that is online but turns our reader away is told that, not to check whether it is online.
const refusedUs = status => `We couldn't open shop.example: the website refused our request (error ${status}). Its security settings or web host may be blocking automated visitors.`
for (const status of [401, 403, 429]) {
  assert.deepEqual(await homepage({ [SECURE]: { status }, [WWW]: { status }, [PLAIN]: { status } }), { error: refusedUs(status), why: `Its homepage ${PLAIN} answered ${status}.` }, `${status}: no report about an error page`)
  assert.deepEqual([isSiteProblem(refusedUs(status)), scanFailureCause(refusedUs(status))], [true, 'site_unreachable'], 'shown to the customer as it is, and logged as their website')
}
assert.deepEqual(await homepage({ [SECURE]: { status: 403 }, [WWW]: tls, [PLAIN]: tls }), { error: refusedUs(403), why: `Its homepage ${SECURE} answered 403.` }, 'what the website answered says more than a spelling that is not there')
assert.deepEqual(await homepage({ [SECURE]: new Error('shop.example is not a public website.') }), { error: 'shop.example is not a public website.', why: undefined })
assert.equal(asked.length, 1, 'a private address is not tried under another spelling')
// It ends the scan as the customer's own website: never an open issue, and (a failed scan that cost nothing) not one of their scans.
assert.deepEqual([scanFailureCause(COULD_NOT), healthAlert(scanFailureCause(COULD_NOT), COULD_NOT)], ['site_unreachable', 'none'])
assert.match(readFileSync('server/services/scan/run.ts', 'utf8'), /error: isSiteProblem\(message\) \? siteError :/, 'the health log keeps what the website answered')
console.log('✓ a homepage that answers an error is not scanned')

// ---------- The AI questions of one scan ----------
globalThis.createLimit = (await load('./server/utils/limit.ts', 'limit')).createLimit
globalThis.countryName = (await load('./shared/utils/countries.ts', 'countries')).countryName
const { measureVisibility, failingEngines } = await load('./server/services/scan/visibility.ts', 'visibility')
const crawl = {
  host: 'www.shop.example',
  pages: [{ url: 'https://www.shop.example/', path: '/', title: 'Shop Example | Strollers', ogSiteName: 'Shop Example', headings: [], text: 'We sell strollers in Hong Kong.' }],
  facts: { market: { country: 'HK', language: 'en', confirmed: true } }
}
const engines = [
  { id: 'chatgpt', name: 'ChatGPT', model: 'test/chatgpt', search: 'plugin' },
  { id: 'gemini', name: 'Gemini', model: 'test/gemini', search: 'plugin' }
]
const json = data => ({ ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(data) } }], usage: { cost: 0.001 } }) })
/** A stand-in OpenRouter: writes the questions, answers them, reads the answers. `broken` is a model that is down. */
const openrouter = (broken = '', refuse = 0) => (body) => {
  const kind = body.response_format?.json_schema?.name
  if (kind === 'visibility_questions') return json({ brand: 'Shop Example', aliases: [], category: 'strollers', questions: ['q1', 'q2', 'q3'].map(text => ({ text, intent: 'recommendation', branded: false })) })
  if (kind === 'answer_reading') return json({ mentioned: true, position: 1, sentiment: 'positive', competitors: ['Other Shop'], rivals: [] })
  if (refuse) return { ok: false, status: refuse, text: async () => 'no' }
  if (body.model === broken) return down()
  return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: 'Try Shop Example, it is good.' } }], usage: { cost: 0.002 } }) }
}
const measure = (over = {}) => measureVisibility(crawl, {
  questions: 3, runs: 2, engines, keywords: [], competitors: [], location: '', serviceArea: 'Hong Kong',
  budget: 10, spent: () => 0, onProgress: () => {}, ...over
})
const asks = model => fetches.filter(f => f.body?.model === model && !f.body.response_format).length

fetches.length = 0
answer = openrouter()
let v = await measure()
assert.deepEqual([v.rows.length, v.stopped, v.paused], [12, null, null], '3 questions to 2 assistants, twice each')
assert.deepEqual(v.engines.map(e => [e.id, e.asked, e.failed, e.lastError]), [['chatgpt', 6, 0, null], ['gemini', 6, 0, null]])
assert.deepEqual(failingEngines(v.engines), [])
const reads = fetches.filter(f => f.body?.response_format?.json_schema?.name === 'answer_reading')
assert.ok(reads.every(f => f.body.max_tokens === 1200 && f.body.reasoning?.effort === 'low'), 'reading an answer has room to spare and short thinking, so it is not cut off')

// One assistant's model is down: the scan still finishes, and says which one.
fetches.length = 0
answer = openrouter('test/gemini')
;[v] = await quiet(() => measure())
assert.deepEqual(v.engines.map(e => [e.id, e.asked, e.failed]), [['chatgpt', 6, 0], ['gemini', 6, 6]])
assert.match(v.engines[1].lastError, /OpenRouter 500/)
assert.deepEqual(failingEngines(v.engines).map(e => [e.id, e.model]), [['gemini', 'test/gemini']], 'the assistant that failed is named, with its model')
assert.equal(asks('test/gemini'), 12, 'a question is tried twice, not three times')
assert.deepEqual([v.rows.length, v.stopped], [6, null], "the other assistant's answers are kept")

// Out of time before it starts: nothing is asked, and nothing is paid for.
fetches.length = 0
v = await measure({ stopAt: Date.now() - 1 })
assert.deepEqual([v.rows.length, v.stopped, fetches.length], [0, 'time', 0])
// Out of time half-way: the answers so far are kept and no assistant is blamed for the rest.
let clock = 0
answer = (body) => { clock++; return openrouter()(body) }
fetches.length = 0
const realNow = Date.now
const start = realNow()
// Time jumps past the stop once a few calls have gone out.
Date.now = () => (clock > 9 ? start + 3_600_000 : realNow())
try { [v] = await quiet(() => measure({ stopAt: start + 60_000 })) } finally { Date.now = realNow }
assert.equal(v.stopped, 'time')
assert.ok(v.rows.length < 12, 'fewer answers than planned')
assert.deepEqual(failingEngines(v.engines), [], 'questions cut off by the clock are not held against an assistant')
assert.ok(v.engines.every(e => e.failed === 0))

// The spending stop.
fetches.length = 0
answer = openrouter()
v = await measure({ budget: 1, spent: () => 2 })
assert.deepEqual([v.rows.length, v.stopped, asks('test/chatgpt')], [0, 'budget', 0], 'over the spending stop no question is asked')

// OpenRouter refuses our account half-way: the rest is not asked.
fetches.length = 0
answer = openrouter('', 402)
;[v] = await quiet(() => measure())
assert.match(v.paused, /no credit left/)
assert.ok(asks('test/chatgpt') + asks('test/gemini') <= 6, 'only the questions already on their way were sent')
assert.equal(v.rows.length, 0)
console.log('✓ AI questions: failing assistants, the time limit, the spending stop, a refused account')

console.log('health ok')
