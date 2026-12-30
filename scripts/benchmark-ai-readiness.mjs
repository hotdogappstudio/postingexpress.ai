/**
 * Offline batch check for the AI-readiness research study.
 * HTTP-only: homepage + robots.txt + llms.txt. No OpenRouter, no full customer scans.
 *
 *   node scripts/benchmark-ai-readiness.mjs
 *   node scripts/benchmark-ai-readiness.mjs --pilot 100 --concurrency 6
 *
 * Reads research/ai-readiness-2026/domains.csv
 * Writes results.jsonl (resumable) and summary.json
 */
import { build } from 'esbuild'
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse } from 'node-html-parser'
import { Agent, fetch as undiciFetch } from 'undici'

const ROOT = process.cwd()
const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}
const DIR = resolve(ROOT, flag('dir', 'research/ai-readiness-2026'))
const CONCURRENCY = Math.max(1, Number(flag('concurrency', '3')) || 3)
const PILOT = Math.max(1, Number(flag('pilot', '100')) || 100)
const DELAY_MS = Math.max(0, Number(flag('delay', '600')) || 600)
const RETRY_FAILED = args.includes('--retry-failed')
const STOP_AT = Math.max(0, Number(flag('stop-at', '0')) || 0)
const CHATGPT_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User']
// Browser-like UA: many storefront CDNs rate-limit or challenge short bot UAs.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

mkdirSync(DIR, { recursive: true })

// Bundle the robots reader and Shopify detector from the website code (same logic as the product).
const bundleDir = mkdtempSync(join(tmpdir(), 'benchmark-'))
const robotsOut = join(bundleDir, 'robots.mjs')
const platformOut = join(bundleDir, 'platform.mjs')
await build({
  stdin: { contents: "export { analyzeRobots, AI_CRAWLERS } from './shared/utils/robotsCheck.ts'", resolveDir: ROOT, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: robotsOut, logLevel: 'error'
})
await build({
  stdin: { contents: "export { detectPlatform } from './server/services/scan/platform.ts'\nexport { detectPlatformByDns } from './server/services/scan/platformDns.ts'", resolveDir: ROOT, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: platformOut, logLevel: 'error'
})
const { analyzeRobots, AI_CRAWLERS } = await import(pathToFileURL(robotsOut).href)
const { detectPlatform, detectPlatformByDns } = await import(pathToFileURL(platformOut).href)

const agent = new Agent({ connect: { timeout: 10_000 }, bodyTimeout: 12_000, headersTimeout: 12_000 })

async function get(url, { maxBytes = 1_500_000, timeoutMs = 12_000 } = {}) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await undiciFetch(url, {
      dispatcher: agent,
      signal: ctrl.signal,
      headers: {
        'user-agent': UA,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9'
      },
      redirect: 'follow',
      maxRedirections: 5
    })
    const type = (res.headers.get('content-type') || '').toLowerCase()
    const buf = Buffer.from(await res.arrayBuffer())
    const body = buf.subarray(0, maxBytes).toString('utf8')
    return { status: res.status, url: res.url, headers: res.headers, body, type }
  } finally {
    clearTimeout(timer)
  }
}

function looksHtml(r) {
  return r.body.trim() && (r.type.includes('html') || /^\s*</.test(r.body))
}

async function getWithRetry(url, opts = {}) {
  const waits = [0, 5_000, 15_000, 30_000]
  let last = null
  for (const wait of waits) {
    if (wait) await sleep(wait)
    try {
      last = await get(url, opts)
      if (last.status !== 429 && last.status !== 503) return last
    } catch (err) {
      last = { error: err.message }
    }
  }
  return last
}

async function openHome(host) {
  for (const address of [`https://${host}/`, `https://www.${host}/`]) {
    if (address.includes('www.www.')) continue
    try {
      const r = await getWithRetry(address, { maxBytes: 2_000_000, timeoutMs: 15_000 })
      if (!r || r.error) continue
      if (r.status < 400 && looksHtml(r)) return r
      // Keep trying other host spellings on soft blocks.
      if (r.status === 429 || r.status === 403) continue
      if (r.status >= 400 && r.status < 500) continue
    } catch {
      /* try next spelling */
    }
  }
  return null
}

async function smallFile(url) {
  try {
    const r = await getWithRetry(url, { maxBytes: 300_000, timeoutMs: 10_000 })
    if (!r || r.error || r.status !== 200) return ''
    return !/^\s*<(!doctype|html)/i.test(r.body) ? r.body : ''
  } catch {
    return ''
  }
}

