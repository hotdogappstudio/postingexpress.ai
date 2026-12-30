/**
 * Shared HTTP-only crawler for the 2026 backlink benchmark studies.
 * Homepage + robots.txt + llms.txt + sitemap probe + lang/hreflang + optional blog.
 * No OpenRouter / no full customer scans.
 *
 *   node scripts/benchmark-studies.mjs
 *   node scripts/benchmark-studies.mjs --dir research/benchmarks-2026/pool --concurrency 3 --delay 800
 *   node scripts/benchmark-studies.mjs --retry-failed --stop-at 0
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
const DIR = resolve(ROOT, flag('dir', 'research/benchmarks-2026/pool'))
const CONCURRENCY = Math.max(1, Number(flag('concurrency', '3')) || 3)
const DELAY_MS = Math.max(0, Number(flag('delay', '700')) || 700)
const RETRY_FAILED = args.includes('--retry-failed')
const STOP_AT = Math.max(0, Number(flag('stop-at', '0')) || 0)
const BLOG = !args.includes('--no-blog')
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

mkdirSync(DIR, { recursive: true })

const bundleDir = mkdtempSync(join(tmpdir(), 'benchmark-'))
const robotsOut = join(bundleDir, 'robots.mjs')
const platformOut = join(bundleDir, 'platform.mjs')
await build({
  stdin: { contents: "export { analyzeRobots, parseRobots, AI_CRAWLERS } from './shared/utils/robotsCheck.ts'", resolveDir: ROOT, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: robotsOut, logLevel: 'error'
})
await build({
  stdin: { contents: "export { detectPlatform } from './server/services/scan/platform.ts'\nexport { detectPlatformByDns } from './server/services/scan/platformDns.ts'", resolveDir: ROOT, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: platformOut, logLevel: 'error'
})
const { analyzeRobots, parseRobots, AI_CRAWLERS } = await import(pathToFileURL(robotsOut).href)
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
  const waits = [0, 4_000, 12_000]
  let last = null
  for (const wait of waits) {
    if (wait) await sleep(wait)
    try {
      last = await get(url, opts)
    } catch (err) {
      last = { error: err.message, status: 0, body: '', type: '', url, headers: new Map() }
    }
    if (last && !last.error && last.status !== 429 && last.status !== 503) return last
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
      if (r.status === 429 || r.status === 403) continue
      if (r.status >= 400 && r.status < 500) continue
    } catch { /* next */ }
  }
  return null
}

