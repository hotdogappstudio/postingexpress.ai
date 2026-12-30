/**
 * Merge StoreDetector fetch + curated lists into pool/domains.csv
 *   node scripts/merge-benchmark-domains.mjs
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = process.cwd()
const DIR = resolve(ROOT, 'research/benchmarks-2026/pool')

function readCsv(path) {
  if (!existsSync(path)) return []
  const lines = readFileSync(path, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
  if (!lines.length) return []
  const header = lines[0].split(',').map(h => h.trim())
  return lines.slice(1).map(line => {
    const cols = line.split(',')
    const row = {}
    header.forEach((h, i) => { row[h] = (cols[i] || '').trim() })
    return row
  }).filter(r => r.domain)
}

const map = new Map()
const add = (row) => {
  const d = row.domain.toLowerCase().replace(/^www\./, '')
  if (!d || map.has(d)) {
    // enrich vertical/frame if missing
    if (map.has(d)) {
      const cur = map.get(d)
      if (!cur.vertical && row.vertical) cur.vertical = row.vertical
      if (!cur.frame && row.frame) cur.frame = row.frame
    }
    return
  }
  map.set(d, {
    domain: d,
    region_tag: row.region_tag || 'Global',
    source: row.source || 'curated',
    vertical: row.vertical || '',
    frame: row.frame || ''
  })
}

for (const row of readCsv(resolve(DIR, 'domains-storedetector.csv'))) add(row)
for (const row of readCsv(resolve(ROOT, 'research/ai-readiness-2026/domains.csv'))) {
  add({ ...row, frame: row.frame || 'shopify', vertical: row.vertical || '' })
}
for (const row of readCsv(resolve(DIR, 'domains-curated.csv'))) add(row)

const lines = [
  'domain,region_tag,source,vertical,frame',
  ...[...map.values()].map(r => `${r.domain},${r.region_tag},${r.source},${r.vertical},${r.frame}`)
]
writeFileSync(resolve(DIR, 'domains.csv'), lines.join('\n') + '\n')
console.log(`Merged ${map.size} unique domains → research/benchmarks-2026/pool/domains.csv`)