function schemaTypes(html) {
  const types = new Set()
  try {
    const root = parse(html, { comment: false, blockTextElements: { script: true, style: true, noscript: false } })
    for (const s of root.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const visit = (node) => {
          if (!node || typeof node !== 'object') return
          if (Array.isArray(node)) return node.forEach(visit)
          const t = node['@type']
          for (const type of Array.isArray(t) ? t : t ? [t] : []) types.add(String(type).replace(/^https?:\/\/schema\.org\//i, ''))
          Object.values(node).forEach(visit)
        }
        visit(JSON.parse(s.textContent))
      } catch { /* invalid JSON-LD */ }
    }
    for (const el of root.querySelectorAll('[itemtype]')) {
      const t = el.getAttribute('itemtype')?.split('/').pop()
      if (t) types.add(t)
    }
  } catch { /* parse failure */ }
  return [...types].slice(0, 12)
}

function botAllowed(robotsText, token) {
  if (!robotsText) return true
  const verdict = analyzeRobots(robotsText).verdicts.find(v => v.crawler.token === token)
  return verdict ? verdict.allowed : true
}

async function checkDomain(row) {
  const domain = row.domain
  const started = Date.now()
  try {
    const home = await openHome(domain)
    if (!home) {
      return {
        domain, region_tag: row.region_tag, source: row.source, ok: false, error: 'unreachable',
        ms: Date.now() - started, checkedAt: new Date().toISOString()
      }
    }
    const origin = new URL(home.url).origin
    const host = new URL(home.url).hostname.replace(/^www\./, '')
    let platform = detectPlatform(home.body, home.headers)
    if (!platform) platform = await detectPlatformByDns(host)
    const [robots, llms] = await Promise.all([
      smallFile(`${origin}/robots.txt`),
      smallFile(`${origin}/llms.txt`)
    ])
    const bots = Object.fromEntries(CHATGPT_BOTS.map(token => [token, botAllowed(robots, token)]))
    const types = schemaTypes(home.body)
    return {
      domain: host,
      inputDomain: domain,
      region_tag: row.region_tag,
      source: row.source,
      ok: true,
      error: null,
      home: `${origin}/`,
      platform,
      shopify: platform === 'Shopify',
      robotsTxt: robots.length > 0,
      llmsTxt: llms.trim().length > 20,
      schema: types.length > 0,
      schemaTypes: types,
      bots,
      hardToSurfaceInChatGPTSearch: bots['OAI-SearchBot'] === false,
      fullCheck: true,
      ms: Date.now() - started,
      checkedAt: new Date().toISOString()
    }
  } catch (err) {
    return {
      domain, region_tag: row.region_tag, source: row.source, ok: false, error: (err.message || String(err)).slice(0, 200),
      ms: Date.now() - started, checkedAt: new Date().toISOString()
    }
  }
}

function readCsv(path) {
  const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '')
  const lines = text.split(/\r?\n/).filter(Boolean)
  if (!lines.length) return []
  const header = lines[0].split(',').map(h => h.trim())
  return lines.slice(1).map(line => {
    const cols = line.split(',')
    const row = {}
    header.forEach((h, i) => { row[h] = (cols[i] || '').trim() })
    return row
  }).filter(r => r.domain)
}

async function loadDone(path) {
  const done = new Map()
  if (!existsSync(path)) return done
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      const row = JSON.parse(line)
      const key = row.inputDomain || row.domain
      if (key) done.set(key, row)
    } catch { /* skip bad line */ }
  }
  return done
}

function pct(n, d) {
  return d ? Math.round((n / d) * 1000) / 10 : 0
}

