/**
 * Pull candidate Shopify domains from public StoreDetector country pages.
 * HTTP-only — no OpenRouter.
 *
 *   node scripts/fetch-storedetector-domains.mjs
 *   node scripts/fetch-storedetector-domains.mjs --out research/benchmarks-2026/pool/domains.csv
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fetch as undiciFetch } from 'undici'

const ROOT = process.cwd()
const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}
const OUT = resolve(ROOT, flag('out', 'research/benchmarks-2026/pool/domains.csv'))

// Slugs that exist on StoreDetector country reports (404s omitted).
const COUNTRIES = [
  { slug: 'hong-kong', tag: 'Hong Kong' },
  { slug: 'singapore', tag: 'Singapore' },
  { slug: 'malaysia', tag: 'Malaysia' },
  { slug: 'philippines', tag: 'Philippines' },
  { slug: 'india', tag: 'India' },
  { slug: 'united-arab-emirates', tag: 'United Arab Emirates' }
]

const SKIP = /^(storedetector\.com|shopify\.com|myshopify\.com|google\.|facebook\.|instagram\.|judge\.me|og\/|country-)/i

async function fetchText(url) {
  const res = await undiciFetch(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (compatible; PostingExpressResearch/1.0; +https://www.postingexpress.ai)',
      accept: 'text/html'
    },
    redirect: 'follow',
    maxRedirections: 5
  })
  return { status: res.status, body: await res.text() }
}

function domainsFromHtml(html) {
  const found = new Set()
  // Table cells often look like: | Brand | example.com ↗ | Category |
  for (const m of html.matchAll(/>\s*([a-z0-9][a-z0-9.-]{1,80}\.[a-z]{2,}(?:\.[a-z]{2})?)\s*(?:↗|&nearr;|<\/)/gi)) {
    const d = m[1].toLowerCase().replace(/^www\./, '')
    if (!SKIP.test(d) && !d.endsWith('.png') && !d.endsWith('.jpg')) found.add(d)
  }
  // Markdown-ish fallback from text extractors
  for (const m of html.matchAll(/\|\s*\d+\s*\|\s*[^|]+\|\s*([a-z0-9][a-z0-9.-]+\.[a-z]{2,}(?:\.[a-z]{2})?)\s/gi)) {
    const d = m[1].toLowerCase().replace(/^www\./, '')
    if (!SKIP.test(d)) found.add(d)
  }
  return [...found]
}

mkdirSync(dirname(OUT), { recursive: true })

const rows = new Map()
// Seed with existing HK pilot candidates when present
const seed = resolve(ROOT, 'research/ai-readiness-2026/domains.csv')
if (existsSync(seed)) {
  for (const line of readFileSync(seed, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue
    const [domain, region_tag, source] = line.split(',')
    if (!domain) continue
    rows.set(domain.trim().toLowerCase(), {
      domain: domain.trim().toLowerCase(),
      region_tag: (region_tag || 'Hong Kong').trim(),
      source: (source || 'storedetector.com/shopify-stores/hong-kong').trim(),
      vertical: '',
      frame: 'shopify'
    })
  }
}

for (const c of COUNTRIES) {
  const url = `https://storedetector.com/shopify-stores/${c.slug}`
  process.stdout.write(`Fetching ${url}… `)
  try {
    const { status, body } = await fetchText(url)
    if (status >= 400) {
      console.log(`HTTP ${status}`)
      continue
    }
    const domains = domainsFromHtml(body)
    let added = 0
    for (const domain of domains.slice(0, 200)) {
      if (rows.has(domain)) continue
      rows.set(domain, {
        domain,
        region_tag: c.tag,
        source: `storedetector.com/shopify-stores/${c.slug}`,
        vertical: '',
        frame: 'shopify'
      })
      added++
    }
    console.log(`${domains.length} found, ${added} new`)
  } catch (err) {
    console.log(`fail: ${err.message}`)
  }
  await new Promise(r => setTimeout(r, 800))
}

const lines = [
  'domain,region_tag,source,vertical,frame',
  ...[...rows.values()].map(r => `${r.domain},${r.region_tag},${r.source},${r.vertical},${r.frame}`)
]
writeFileSync(OUT, lines.join('\n') + '\n')
console.log(`Wrote ${rows.size} domains → ${OUT}`)
