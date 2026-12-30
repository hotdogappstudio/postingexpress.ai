/**
 * Build a stratified crawl list so every study can hit its n without crawling 1800+ hosts first.
 *   node scripts/prioritize-benchmark-domains.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = process.cwd()
const pool = resolve(ROOT, 'research/benchmarks-2026/pool/domains.csv')
const lines = readFileSync(pool, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
const header = lines[0]
const rows = lines.slice(1).map(line => {
  const [domain, region_tag, source, vertical, frame] = line.split(',')
  return { domain, region_tag, source, vertical: vertical || '', frame: frame || '', line }
})

const picked = new Map()
const add = (row) => { if (row?.domain && !picked.has(row.domain)) picked.set(row.domain, row) }

// All curated frames first (publishers, wordpress, wix, verticals)
for (const r of rows) {
  if (/^curated-/.test(r.source) || ['publisher', 'wordpress', 'wix'].includes(r.frame) || r.vertical) add(r)
}

// Asia Shopify markets — up to 120 candidates each
for (const tag of ['Hong Kong', 'Singapore', 'Malaysia', 'Philippines', 'India']) {
  let n = 0
  for (const r of rows) {
    if (r.region_tag !== tag) continue
    add(r)
    if (++n >= 120) break
  }
}

// UAE filler for extra Shopify variety
{
  let n = 0
  for (const r of rows) {
    if (r.region_tag !== 'United Arab Emirates') continue
    add(r)
    if (++n >= 40) break
  }
}

const out = [header, ...[...picked.values()].map(r => r.line)]
const path = resolve(ROOT, 'research/benchmarks-2026/pool/domains.csv')
// Keep full list as domains-full.csv, write priority as domains.csv for the crawler
writeFileSync(resolve(ROOT, 'research/benchmarks-2026/pool/domains-full.csv'), lines.join('\n') + '\n')
writeFileSync(path, out.join('\n') + '\n')
console.log(`Priority crawl list: ${picked.size} domains (full archive: domains-full.csv)`)