function summarize(results, pilotN) {
  // Pilot metrics only from stores we fully read (homepage + robots + llms + schema).
  const shopify = results.filter(r => r.ok && r.shopify && r.fullCheck !== false)
  const sample = shopify.slice(0, pilotN)
  const n = sample.length
  const count = (fn) => sample.filter(fn).length
  return {
    generatedAt: new Date().toISOString(),
    crawlersKnown: AI_CRAWLERS.map(c => c.token),
    chatgptBotsChecked: CHATGPT_BOTS,
    definitions: {
      hardToSurfaceInChatGPTSearch: 'OAI-SearchBot is blocked by robots.txt (homepage path). Matches the product tip for ChatGPT search.',
      llmsTxt: 'GET /llms.txt returns a non-HTML body longer than 20 characters.',
      schema: 'Homepage has at least one JSON-LD @type or microdata itemtype.',
      sample: `First ${pilotN} Shopify-confirmed live stores from domains.csv order after the batch run.`
    },
    candidatesChecked: results.length,
    liveOk: results.filter(r => r.ok).length,
    shopifyConfirmed: shopify.length,
    pilotSampleSize: n,
    metrics: {
      oaiSearchBotBlocked: { count: count(r => r.bots?.['OAI-SearchBot'] === false), pct: pct(count(r => r.bots?.['OAI-SearchBot'] === false), n) },
      gptBotBlocked: { count: count(r => r.bots?.GPTBot === false), pct: pct(count(r => r.bots?.GPTBot === false), n) },
      chatGptUserBlocked: { count: count(r => r.bots?.['ChatGPT-User'] === false), pct: pct(count(r => r.bots?.['ChatGPT-User'] === false), n) },
      hardToSurfaceInChatGPTSearch: { count: count(r => r.hardToSurfaceInChatGPTSearch), pct: pct(count(r => r.hardToSurfaceInChatGPTSearch), n) },
      missingLlmsTxt: { count: count(r => !r.llmsTxt), pct: pct(count(r => !r.llmsTxt), n) },
      noSchema: { count: count(r => !r.schema), pct: pct(count(r => !r.schema), n) },
      missingRobotsTxt: { count: count(r => !r.robotsTxt), pct: pct(count(r => !r.robotsTxt), n) },
      allThreeWeak: {
        count: count(r => r.hardToSurfaceInChatGPTSearch && !r.llmsTxt && !r.schema),
        pct: pct(count(r => r.hardToSurfaceInChatGPTSearch && !r.llmsTxt && !r.schema), n)
      }
    },
    sampleDomains: sample.map(r => r.domain)
  }
}

const csvPath = join(DIR, 'domains.csv')
const resultsPath = join(DIR, 'results.jsonl')
const summaryPath = join(DIR, 'summary.json')
if (!existsSync(csvPath)) {
  console.error(`Missing ${csvPath}`)
  process.exit(1)
}

const rows = readCsv(csvPath)
const done = await loadDone(resultsPath)
if (RETRY_FAILED) {
  for (const [key, row] of [...done.entries()]) {
    if (!row.ok || row.error === 'unreachable') done.delete(key)
  }
}
console.log(`Candidates: ${rows.length}. Already kept: ${done.size}. Concurrency: ${CONCURRENCY}. Pilot: ${PILOT}. Retry failed: ${RETRY_FAILED}.`)

const pending = rows.filter(r => !done.has(r.domain))
// Rewrite results.jsonl from kept rows, then append new checks.
writeFileSync(resultsPath, [...done.values()].map(r => JSON.stringify(r)).join('\n') + (done.size ? '\n' : ''))
const out = createWriteStream(resultsPath, { flags: 'a' })
let i = 0
let stop = false
const shopifyCount = () => [...done.values()].filter(r => r.ok && r.shopify).length

async function worker() {
  while (!stop) {
    const idx = i++
    if (idx >= pending.length) return
    if (STOP_AT && shopifyCount() >= STOP_AT) { stop = true; return }
    const row = pending[idx]
    const result = await checkDomain(row)
    if (stop) return
    out.write(JSON.stringify(result) + '\n')
    done.set(row.domain, result)
    const tag = result.ok ? (result.shopify ? 'shopify' : (result.platform || 'other')) : (result.error || 'fail')
    console.log(`[${done.size}/${rows.length}] shopify=${shopifyCount()} ${row.domain} → ${tag} (${result.ms}ms)`)
    if (STOP_AT && shopifyCount() >= STOP_AT) { stop = true; return }
    if (DELAY_MS) await sleep(DELAY_MS)
  }
}

await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(pending.length, 1)) }, () => worker()))
out.end()
await new Promise(resolve => out.on('finish', resolve))

// Rebuild ordered results in CSV order
const ordered = rows.map(r => done.get(r.domain)).filter(Boolean)
const summary = summarize(ordered, PILOT)
writeFileSync(summaryPath, JSON.stringify(summary, null, 2) + '\n')

// Keep a verified pilot list for documentation
const verifiedPath = join(DIR, 'domains-verified-pilot.csv')
const pilotDomains = summary.sampleDomains
const verifiedLines = ['domain,region_tag,source', ...pilotDomains.map(d => {
  const row = rows.find(r => r.domain === d || done.get(r.domain)?.domain === d)
  return `${d},${row?.region_tag || 'Hong Kong'},${row?.source || 'storedetector.com/shopify-stores/hong-kong'}`
})]
writeFileSync(verifiedPath, verifiedLines.join('\n') + '\n')

console.log('\nSummary')
console.log(JSON.stringify(summary.metrics, null, 2))
console.log(`Pilot sample: ${summary.pilotSampleSize} Shopify stores → ${summaryPath}`)
if (summary.pilotSampleSize < PILOT) {
  console.warn(`Only ${summary.pilotSampleSize} Shopify-confirmed stores (wanted ${PILOT}). Add more candidates to domains.csv and re-run (resume is safe).`)
  process.exitCode = 2
}
