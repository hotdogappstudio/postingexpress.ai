// One-off: finished scans from before the DNS fallback have no website platform when the homepage was blocked (403).
// This names the platform from where the domain points, and saves it into the stored report.
// Run: node --env-file=.env scripts/backfill-platform.mjs        (add --dry to only print)
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url) { console.error('Set SUPABASE_DB_URL in .env.'); process.exit(1) }
const dry = process.argv.includes('--dry')

const out = join(mkdtempSync(join(tmpdir(), 'platform-')), 'bundle.mjs')
await build({ entryPoints: ['server/services/scan/platformDns.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { detectPlatformByDns } = await import(pathToFileURL(out).href)

const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })
const rows = await sql`select id, domain from scans where status = 'done' and report is not null and report->'facts'->>'platform' is null`
const byDomain = new Map()
for (const r of rows) {
  if (!byDomain.has(r.domain)) byDomain.set(r.domain, await detectPlatformByDns(r.domain))
  const platform = byDomain.get(r.domain)
  if (!platform) continue
  console.log(`${r.domain} (${r.id}) -> ${platform}`)
  if (!dry) await sql`update scans set report = jsonb_set(report, '{facts,platform}', to_jsonb(${platform}::text)) where id = ${r.id}`
}
console.log(`${rows.length} scan(s) without a platform, ${[...byDomain.values()].filter(Boolean).length}/${byDomain.size} domain(s) named${dry ? ' (dry run)' : ''}.`)
await sql.end()