async function smallFile(url) {
  try {
    const r = await getWithRetry(url, { maxBytes: 400_000, timeoutMs: 10_000 })
    if (!r || r.error || r.status !== 200) return { ok: false, body: '', status: r?.status || 0 }
    const html = /^\s*<(!doctype|html)/i.test(r.body)
    return { ok: !html, body: html ? '' : r.body, status: r.status }
  } catch {
    return { ok: false, body: '', status: 0 }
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
  return [...types].slice(0, 20)
}

function htmlLang(html) {
  const m = html.match(/<html[^>]*\blang=["']([^"']+)["']/i)
  return m ? m[1].trim().toLowerCase() : ''
}

function hasHreflang(html) {
  return /rel=["']alternate["'][^>]*hreflang=/i.test(html) || /hreflang=["'][^"']+["'][^>]*rel=["']alternate["']/i.test(html)
}

function classifyLlms(body) {
  if (!body || body.trim().length < 20) return 'missing'
  const t = body.toLowerCase()
  if (/agent instructions|shopify|ucp|shop\.app|checkout|product feed/i.test(body) && /#|instructions/i.test(body)) {
    if (/shopify|ucp|agent instructions/i.test(body)) return 'shopify-agent'
  }
  if (body.trim().length < 120) return 'short-boilerplate'
  if (/^#\s+/m.test(body) && (/https?:\/\//i.test(body) || /\]\(/i.test(body) || /\.md\b/i.test(body) || /important pages|sitemap|docs/i.test(t))) {
    return 'brand-map'
  }
  if (/^#\s+/m.test(body)) return 'brand-map'
  return 'other'
}

function templateSignals(robotsText, bots) {
  const text = robotsText || ''
  const namedAi = ['GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'ClaudeBot', 'Claude-Web', 'anthropic-ai',
    'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Bytespider', 'meta-externalagent']
  const namedCount = namedAi.filter(n => new RegExp(`user-agent:\\s*${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(text)).length
  const blockGpt = bots.GPTBot === false
  const blockExt = bots['Google-Extended'] === false
  const blockClaude = bots.ClaudeBot === false
  const blockCc = bots.CCBot === false
  const coBlockTrain = blockGpt && blockExt
  const multiTrain = [blockGpt, blockClaude, blockCc, blockExt].filter(Boolean).length >= 3
  const looksTemplate = namedCount >= 4 || (coBlockTrain && namedCount >= 2) || multiTrain
  return {
    namedAiRules: namedCount,
    coBlockGptAndGoogleExtended: coBlockTrain,
    multiTrainingBlocks: multiTrain,
    looksTemplate
  }
}

function botMap(robotsText) {
  const verdicts = analyzeRobots(robotsText || '').verdicts
  return Object.fromEntries(AI_CRAWLERS.map(c => {
    const v = verdicts.find(x => x.crawler.token === c.token)
    return [c.token, v ? v.allowed : true]
  }))
}

async function probeBlog(origin, html) {
  const paths = ['/blog', '/blogs/news', '/blogs/all', '/news', '/articles']
  const fromLinks = []
  for (const m of html.matchAll(/href=["'](https?:\/\/[^"']+|\/[^"']+)["']/gi)) {
    const href = m[1]
    if (/\/blog(\/|$)|\/blogs\//i.test(href) && fromLinks.length < 3) fromLinks.push(href)
  }
  const candidates = [
    ...fromLinks.map(h => h.startsWith('http') ? h : `${origin}${h.startsWith('/') ? h : `/${h}`}`),
    ...paths.map(p => `${origin}${p}`)
  ]
  const seen = new Set()
  for (const url of candidates) {
    const key = url.replace(/\/$/, '')
    if (seen.has(key)) continue
    seen.add(key)
    try {
      const r = await getWithRetry(url, { maxBytes: 1_200_000, timeoutMs: 10_000 })
      if (!r || r.error || r.status >= 400 || !looksHtml(r)) continue
      const types = schemaTypes(r.body)
      return {
        url: r.url,
        schema: types.length > 0,
        schemaTypes: types,
        hasFaq: types.some(t => /FAQPage/i.test(t)),
        hasHowTo: types.some(t => /HowTo/i.test(t)),
        hasArticle: types.some(t => /Article|BlogPosting/i.test(t))
      }
    } catch { /* next */ }
  }
  return null
}

async function checkDomain(row) {
  const domain = row.domain
  const started = Date.now()
  try {
    const home = await openHome(domain)
    if (!home) {
      return {
        domain, inputDomain: domain, region_tag: row.region_tag, source: row.source,
        vertical: row.vertical || '', frame: row.frame || '',
        ok: false, error: 'unreachable', ms: Date.now() - started, checkedAt: new Date().toISOString()
      }
    }
    const origin = new URL(home.url).origin
    const host = new URL(home.url).hostname.replace(/^www\./, '')
    let platform = detectPlatform(home.body, home.headers)
    if (!platform) platform = await detectPlatformByDns(host)

    const robotsFile = await smallFile(`${origin}/robots.txt`)
    const robots = robotsFile.body
    const parsed = parseRobots(robots || '')
    const bots = botMap(robots)
    const llmsFile = await smallFile(`${origin}/llms.txt`)
    const llmsBody = llmsFile.body
    const llmsClass = llmsFile.ok ? classifyLlms(llmsBody) : 'missing'
    const types = schemaTypes(home.body)
    const lang = htmlLang(home.body)
    const hreflang = hasHreflang(home.body)

    let sitemapDeclared = parsed.sitemaps[0] || ''
    let sitemapStatus = 0
    let sitemapOk = false
    if (sitemapDeclared) {
      try {
        const abs = sitemapDeclared.startsWith('http') ? sitemapDeclared : `${origin}${sitemapDeclared.startsWith('/') ? '' : '/'}${sitemapDeclared}`
        const sm = await getWithRetry(abs, { maxBytes: 50_000, timeoutMs: 10_000 })
        sitemapStatus = sm?.status || 0
        sitemapOk = !!(sm && !sm.error && sm.status === 200)
        sitemapDeclared = abs
      } catch { /* ignore */ }
    }

    let blog = null
    if (BLOG) blog = await probeBlog(origin, home.body)

    const template = templateSignals(robots, bots)
    const blocksAnyAi = AI_CRAWLERS.some(c => bots[c.token] === false && !['Googlebot', 'Bingbot'].includes(c.token))

    return {
      domain: host,
      inputDomain: domain,
      region_tag: row.region_tag || '',
      source: row.source || '',
      vertical: row.vertical || '',
      frame: row.frame || '',
      ok: true,
      error: null,
      home: `${origin}/`,
      platform,
      shopify: platform === 'Shopify',
      wordpress: platform === 'WordPress' || platform === 'WooCommerce',
      wix: platform === 'Wix',
      robotsTxt: robots.length > 0,
      robotsBytes: robots.length,
      llmsTxt: llmsClass !== 'missing',
      llmsClass,
      schema: types.length > 0,
      schemaTypes: types,
      hasFaqHome: types.some(t => /FAQPage/i.test(t)),
      hasHowToHome: types.some(t => /HowTo/i.test(t)),
      hasProductHome: types.some(t => /Product/i.test(t)),
      htmlLang: lang,
      hreflang,
      sitemapDeclared: !!sitemapDeclared,
      sitemapUrl: sitemapDeclared || null,
      sitemapOk,
      sitemapStatus,
      bots,
      template,
      blocksAnyAi,
      gptBlocksSearchAllows: bots.GPTBot === false && bots['OAI-SearchBot'] !== false,
      searchBlocksGptAllows: bots['OAI-SearchBot'] === false && bots.GPTBot !== false,
      hardToSurfaceInChatGPTSearch: bots['OAI-SearchBot'] === false,
      blog,
      fullCheck: true,
      ms: Date.now() - started,
      checkedAt: new Date().toISOString()
    }
  } catch (err) {
    return {
      domain, inputDomain: domain, region_tag: row.region_tag, source: row.source,
      vertical: row.vertical || '', frame: row.frame || '',
      ok: false, error: (err.message || String(err)).slice(0, 200),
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
    // simple CSV (no quoted commas in our files)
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
      // Re-crawl rows that lack the rich schema (old pilot format)
      if (key && row.ok && row.llmsClass !== undefined && row.bots?.ClaudeBot !== undefined) done.set(key, row)
      else if (key && row.ok === false) done.set(key, row)
    } catch { /* skip */ }
  }
  return done
}

const csvPath = join(DIR, 'domains.csv')
const resultsPath = join(DIR, 'results.jsonl')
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
console.log(`Candidates: ${rows.length}. Kept: ${done.size}. Concurrency: ${CONCURRENCY}. Blog: ${BLOG}.`)

const pending = rows.filter(r => !done.has(r.domain))
writeFileSync(resultsPath, [...done.values()].map(r => JSON.stringify(r)).join('\n') + (done.size ? '\n' : ''))
const out = createWriteStream(resultsPath, { flags: 'a' })
let i = 0
let stop = false
const okCount = () => [...done.values()].filter(r => r.ok).length

async function worker() {
  while (!stop) {
    const idx = i++
    if (idx >= pending.length) return
    if (STOP_AT && okCount() >= STOP_AT) { stop = true; return }
    const row = pending[idx]
    const result = await checkDomain(row)
    if (stop) return
    out.write(JSON.stringify(result) + '\n')
    done.set(row.domain, result)
    const tag = result.ok ? (result.platform || 'other') : (result.error || 'fail')
    console.log(`[${done.size}/${rows.length}] ok=${okCount()} ${row.domain} → ${tag} (${result.ms}ms)`)
    if (STOP_AT && okCount() >= STOP_AT) { stop = true; return }
    if (DELAY_MS) await sleep(DELAY_MS)
  }
}

await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(pending.length, 1)) }, () => worker()))
out.end()
await new Promise(resolve => out.on('finish', resolve))

writeFileSync(join(DIR, 'crawlers.json'), JSON.stringify(AI_CRAWLERS.map(c => c.token), null, 2) + '\n')
console.log(`Done. Live OK: ${okCount()} / ${rows.length}. Results → ${resultsPath}`)
